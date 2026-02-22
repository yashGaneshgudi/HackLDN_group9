#!/usr/bin/env bash
# Start both the Flask backend and the Vite frontend dev server.
# Automatically installs all dependencies if missing. Works on macOS, Linux, and WSL.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

PYTHON=""
PIP=""
VENV_DIR="$ROOT_DIR/.venv"

cleanup() {
  if [ -n "${BACKEND_PID:-}" ]; then
    kill "$BACKEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

# ── Detect OS ──────────────────────────────────────────────────────────
detect_os() {
  case "$(uname -s)" in
    Darwin*)  OS="mac" ;;
    Linux*)   OS="linux" ;;
    MINGW*|MSYS*|CYGWIN*) OS="windows" ;;
    *)        OS="unknown" ;;
  esac
}
detect_os

echo "=== Starting LotLens ==="
echo "    OS detected: $OS"
echo ""

# ── Ensure Python 3 is available ───────────────────────────────────────
find_python() {
  for cmd in python3 python; do
    if command -v "$cmd" &>/dev/null; then
      local ver
      ver=$("$cmd" --version 2>&1 | grep -oE '[0-9]+\.[0-9]+' | head -1)
      local major="${ver%%.*}"
      if [ "$major" = "3" ]; then
        PYTHON="$cmd"
        return
      fi
    fi
  done
}

find_python
if [ -z "$PYTHON" ]; then
  echo "ERROR: Python 3 is required but not found."
  echo ""
  if [ "$OS" = "mac" ]; then
    echo "  Install with:  brew install python"
  elif [ "$OS" = "linux" ]; then
    echo "  Install with:  sudo apt install python3 python3-venv python3-pip   (Debian/Ubuntu)"
    echo "            or:  sudo dnf install python3 python3-pip               (Fedora)"
  fi
  exit 1
fi
echo "[✓] Python: $($PYTHON --version)"

# ── Ensure Node.js / npm is available ──────────────────────────────────
if ! command -v node &>/dev/null || ! command -v npm &>/dev/null; then
  echo "ERROR: Node.js and npm are required but not found."
  echo ""
  if [ "$OS" = "mac" ]; then
    echo "  Install with:  brew install node"
  elif [ "$OS" = "linux" ]; then
    echo "  Install with:  sudo apt install nodejs npm   (Debian/Ubuntu)"
    echo "  Or use nvm:    https://github.com/nvm-sh/nvm"
  fi
  exit 1
fi
echo "[✓] Node:   $(node --version)"
echo "[✓] npm:    $(npm --version)"
echo ""

# ── Python virtual environment & dependencies ──────────────────────────
if [ ! -d "$VENV_DIR" ]; then
  echo "[1/3] Creating Python virtual environment (.venv) ..."
  $PYTHON -m venv "$VENV_DIR"
fi

if [ "$OS" = "windows" ]; then
  # shellcheck disable=SC1091
  source "$VENV_DIR/Scripts/activate"
else
  # shellcheck disable=SC1091
  source "$VENV_DIR/bin/activate"
fi

PYTHON="python"
PIP="pip"

echo "[2/3] Installing Python dependencies ..."
$PIP install --upgrade pip -q 2>/dev/null
$PIP install -r requirements.txt -q
echo "      Done."
echo ""

# ── Node dependencies ─────────────────────────────────────────────────
if [ ! -d "node_modules" ]; then
  echo "[3/3] Installing Node dependencies (npm install) ..."
  npm install
  echo "      Done."
else
  npm ls --depth=0 &>/dev/null 2>&1 || {
    echo "[3/3] Node dependencies out of date, running npm install ..."
    npm install
    echo "      Done."
  }
fi
echo ""

# ── Start Flask backend ───────────────────────────────────────────────
echo "[▶] Starting Flask backend on http://localhost:5001 ..."
$PYTHON backend.py &
BACKEND_PID=$!

for i in $(seq 1 15); do
  if curl -s http://localhost:5001/api/health >/dev/null 2>&1; then
    echo "    Backend is ready."
    break
  fi
  if [ "$i" -eq 15 ]; then
    echo "    WARNING: Backend didn't respond within 15s — continuing anyway."
  fi
  sleep 1
done
echo ""

# ── Start Vite frontend ──────────────────────────────────────────────
echo "[▶] Starting Vite frontend on http://localhost:8080 ..."
echo ""
echo "═══════════════════════════════════════════════════"
echo "  Open  http://localhost:8080/search  in your browser"
echo "═══════════════════════════════════════════════════"
echo ""
npx vite --host
