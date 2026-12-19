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
GRABACION = Path(__file__).resolve().parent / "grabacion.jsonl"


def huella(cuenta_id: str, r: dict[str, Any]) -> str:
    """La misma huella que usa Oportunicars para no repetir un movimiento de cartola."""
    return "|".join(["CARTOLA", cuenta_id, r["date"], r["direction"], str(r["amount"]), str(r["balance"]), r["doc"] or ""])


def conocidos(cfg: Config, http: httpx.Client) -> set[str]:
    """Huellas de los movimientos BICE que Oportunicars ya tiene."""
    r = http.post(cfg.url, headers={"x-oc-robot": cfg.robot, "Content-Type": "application/json"},
                  content=json.dumps({"op": "conocidos", "accountId": cfg.cuenta_id}))
    if r.status_code == 401:
        raise RobotError("Oportunicars rechazó la clave del robot (OC_ROBOT_SECRET)")
    try:
        data = r.json()
    except ValueError:
        data = {}
    if r.status_code >= 400 or not data.get("ok"):
        raise RobotError(f"Oportunicars no respondió qué movimientos ya tiene: {str(data.get('error') or r.status_code)[:200]}")
    return set(data["data"]["huellas"])


def pausa(page) -> None:
    """Pausa de 5 a 10 segundos entre pasos, como una persona (ROBOT_PAUSA=min,max para cambiarla)."""
    lo, _, hi = (os.environ.get("ROBOT_PAUSA") or "5,10").partition(",")
    page.wait_for_timeout(random.uniform(float(lo), float(hi or lo)) * 1000)


def _forma(v: Any, d: int = 0) -> Any:
    """Forma de un JSON (claves y tipos, sin valores) para diagnosticar sin exponer montos."""
    if d > 4:
        return "…"
    if isinstance(v, list):
        return [f"[{len(v)}]", _forma(v[0], d + 1) if v else None]
    if isinstance(v, dict):
        return {k: _forma(x, d + 1) for k, x in list(v.items())[:30]}
    return type(v).__name__


def _cartola_de(resp) -> dict[str, Any]:
    """JSON de una respuesta de la cartola provisoria que cargó la propia página."""
    if resp.status != 200:
        raise RobotError(f"BICE respondió {resp.status} al mostrar la cartola")
    try:
        j = resp.json()
    except Exception:  # noqa: BLE001
        raise RobotError("BICE respondió la cartola en un formato que no es JSON") from None
    if isinstance(j, list):  # desde la página 2, BICE manda solo la lista de movimientos, sin encabezado
        return {"operations": j}
    if not isinstance(j, dict) or not isinstance(j.get("operations"), list):
        raise RobotError("BICE respondió sin lista de movimientos; forma: " + json.dumps(_forma(j))[:300])
    return j


def _espera_cartola(page):
    """Prepara la espera de la próxima carga de la cartola que haga la página."""
    return page.expect_response(lambda r: PROVISIONAL in r.url and r.request.method == "POST", timeout=60000)


def guardar_captura(page, cfg: Config) -> None:
    """Deja una captura de la pantalla donde se quedó (solo en este equipo) para diagnosticar."""
    try:
        destino = cfg.datos / "ultimo-error.png"
        page.screenshot(path=str(destino), full_page=False)
        log.info("captura del error: %s (página: %s)", destino, page.url.split("?")[0])
    except Exception:  # noqa: BLE001
        pass


class SesionVencida(RobotError):
    """BICE devolvió al formulario de ingreso: la sesión guardada ya no sirve."""


def _adentro_una_vez(page) -> bool:
    """El portal con la sesión abierta: dirección del portal, csrf y el menú con «Cerrar sesión».

    El csrf solo no basta: BICE lo entrega también cuando la sesión venció (login/end con isLoggedIn=false)
    y enseguida manda al formulario. Por eso se exige además el menú de la sesión abierta.
    """
    try:
        if "banking.bice.cl" not in page.url:
            return False
        if not page.evaluate("() => sessionStorage.getItem('csrf')"):
            return False
        return page.get_by_text(re.compile(r"Cerrar sesi[oó]n", re.I)).count() > 0
    except Exception:  # noqa: BLE001 — la página está navegando
        return False


def portal_adentro(page) -> bool:
    """Adentro y estable (sigue adentro 2 segundos después: no fue un paso de redirección)."""
    if not _adentro_una_vez(page):
        return False
    page.wait_for_timeout(2000)
    return _adentro_una_vez(page)


def en_formulario(page) -> bool:
    """El formulario de ingreso de BICE está a la vista."""
    try:
        return "login.bice.cl" in page.url and page.locator("#username").is_visible()
    except Exception:  # noqa: BLE001
        return False


def entrar(page, cfg: Config) -> None:
    """Abre el portal y, si la sesión guardada no sirve, entra con RUT y clave (espera BICE Pass si lo pide)."""
    page.goto(PORTAL, wait_until="domcontentloaded", timeout=60000)

    sesion_lista = lambda: portal_adentro(page)  # noqa: E731
    en_login = lambda: en_formulario(page)  # noqa: E731

    limite = time.time() + 90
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


def navegar_cartola(page, cfg: Config, conocidas: set[str]) -> dict[str, Any]:
    """Como una persona: «Cartola provisoria» y luego «Siguiente» (pausas de 5-10 s) hasta encontrar un movimiento
    que Oportunicars ya tiene, o hasta la última página. Lee lo que la propia página carga; no hace consultas propias."""
    pausa(page)
    if en_formulario(page) or not _adentro_una_vez(page):
        raise SesionVencida("BICE volvió al formulario de ingreso antes de abrir la cartola")
    boton = page.get_by_role("button", name=re.compile(r"Cartola provisoria", re.I))
    try:
        with _espera_cartola(page) as r:
            if boton.count() and boton.first.is_visible():
                boton.first.click()
            else:
                page.goto(PORTAL + "cartola/cta-mn/consultar", wait_until="domcontentloaded")
        primera = r.value
    except Exception as exc:  # noqa: BLE001 — la página no cargó la cartola
        if en_formulario(page) or "login.bice.cl" in page.url:
            raise SesionVencida("BICE pidió ingresar de nuevo al abrir la cartola") from None
        guardar_captura(page, cfg)
        raise RobotError(f"La cartola no cargó ({type(exc).__name__}); página: {page.url.split('?')[0]}") from None
    paginas = [_cartola_de(primera)]
    cuerpo = r.value.request.post_data_json or {}
    if re.sub(r"\D", "", str(cuerpo.get("accountId", ""))) != re.sub(r"\D", "", cfg.cuenta_bice):
        guardar_captura(page, cfg)
        raise RobotError("La cartola que abrió BICE no es de la cuenta " + cfg.cuenta_bice)
    pag = paginas[0].get("pagination") or {}
    total = int(pag.get("totalPages") or 1)
    log.info("cartola abierta: %s movimientos en %s páginas", pag.get("totalItems", "?"), total)

    def ya_cargada(p: dict[str, Any]) -> bool:
        try:
            _, rows = filas({"opening": None, "ops": p.get("operations") or []})
        except RobotError:
            return False
        return any(huella(cfg.cuenta_id, x) in conocidas for x in rows)

    n = 1
    base = paginas[0]  # encabezado y pie de la cartola (solo vienen en la primera respuesta)
    if total > 1 and not ya_cargada(paginas[0]):
        # Más filas por página = menos clics: sube «Filas por página» a 40 (el máximo del portal).
        try:
            pausa(page)
            page.locator("div.single-container").last.click()
            opcion = page.locator("span.label.header-ellipsis", has_text=re.compile(r"^\s*40\s*$")).last
            opcion.wait_for(state="visible", timeout=10000)
            with _espera_cartola(page) as r:
                opcion.evaluate("el => (el.closest('li,[role=option]') || el).click()")
            primera40 = _cartola_de(r.value)
            if primera40.get("operations"):
                paginas = [primera40]
                items = int(pag.get("totalItems") or 0) or len(primera40["operations"])
                total = max(1, -(-items // 40))
                log.info("40 filas por página: %s páginas", total)
        except Exception as exc:  # noqa: BLE001 — si no se pudo, sigue con 10 por página
            log.info("no pude cambiar a 40 filas por página (%s: %s); sigo con 10", type(exc).__name__, str(exc)[:300])
    while n < total and not ya_cargada(paginas[-1]):
        pausa(page)
        siguiente = page.get_by_text(re.compile(r"^\s*Siguiente\s*$")).first
        if not siguiente.is_enabled():
            log.info("«Siguiente» está deshabilitado en la página %s: es la última", n)
            break
        with _espera_cartola(page) as r:
            siguiente.click(timeout=15000)
        paginas.append(_cartola_de(r.value))
        n += 1
        log.info("página %s de %s", n, total)
    if ya_cargada(paginas[-1]):
        log.info("encontré movimientos ya cargados en la página %s: no sigo", n)
    cab, pie = base.get("dataHeader") or {}, base.get("dataFooter") or {}
    pausa(page)
    return {"opening": pie.get("openingBalance"), "contable": cab.get("ledgerBalanceAmount"),
            "ops": [o for p in paginas for o in (p.get("operations") or [])], "paginas": n, "total_paginas": total}


def _navegador(pw, cfg: Config, con_sesion: bool = True):
    """Chromium visible; con la sesión guardada de BICE si hay y se pide."""
    cfg.datos.mkdir(parents=True, exist_ok=True)
    sesion = cfg.datos / "sesion.json"
    nav = pw.chromium.launch(headless=os.environ.get("ROBOT_VISIBLE") != "1",
                             args=["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"])
    usar = con_sesion and sesion.exists()
    ctx = nav.new_context(storage_state=str(sesion) if usar else None, locale="es-CL",
                          timezone_id="America/Santiago", viewport={"width": 1280, "height": 860})
    return nav, ctx, sesion


def olvidar_sesion(cfg: Config) -> None:
    """Borra la sesión guardada para que el próximo intento entre desde cero con RUT y clave."""
    try:
        (cfg.datos / "sesion.json").unlink()
        log.info("sesión guardada borrada: el próximo ingreso es desde cero")
    except FileNotFoundError:
        pass


def leer_bice(cfg: Config, conocidas: set[str]) -> dict[str, Any]:
    """Entra a BICE y lee la cartola hasta llegar a lo que Oportunicars ya tiene."""
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        for intento in (1, 2):  # 1: con la sesión guardada · 2: desde cero si BICE la dio por vencida
            nav, ctx, sesion = _navegador(pw, cfg, con_sesion=(intento == 1))
            try:
                page = ctx.new_page()
                entrar(page, cfg)
                datos = navegar_cartola(page, cfg, conocidas)
                ctx.storage_state(path=str(sesion))  # BICE recuerda el equipo: menos aprobaciones la próxima vez
                os.chmod(sesion, 0o600)
                return datos
            except SesionVencida as exc:
                log.info("%s: entro de nuevo desde cero", exc)
                olvidar_sesion(cfg)
                if intento == 2:
                    raise RobotError("BICE no mantuvo la sesión ni entrando desde cero") from None
            except Exception:
                olvidar_sesion(cfg)  # que el reintento de los 15 minutos parta limpio
                raise
            finally:
                nav.close()
    raise RobotError("No pude leer BICE")


def recortar(cfg: Config, opening: int, rows: list[dict[str, Any]], conocidas: set[str]) -> tuple[int, list[dict[str, Any]]]:
    """Deja solo lo posterior al último movimiento que Oportunicars ya tiene, con el saldo de ese movimiento como partida."""
    ultimo = max((i for i, r in enumerate(rows) if huella(cfg.cuenta_id, r) in conocidas), default=None)
    if ultimo is None:
        return opening, rows
    return rows[ultimo]["balance"], rows[ultimo + 1:]


# ------------------------------------------------------------------ una pasada
def pasada(cfg: Config, prueba: bool = False, leer=leer_bice, http: httpx.Client | None = None) -> dict[str, Any]:
    """Pregunta qué ya hay, lee BICE hasta ahí, compara y envía solo lo nuevo. Devuelve un resumen sin montos."""
    cliente = http or httpx.Client(timeout=120)
    try:
        conocidas = conocidos(cfg, cliente)
        datos = leer(cfg, conocidas)
        opening, rows = filas(datos)
        contable = entero(datos["contable"]) if datos.get("contable") is not None else None
        comparar(opening, rows, contable)
        partida, nuevas = recortar(cfg, opening, rows, conocidas)
        res: dict[str, Any] = {"leidos": len(rows), "nuevos": len(nuevas), "ya_estaban_en_oportunicars": len(rows) - len(nuevas),
                               "hasta": rows[-1]["date"] if rows else None, "cuadra": True, "enviado": False}
        if nuevas and not prueba:
            r = enviar(cfg, partida, nuevas, cliente)
            res.update(nuevos=r["nuevos"], repetidos=r["repetidos"], enviado=True)
        return res
    finally:
        if http is None:
            cliente.close()


# ------------------------------------------------------------------ grabar lo que hace una persona
CLIC_JS = r"""(() => { if (window.__ocGrab) return; window.__ocGrab = 1;
  const ruta = el => { const p = []; while (el && el.nodeType === 1 && p.length < 6) { let s = el.tagName.toLowerCase();
      if (el.id) { p.unshift(s + '#' + el.id); break; } const c = [...el.classList].slice(0, 2).join('.'); if (c) s += '.' + c;
      p.unshift(s); el = el.parentElement; } return p.join(' > '); };
  const tapar = t => String(t || '').replace(/\d[\d.]{3,}/g, '#').replace(/\s+/g, ' ').trim().slice(0, 80);
  document.addEventListener('click', e => {
    const el = e.target.closest('button,a,[role=button],[role=option],[role=tab],[role=menuitem],li,label,input,select') || e.target;
    console.log('OCGRAB ' + JSON.stringify({tipo: 'clic', pagina: location.pathname, etiqueta: el.tagName.toLowerCase(),
      texto: tapar(el.innerText || el.value), aria: el.getAttribute('aria-label'), rol: el.getAttribute('role'),
      id: el.id || null, selector: ruta(el)}));
  }, true);
})();"""


def grabar(cfg: Config) -> None:
    """Entra a BICE y deja la ventana abierta: anota cada clic (dónde y en qué) y la forma de cada respuesta del banco
    en grabacion.jsonl, sin montos ni claves. Termina al cerrar la ventana."""
    from playwright.sync_api import sync_playwright

    def anotar(d: dict[str, Any]) -> None:
        d["hora"] = datetime.now(TZ).strftime("%H:%M:%S")
        with GRABACION.open("a") as f:
            f.write(json.dumps(d, ensure_ascii=False) + "\n")
        print("·", d.get("tipo"), d.get("texto") or d.get("ruta") or "", flush=True)

    def en_consola(msg) -> None:
        if msg.text.startswith("OCGRAB "):
            try:
                anotar(json.loads(msg.text[7:]))
            except ValueError:
                pass

    def en_respuesta(resp) -> None:
        if "gw.bice.cl" not in resp.url:
            return
        try:
            j = resp.json()
        except Exception:  # noqa: BLE001
            return
        cuerpo = resp.request.post_data_json if resp.request.method == "POST" else None
        visible = {"page", "limit", "balanceDirection", "pageUrl"}
        envio = {k: (v if k in visible else type(v).__name__) for k, v in cuerpo.items()} if isinstance(cuerpo, dict) else None
        anotar({"tipo": "api", "metodo": resp.request.method, "ruta": re.sub(r"\d{4,}", "#", resp.url.split("?")[0]),
                "status": resp.status, "envio": envio, "forma": _forma(j),
                "paginacion": j.get("pagination") if isinstance(j, dict) else None})

    def vigilar(p) -> None:
        p.on("console", en_consola)
        p.on("response", en_respuesta)

    with sync_playwright() as pw:
        nav, ctx, sesion = _navegador(pw, cfg)
        try:
            ctx.add_init_script(CLIC_JS)
            ctx.on("page", vigilar)
            page = ctx.new_page()
            entrar(page, cfg)
            ctx.storage_state(path=str(sesion))
            print(f"\nGrabando en {GRABACION}\nNavega en la ventana de Chromium como lo harías tú. Cuando termines, ciérrala.\n", flush=True)
            while ctx.pages:
                try:
                    ctx.pages[0].wait_for_timeout(1000)
                except Exception:  # noqa: BLE001 — la ventana se cerró
                    break
        finally:
            try:
                nav.close()
            except Exception:  # noqa: BLE001
                pass
    print("Grabación terminada:", GRABACION)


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
    ap.add_argument("--grabar", action="store_true", help="entrar a BICE y anotar lo que haces con el mouse")
    a = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    try:
        cfg = config()
        if a.grabar:
            grabar(cfg)
            return 0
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
