# Robot BICE → Oportunicars

Contenedor que corre en **PROD01**. Dos veces al día (09:20 y 18:20, hora de Santiago):

1. **Abre** el Nuevo Portal Empresas de BICE en un Chromium real (pantalla virtual, sin trucos de identidad)
   y **entra** con el RUT y la clave Internet guardados como secretos de Docker.
2. **Saca** los movimientos navegando como una persona («Cartola provisoria», «Siguiente», pausas de 5-10 s) hasta llegar a uno que Oportunicars ya tiene: a diario basta la primera página.
3. **Compara**: cada saldo = saldo anterior ± monto, y el último = saldo contable. Si no cuadra, no envía nada.
4. **Postea** a Oportunicars (función `sistema`, cabecera `x-oc-robot`). Oportunicars guarda solo lo nuevo
   (fecha, sentido, monto, saldo y N° de operación); lo ya importado (también lo pegado a mano) se cuenta como repetido.
   Los movimientos nuevos quedan en **Caja › BICE › Por completar**.

Si BICE pide aprobar el ingreso con **BICE Pass**, el robot avisa (si configuraste `ROBOT_AVISOS_URL`) y espera
5 minutos. La sesión se guarda en `./datos/sesion.json`, así BICE reconoce el equipo y pide menos aprobaciones.
Si una pasada falla, reintenta a los 15 minutos y luego avisa.

## Instalar en PROD01 (una vez)

```bash
git clone https://github.com/oportunicarscl-web/WEB.git oportunicars-web && cd oportunicars-web/robot-bice
mkdir -p secretos datos && chmod 700 secretos
printf '%s' 'RUT-DE-JOSE-TOMAS'  > secretos/bice_rut      # ej. 12345678-9
printf '%s' 'CLAVE-INTERNET'     > secretos/bice_clave
printf '%s' 'CLAVE-DEL-ROBOT'    > secretos/oc_robot      # Supabase › SQL: select valor from app.config where clave = 'robot';
chmod 644 secretos/*                                      # el contenedor corre como usuario sin privilegios
docker compose build
docker compose run --rm robot-bice --ahora --prueba       # entra, lee y compara (no envía). José Tomás aprueba BICE Pass si lo pide
docker compose run --rm robot-bice --ahora                # primera pasada real
docker compose up -d                                      # queda corriendo: 09:20 y 18:20
```

**En un Mac** (sin Docker): `bash instalar-mac.sh` — pide las claves (quedan en el Llavero), prueba y deja el robot como servicio.

Avisos opcionales (ntfy u otro webhook que reciba texto): `ROBOT_AVISOS_URL=https://ntfy.sh/<tu-tema>` en un `.env` junto a `compose.yaml`.

## Grabar cómo navegas (para ajustar botones)

```bash
cd ~/scripts/oportunicars-robot-bice && .venv/bin/python robot.py --grabar
```
Entra a BICE y deja la ventana abierta. Cada clic y la forma de cada respuesta del banco (sin montos ni claves) quedan en `grabacion.jsonl`. Cierra la ventana para terminar.

## Operación

- Ver qué hizo: `docker logs --tail 50 robot-bice`
- Cambiar horas: `ROBOT_HORAS=08:30,13:30,19:00` en `.env` y `docker compose up -d`
- Si cambias la clave Internet: actualiza `secretos/bice_clave` y `docker compose restart robot-bice`
- En Supabase cada envío queda en `app.bitacora` (acción `robot:cartola`).

## Pruebas

```bash
pip install -r requirements.txt pytest && pytest -q test_robot.py
```
