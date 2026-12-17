"""Robot BICE → Oportunicars.

Dos veces al día (ROBOT_HORAS, por defecto 09:20 y 18:20, hora de Santiago):
  1. Abre el Nuevo Portal Empresas de BICE en un Chromium real (sin trucos de identidad: corre el JS del
     propio banco, incluido su módulo antifraude) y entra con el RUT y la clave Internet guardados.
     Si BICE pide aprobar con BICE Pass, avisa por ROBOT_AVISOS_URL y espera hasta 5 minutos.
  2. Con esa sesión, pide la cartola provisoria completa a la misma API que usa la página
     (gw.bice.cl …/bff-account-statement-latest/v1/provisional), todas las páginas.
  3. Compara: verifica que cada saldo = saldo anterior ± monto y que el último calce con el saldo contable.
  4. Envía todo a Oportunicars (función «sistema», cabecera x-oc-robot). Oportunicars guarda solo lo nuevo
     (huella: fecha, sentido, monto, saldo y N° de operación); lo ya importado se cuenta como repetido.

Uso:
  python robot.py              # servicio: corre a las horas programadas
  python robot.py --ahora      # una pasada ahora y termina
  python robot.py --ahora --prueba   # lee y compara, pero no envía nada
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import random
import re
import sys
import time
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import httpx

log = logging.getLogger("robot-bice")
TZ = ZoneInfo("America/Santiago")
PORTAL = "https://banking.bice.cl/"
LOTE = 200
MESES = {"ene": 1, "feb": 2, "mar": 3, "abr": 4, "may": 5, "jun": 6, "jul": 7, "ago": 8, "sep": 9, "set": 9,
         "oct": 10, "nov": 11, "dic": 12}
APROBAR = re.compile(r"BICE ?Pass|aprueba|autoriza|c[oó]digo de verificaci|segundo factor|confirma.*celular", re.I)
CLAVE_MALA = re.compile(r"(clave|contrase[ñn]a|rut).{0,40}(incorrect|inv[aá]lid|no coincide)|bloquead", re.I)


class RobotError(Exception):
    """Falla con un mensaje para la persona (sin datos sensibles)."""


# ------------------------------------------------------------------ configuración
LLAVERO = "oportunicars-robot-bice"


def secreto(nombre: str) -> str:
    """Valor de NOMBRE, del archivo en NOMBRE_FILE (Docker) o, en Mac, del Llavero (servicio oportunicars-robot-bice)."""
    archivo = os.environ.get(nombre + "_FILE")
    if archivo and Path(archivo).exists():
        return Path(archivo).read_text().strip()
    if os.environ.get(nombre):
        return os.environ[nombre].strip()
    if sys.platform == "darwin":
        import subprocess
        r = subprocess.run(["security", "find-generic-password", "-s", LLAVERO, "-a", nombre, "-w"],
                           capture_output=True, text=True)
        if r.returncode == 0:
            return r.stdout.strip()
    return ""


@dataclass(frozen=True)
class Config:
    """Configuración leída del entorno."""
    rut: str
    clave: str
    robot: str
    url: str
    cuenta_id: str
    cuenta_bice: str
    horas: tuple[tuple[int, int], ...]
    datos: Path
    avisos: str | None


def config() -> Config:
    """Arma la configuración y falla con un mensaje claro si falta algo."""
    faltan = [n for n in ("BICE_RUT", "BICE_CLAVE", "OC_ROBOT_SECRET") if not secreto(n)]
    if faltan:
        raise RobotError("Faltan secretos: " + ", ".join(faltan))
    horas = []
    for h in (os.environ.get("ROBOT_HORAS") or "09:20,18:20").split(","):
        if h.strip():
            hh, _, mm = h.strip().partition(":")
            horas.append((int(hh), int(mm or 0)))
    return Config(rut=secreto("BICE_RUT"), clave=secreto("BICE_CLAVE"), robot=secreto("OC_ROBOT_SECRET"),
                  url=os.environ.get("OC_URL") or "https://lxyqosqgvkgjybgffdob.supabase.co/functions/v1/sistema",
                  cuenta_id=os.environ.get("OC_CUENTA_ID") or "CTA-BANCO-CHILE",
                  cuenta_bice=os.environ.get("BICE_CUENTA") or "24-00518-6", horas=tuple(horas),
                  datos=Path(os.environ.get("ROBOT_DATOS") or (Path.home() / "Library/Application Support/oportunicars-robot-bice" if sys.platform == "darwin" else "/datos")), avisos=os.environ.get("ROBOT_AVISOS_URL") or None)


def rut_con_guion(rut: str) -> str:
    """12.345.678-9 | 123456789 → 12345678-9 (como lo pide el formulario de BICE)."""
    c = re.sub(r"[^0-9kK]", "", rut).upper()
    return f"{c[:-1]}-{c[-1]}"


def avisar(cfg: Config, texto: str) -> None:
    """Aviso corto a ROBOT_AVISOS_URL (compatible con ntfy). Nunca incluye montos ni claves."""
    log.info(texto)
    if cfg.avisos:
        try:
            httpx.post(cfg.avisos, content=texto.encode(), timeout=10, headers={"Title": "Robot BICE"})
        except httpx.HTTPError:
            log.warning("no se pudo enviar el aviso")


# ------------------------------------------------------------------ cartola → filas
def fecha(texto: str) -> date:
    """'16 diciembre 2026' | '16 dic 2026' | '2026-12-16' | '16/12/2026' → date."""
    t = str(texto).strip().lower()
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", t)
    if m:
        return date(int(m[1]), int(m[2]), int(m[3]))
    m = re.match(r"(\d{1,2})/(\d{1,2})/(\d{4})", t)
    if m:
        return date(int(m[3]), int(m[2]), int(m[1]))
    m = re.match(r"(\d{1,2})\s+(?:de\s+)?([a-záéíóú]+)\.?\s+(?:de\s+)?(\d{4})", t)
    if m and m[2][:3] in MESES:
        return date(int(m[3]), MESES[m[2][:3]], int(m[1]))
    raise RobotError(f"Fecha de BICE que no entiendo: {texto!r}")


def entero(v: Any) -> int:
    """Monto de la API (número o texto) → entero CLP."""
    if isinstance(v, (int, float)):
        if float(v) != int(v):
            raise RobotError("Monto con decimales en una cuenta en pesos")
        return int(v)
    s = str(v or "0").strip().replace("$", "").replace(" ", "")
    neg = s.startswith("-")
    s = s.lstrip("-").replace(".", "").replace(",", "")
    return -int(s or 0) if neg else int(s or 0)


def filas(cartola: dict[str, Any]) -> tuple[int, list[dict[str, Any]]]:
    """Saldo de partida y movimientos en orden cronológico, en el formato del importador de Oportunicars.

    El saldo de partida sale de la línea más antigua (saldo ∓ monto), igual que al pegar la cartola:
    el «saldo inicial» que informa BICE es el del período y no siempre coincide con el inicio de la lista.
    """
    out = []
    for o in reversed(cartola["ops"]):  # la API entrega de lo más nuevo a lo más antiguo
        debe, haber = entero(o.get("debitAmount")), entero(o.get("creditAmount"))
        if bool(debe) == bool(haber):
            raise RobotError("Un movimiento de BICE trae cargo y abono a la vez (o ninguno)")
        out.append({"date": fecha(o["date"]).isoformat(), "direction": "ENTRADA" if haber else "SALIDA",
                    "amount": abs(haber or debe), "balance": entero(o["balance"]),
                    "description": re.sub(r"\s+", " ", str(o.get("description") or "")).strip()[:200] or "Movimiento BICE",
                    "doc": str(o.get("document") or "").strip()})
    if out:
        f = out[0]
        opening = f["balance"] - f["amount"] if f["direction"] == "ENTRADA" else f["balance"] + f["amount"]
    else:
        opening = entero(cartola.get("opening"))
    periodo = cartola.get("opening")
    if out and periodo is not None and entero(periodo) != opening:
        log.info("el saldo inicial del período de BICE no es el saldo antes de la primera línea leída; se usa el de la línea")
    return opening, out


def comparar(opening: int, rows: list[dict[str, Any]], contable: int | None) -> None:
    """Cada saldo = anterior ± monto, y el último = saldo contable. Si no, no se envía nada."""
    prev = opening
    for i, r in enumerate(rows, 1):
        if r["balance"] - prev != (r["amount"] if r["direction"] == "ENTRADA" else -r["amount"]):
            raise RobotError(f"La cartola de BICE no cuadra en la línea {i} de {len(rows)} ({r['date']}, "
                             f"diferencia {r['balance'] - prev - (r['amount'] if r['direction'] == 'ENTRADA' else -r['amount'])}): no se envía")
        prev = r["balance"]
    if contable is not None and rows and prev != contable:
        raise RobotError("El último saldo de la cartola no es el saldo contable de BICE: no se envía")


def lotes(opening: int, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Envíos de hasta LOTE líneas, cada uno con su saldo de partida encadenado."""
    out, prev = [], opening
    for i in range(0, len(rows), LOTE):
        parte = rows[i:i + LOTE]
        out.append({"opening": prev, "offset": i, "rows": parte})
        prev = parte[-1]["balance"]
    return out


def enviar(cfg: Config, opening: int, rows: list[dict[str, Any]], http: httpx.Client) -> dict[str, int]:
    """Envía a Oportunicars y devuelve cuántos eran nuevos y cuántos ya estaban."""
    total = {"nuevos": 0, "repetidos": 0}
    run = uuid.uuid4().hex[:12]
    for n, lote in enumerate(lotes(opening, rows)):
        cuerpo = {"op": "cartola", "accountId": cfg.cuenta_id, "requestId": f"robot-bice-{run}-{n}", "format": "bice", **lote}
        r = http.post(cfg.url, headers={"x-oc-robot": cfg.robot, "Content-Type": "application/json"}, content=json.dumps(cuerpo))
        if r.status_code == 401:
            raise RobotError("Oportunicars rechazó la clave del robot (OC_ROBOT_SECRET)")
        try:
            data = r.json()
        except ValueError:
            data = {}
        if r.status_code >= 400 or not data.get("ok"):
            raise RobotError(f"Oportunicars no importó el lote {n + 1}: {str(data.get('error') or r.status_code)[:200]}")
        total["nuevos"] += int(data["data"].get("nuevos", 0))
        total["repetidos"] += int(data["data"].get("repetidos", 0))
    return total


# ------------------------------------------------------------------ navegador


PROVISIONAL = "bff-account-statement-latest/v1/provisional"


def pausa(page) -> None:
    """Pausa de 5 a 10 segundos entre pasos, como una persona (ROBOT_PAUSA=min,max para cambiarla)."""
    lo, _, hi = (os.environ.get("ROBOT_PAUSA") or "5,10").partition(",")
    page.wait_for_timeout(random.uniform(float(lo), float(hi or lo)) * 1000)


def _cartola_de(resp) -> dict[str, Any]:
    """JSON de una respuesta de la cartola provisoria que cargó la propia página."""
    if resp.status != 200:
        raise RobotError(f"BICE respondió {resp.status} al mostrar la cartola")
    j = resp.json()
    if not isinstance(j, dict) or "operations" not in j:
        raise RobotError("BICE no entregó la cartola en el formato esperado")
    return j


def _espera_cartola(page):
    """Prepara la espera de la próxima carga de la cartola que haga la página."""
    return page.expect_response(lambda r: PROVISIONAL in r.url and r.request.method == "POST", timeout=60000)


def navegar_cartola(page, cfg: Config) -> dict[str, Any]:
    """Navega como una persona: Resumen → «Cartola provisoria» → 40 filas → «Siguiente»…, con pausas de 5-10 s.

    No hace consultas propias al banco: lee lo que la página carga al mostrar cada página de la cartola.
    """
    pausa(page)
    boton = page.get_by_role("button", name=re.compile(r"Cartola provisoria", re.I))
    with _espera_cartola(page) as r:
        if boton.count() and boton.first.is_visible():
            boton.first.click()
        else:
            page.goto(PORTAL + "cartola/cta-mn/consultar", wait_until="domcontentloaded")
    primera = _cartola_de(r.value)
    cuerpo = r.value.request.post_data_json or {}
    if re.sub(r"\D", "", str(cuerpo.get("accountId", ""))) != re.sub(r"\D", "", cfg.cuenta_bice):
        guardar_captura(page, cfg)
        raise RobotError("La cartola que abrió BICE no es de la cuenta " + cfg.cuenta_bice)
    log.info("cartola abierta (%s movimientos en total)", (primera.get("pagination") or {}).get("totalItems", "?"))
    pag = primera.get("pagination") or {}
    paginas = [primera]
    if int(pag.get("totalPages") or 1) > 1:
        # Subir «Filas por página» al máximo (40) para recorrer menos páginas.
        pausa(page)
        page.locator("div.single-container").last.click()
        opcion = page.locator("span.label.header-ellipsis", has_text=re.compile(r"^\s*40\s*$")).last
        opcion.wait_for(state="visible", timeout=10000)
        with _espera_cartola(page) as r:
            opcion.evaluate("el => (el.closest('li,[role=option]') || el).click()")
        paginas = [_cartola_de(r.value)]
        total = int((paginas[0].get("pagination") or {}).get("totalPages") or 1)
        for n in range(2, total + 1):
            pausa(page)
            with _espera_cartola(page) as r:
                page.get_by_text(re.compile(r"^\s*Siguiente\s*$")).first.click()
            paginas.append(_cartola_de(r.value))
            log.info("página %s de %s", n, total)
    cab, pie = paginas[0].get("dataHeader") or {}, paginas[0].get("dataFooter") or {}
    ops = [o for p in paginas for o in (p.get("operations") or [])]
    pausa(page)
    return {"opening": pie.get("openingBalance"), "contable": cab.get("ledgerBalanceAmount"),
            "desde": cab.get("dateFrom"), "hasta": cab.get("dateTo"), "ops": ops}


def guardar_captura(page, cfg: Config) -> None:
    """Deja una captura de la pantalla donde se quedó (solo en este equipo) para diagnosticar."""
    try:
        destino = cfg.datos / "ultimo-error.png"
        page.screenshot(path=str(destino), full_page=False)
        log.info("captura del error: %s (página: %s)", destino, page.url.split("?")[0])
    except Exception:  # noqa: BLE001
        pass


def leer_bice(cfg: Config) -> dict[str, Any]:
    """Entra a BICE en Chromium y trae la cartola provisoria completa desde la API del portal."""
    from playwright.sync_api import sync_playwright

    cfg.datos.mkdir(parents=True, exist_ok=True)
    sesion = cfg.datos / "sesion.json"
    with sync_playwright() as pw:
        nav = pw.chromium.launch(headless=os.environ.get("ROBOT_VISIBLE") != "1",
                                 args=["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"])
        ctx = nav.new_context(storage_state=str(sesion) if sesion.exists() else None, locale="es-CL",
                              timezone_id="America/Santiago", viewport={"width": 1280, "height": 860})
        page = ctx.new_page()
        try:
            page.goto(PORTAL, wait_until="domcontentloaded", timeout=60000)

            def sesion_lista() -> bool:
                """Dentro del portal y con la sesión entregada por BICE (csrf en sessionStorage)."""
                try:
                    return "banking.bice.cl" in page.url and bool(page.evaluate("() => sessionStorage.getItem('csrf')"))
                except Exception:  # noqa: BLE001 — la página está navegando
                    return False

            def en_login() -> bool:
                """El formulario de ingreso de BICE está a la vista."""
                try:
                    return "login.bice.cl" in page.url and page.locator("#username").is_visible()
                except Exception:  # noqa: BLE001
                    return False

            limite = time.time() + 90  # el portal decide solo: sesión guardada válida → adentro; si no → login
            while time.time() < limite and not (sesion_lista() or en_login()):
                page.wait_for_timeout(1000)
            if not sesion_lista():
                if not en_login():
                    guardar_captura(page, cfg)
                    raise RobotError("BICE no mostró ni el portal ni el formulario de ingreso en 90 segundos.")
                pausa(page)
                page.locator("#username").click()
                page.locator("#username").press_sequentially(rut_con_guion(cfg.rut), delay=70)
                page.locator("#password").click()
                page.locator("#password").press_sequentially(cfg.clave, delay=70)
                page.wait_for_timeout(500)
                page.locator("#kc-login").click()
                avisado, limite = False, time.time() + 300
                while not sesion_lista() and time.time() < limite:
                    page.wait_for_timeout(2000)
                    try:
                        texto = page.inner_text("body", timeout=5000)
                    except Exception:  # noqa: BLE001
                        texto = ""
                    if CLAVE_MALA.search(texto):
                        guardar_captura(page, cfg)
                        raise RobotError("BICE rechazó el RUT o la clave Internet. Revisa las claves del robot.")
                    if not avisado and APROBAR.search(texto):
                        avisar(cfg, "Robot BICE: aprueba el ingreso en BICE Pass. Espero 5 minutos.")
                        avisado = True
                if not sesion_lista():
                    guardar_captura(page, cfg)
                    raise RobotError("No pude entrar a BICE en 5 minutos (¿falta aprobar en BICE Pass?).")
            log.info("sesión BICE lista")
            datos = navegar_cartola(page, cfg)
            ctx.storage_state(path=str(sesion))  # BICE recuerda el equipo: menos aprobaciones la próxima vez
            os.chmod(sesion, 0o600)
        finally:
            nav.close()
    return datos


# ------------------------------------------------------------------ una pasada
def pasada(cfg: Config, prueba: bool = False, leer=leer_bice, http: httpx.Client | None = None) -> dict[str, Any]:
    """Lee BICE, compara y envía. Devuelve un resumen sin montos."""
    datos = leer(cfg)
    opening, rows = filas(datos)
    contable = entero(datos["contable"]) if datos.get("contable") is not None else None
    comparar(opening, rows, contable)
    res: dict[str, Any] = {"movimientos": len(rows), "desde": rows[0]["date"] if rows else None,
                           "hasta": rows[-1]["date"] if rows else None, "cuadra": True}
    if prueba:
        res["enviado"] = False
        return res
    cliente = http or httpx.Client(timeout=120)
    try:
        res.update(enviar(cfg, opening, rows, cliente), enviado=True)
    finally:
        if http is None:
            cliente.close()
    return res


def proxima(horas: tuple[tuple[int, int], ...], ahora: datetime) -> datetime:
    """Siguiente hora programada (Santiago) después de `ahora`."""
    candidatos = []
    for d in (0, 1):
        dia = (ahora + timedelta(days=d)).date()
        for hh, mm in horas:
            t = datetime(dia.year, dia.month, dia.day, hh, mm, tzinfo=TZ)
            if t > ahora:
                candidatos.append(t)
    return min(candidatos)


def servicio(cfg: Config) -> None:
    """Corre para siempre a las horas programadas; si una pasada falla, reintenta una vez a los 15 minutos."""
    log.info("robot listo; horas: %s", ", ".join(f"{h:02d}:{m:02d}" for h, m in cfg.horas))
    while True:
        t = proxima(cfg.horas, datetime.now(TZ))
        log.info("próxima pasada: %s", t.isoformat(timespec="minutes"))
        time.sleep(max(1, (t - datetime.now(TZ)).total_seconds()))
        for intento in (1, 2):
            try:
                res = pasada(cfg)
                log.info("pasada ok: %s", json.dumps(res))
                if res.get("nuevos"):
                    avisar(cfg, f"Robot BICE: {res['nuevos']} movimientos nuevos en Oportunicars.")
                break
            except Exception as exc:  # noqa: BLE001 — se avisa y se reintenta
                msg = str(exc) if isinstance(exc, RobotError) else f"{type(exc).__name__}: {str(exc)[:200]}"
                log.error("pasada %s falló: %s", intento, msg)
                if intento == 2:
                    avisar(cfg, "Robot BICE falló: " + msg)
                else:
                    time.sleep(15 * 60)


def main(argv: list[str] | None = None) -> int:
    """Entrada de línea de comandos."""
    ap = argparse.ArgumentParser(description="Robot BICE → Oportunicars")
    ap.add_argument("--ahora", action="store_true", help="una pasada ahora y termina")
    ap.add_argument("--prueba", action="store_true", help="leer y comparar sin enviar")
    a = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    try:
        cfg = config()
        if a.ahora:
            print(json.dumps(pasada(cfg, prueba=a.prueba), ensure_ascii=False, indent=2))
            return 0
        servicio(cfg)
        return 0
    except RobotError as exc:
        log.error(str(exc))
        return 1


if __name__ == "__main__":
    sys.exit(main())
