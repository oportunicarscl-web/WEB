#!/bin/bash
# Robot BICE → Oportunicars en este Mac (servicio de usuario con launchd).
#   bash instalar-mac.sh             instala/actualiza, pide las claves que falten, prueba y deja corriendo
#   bash instalar-mac.sh --claves    vuelve a pedir las 3 claves (p. ej. si cambió la clave Internet)
#   bash instalar-mac.sh --quitar    detiene y quita el servicio (las claves quedan en el Llavero)
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
ETIQUETA="cl.oportunicars.robot-bice"
PLIST="$HOME/Library/LaunchAgents/$ETIQUETA.plist"
LOG="$HOME/Library/Logs/robot-bice.log"
LLAVERO="oportunicars-robot-bice"
ok(){ printf '\033[32m✓\033[0m %s\n' "$*"; }
paso(){ printf '\n\033[1m%s\033[0m\n' "$*"; }

if [ "${1:-}" = "--quitar" ]; then
  launchctl bootout "gui/$(id -u)/$ETIQUETA" 2>/dev/null || true
  rm -f "$PLIST"; ok "Robot detenido y quitado."; exit 0
fi

paso "1/5 · Python y navegador"
PY="$(command -v python3.13 || command -v python3.12 || command -v python3.11 || command -v python3.10 || command -v python3)"
"$PY" -c 'import sys; assert sys.version_info >= (3, 9), "Se necesita Python 3.9 o más nuevo"'
[ -x "$DIR/.venv/bin/python" ] || "$PY" -m venv "$DIR/.venv"
"$DIR/.venv/bin/pip" install -q --upgrade pip >/dev/null
"$DIR/.venv/bin/pip" install -q -r "$DIR/requirements.txt"
"$DIR/.venv/bin/python" -m playwright install chromium >/dev/null
ok "Python $("$DIR/.venv/bin/python" -c 'import platform; print(platform.python_version())') y Chromium listos"

paso "2/5 · Claves (se guardan en el Llavero de macOS, no en archivos)"
pedir(){ # $1 nombre, $2 explicación
  if [ "${MODO:-}" != "claves" ] && security find-generic-password -s "$LLAVERO" -a "$1" >/dev/null 2>&1; then ok "$1 ya está en el Llavero"; return; fi
  echo "→ $2"
  echo "  (escríbela o pégala; no se verá en pantalla; te la pedirá dos veces)"
  security delete-generic-password -s "$LLAVERO" -a "$1" >/dev/null 2>&1 || true
  security add-generic-password -s "$LLAVERO" -a "$1" -l "Robot BICE · $1" -w
  ok "$1 guardada"
}
[ "${1:-}" = "--claves" ] && MODO=claves
pedir BICE_RUT "RUT del usuario BICE Empresas (ej. 12345678-9)"
pedir BICE_CLAVE "Clave Internet de BICE de ese usuario"
pedir OC_ROBOT_SECRET "Clave del robot de Oportunicars (Supabase › SQL: select valor from app.config where clave = 'robot';)"

paso "3/5 · Prueba: entra a BICE, lee y compara (no envía nada)"
echo "  Si BICE pide aprobar en BICE Pass, apruébalo en el celular (tienes 5 minutos)."
ROBOT_VISIBLE=1 "$DIR/.venv/bin/python" "$DIR/robot.py" --ahora --prueba

paso "4/5 · Primera pasada real (envía a Oportunicars)"
ROBOT_VISIBLE=1 "$DIR/.venv/bin/python" "$DIR/robot.py" --ahora

paso "5/5 · Servicio: 09:20 y 18:20 todos los días"
mkdir -p "$HOME/Library/LaunchAgents" "$(dirname "$LOG")"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$ETIQUETA</string>
  <key>ProgramArguments</key><array><string>$DIR/.venv/bin/python</string><string>$DIR/robot.py</string></array>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>EnvironmentVariables</key><dict>
    <key>ROBOT_VISIBLE</key><string>1</string>
    <key>ROBOT_HORAS</key><string>${ROBOT_HORAS:-09:20,18:20}</string>
    <key>ROBOT_AVISOS_URL</key><string>${ROBOT_AVISOS_URL:-}</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>60</integer>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict></plist>
EOF
launchctl bootout "gui/$(id -u)/$ETIQUETA" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
sleep 3
launchctl print "gui/$(id -u)/$ETIQUETA" | grep -q "state = running" && ok "Robot corriendo. Registro: $LOG" || { echo "El servicio no quedó corriendo; revisa $LOG"; exit 1; }
tail -n 3 "$LOG" || true
