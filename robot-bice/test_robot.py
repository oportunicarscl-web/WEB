import json
from datetime import date, datetime
from pathlib import Path

import httpx
import pytest

import robot

# Misma forma que entrega gw.bice.cl …/provisional (de lo más nuevo a lo más antiguo); datos de la cartola del 16-dic.
OPS = [
    ("16 diciembre 2026", "20577939", 5_700_000, 0, 6_938_086),
    ("16 diciembre 2026", "20574556", 1_000_000, 0, 12_638_086),
    ("16 diciembre 2026", "208973370", 0, 96_961, 13_638_086),
    ("16 diciembre 2026", "208910110", 0, 3_380_000, 13_541_125),
    ("16 diciembre 2026", "208604040", 0, 5_000_000, 10_161_125),
    ("16 diciembre 2026", "208464630", 0, 5_000_000, 5_161_125),
    ("16 diciembre 2026", "208322880", 0, 5_000_000, 161_125),
    ("16 diciembre 2026", "208357100", 0, 5_000_000, -4_838_875),
    ("16 diciembre 2026", "210517608", 0, 4_800_000, -9_838_875),
    ("15 diciembre 2026", "", 17_814_426, 0, -14_638_875),  # sin N° de operación (como las compras con tarjeta)
]
CARTOLA = {"opening": 3_175_551, "contable": 6_938_086, "ops": [
    {"date": d, "document": doc, "description": f"Mov {doc or 'sin doc'}", "debitAmount": deb, "creditAmount": cre,
     "balance": bal, "operationType": "D" if deb else "C"} for d, doc, deb, cre, bal in OPS]}


def cfg(**k):
    base = dict(rut="11111111-1", clave="x", robot="s" * 48, url="https://ejemplo.test/sistema", cuenta_id="CTA-BANCO-CHILE",
                cuenta_bice="24-00518-6", horas=((9, 20), (18, 20)), datos=Path("/tmp/robot-bice-test"), avisos=None)
    base.update(k)
    return robot.Config(**base)


def test_fechas_de_bice():
    assert robot.fecha("16 diciembre 2026") == date(2026, 12, 16)
    assert robot.fecha("4 dic 2026") == date(2026, 12, 4)
    assert robot.fecha("01 de septiembre de 2026") == date(2026, 9, 1)
    assert robot.fecha("2026-11-12") == date(2026, 11, 12) and robot.fecha("12/11/2026") == date(2026, 11, 12)
    with pytest.raises(robot.RobotError):
        robot.fecha("mañana")


def test_filas_cronologicas_y_cuadran():
    opening, rows = robot.filas(CARTOLA)
    assert opening == 3_175_551 and len(rows) == 10
    assert rows[0] == {"date": "2026-12-15", "direction": "SALIDA", "amount": 17_814_426, "balance": -14_638_875,
                       "description": "Mov sin doc", "doc": ""}
    assert rows[-1]["balance"] == 6_938_086 and rows[-1]["doc"] == "20577939"
    robot.comparar(opening, rows, 6_938_086)


def test_no_envia_si_no_cuadra():
    opening, rows = robot.filas(CARTOLA)
    rows[4]["balance"] += 1
    with pytest.raises(robot.RobotError, match="no cuadra"):
        robot.comparar(opening, rows, None)
    opening, rows = robot.filas(CARTOLA)
    with pytest.raises(robot.RobotError, match="saldo contable"):
        robot.comparar(opening, rows, 1)


def test_rut_y_montos():
    assert robot.rut_con_guion("12.345.678-k") == "12345678-K"
    assert robot.entero("1.000") == 1000 and robot.entero(-5) == -5 and robot.entero(None) == 0


def test_pasada_envia_por_lotes_encadenados(monkeypatch):
    monkeypatch.setattr(robot, "LOTE", 4)
    vistos = []

    def servidor(req):
        assert req.headers["x-oc-robot"] == "s" * 48
        b = json.loads(req.content)
        vistos.append(b)
        return httpx.Response(200, json={"ok": True, "data": {"nuevos": 1, "repetidos": len(b["rows"]) - 1}})

    res = robot.pasada(cfg(), leer=lambda c: CARTOLA, http=httpx.Client(transport=httpx.MockTransport(servidor)))
    assert res == {"movimientos": 10, "desde": "2026-12-15", "hasta": "2026-12-16", "cuadra": True,
                   "nuevos": 3, "repetidos": 7, "enviado": True}
    assert [len(b["rows"]) for b in vistos] == [4, 4, 2]
    assert vistos[0]["opening"] == 3_175_551 and vistos[1]["opening"] == vistos[0]["rows"][-1]["balance"]
    assert {b["format"] for b in vistos} == {"bice"} and len({b["requestId"] for b in vistos}) == 3


def test_prueba_no_envia():
    res = robot.pasada(cfg(), prueba=True, leer=lambda c: CARTOLA,
                       http=httpx.Client(transport=httpx.MockTransport(lambda r: pytest.fail("no debía enviar"))))
    assert res["enviado"] is False and res["movimientos"] == 10


def test_errores_de_oportunicars():
    for resp, texto in ((httpx.Response(401), "clave del robot"),
                        (httpx.Response(200, json={"ok": False, "error": "Descuadre en la línea 3"}), "Descuadre")):
        with pytest.raises(robot.RobotError, match=texto):
            robot.pasada(cfg(), leer=lambda c: CARTOLA, http=httpx.Client(transport=httpx.MockTransport(lambda r, x=resp: x)))


def test_proxima_hora():
    t = robot.proxima(((9, 20), (18, 20)), datetime(2026, 12, 16, 10, 0, tzinfo=robot.TZ))
    assert (t.hour, t.minute, t.day) == (18, 20, 16)
    t = robot.proxima(((9, 20), (18, 20)), datetime(2026, 12, 16, 19, 0, tzinfo=robot.TZ))
    assert (t.hour, t.minute, t.day) == (9, 20, 17)


def test_config_pide_secretos(monkeypatch, tmp_path):
    for n in ("BICE_RUT", "BICE_CLAVE", "OC_ROBOT_SECRET"):
        monkeypatch.delenv(n, raising=False)
        monkeypatch.delenv(n + "_FILE", raising=False)
    with pytest.raises(robot.RobotError, match="Faltan secretos"):
        robot.config()
    (tmp_path / "clave").write_text("abc\n")
    monkeypatch.setenv("BICE_RUT", "11111111-1")
    monkeypatch.setenv("BICE_CLAVE_FILE", str(tmp_path / "clave"))
    monkeypatch.setenv("OC_ROBOT_SECRET", "s" * 48)
    c = robot.config()
    assert c.clave == "abc" and c.horas == ((9, 20), (18, 20)) and c.cuenta_id == "CTA-BANCO-CHILE"


def test_saldo_inicial_del_periodo_distinto_no_bloquea():
    otra = dict(CARTOLA, opening=10_000_000)  # BICE informa el saldo inicial del período, no el de la primera línea
    opening, rows = robot.filas(otra)
    assert opening == 3_175_551
    robot.comparar(opening, rows, 6_938_086)


def test_pausa_entre_pasos(monkeypatch):
    esperas = []

    class P:
        def wait_for_timeout(self, ms):
            esperas.append(ms)

    for _ in range(20):
        robot.pausa(P())
    assert all(5000 <= ms <= 10000 for ms in esperas)
