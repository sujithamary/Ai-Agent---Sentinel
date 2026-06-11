#!/usr/bin/env bash
# Sentinel-X AI — Unix/macOS/Linux Startup Script
set -e

CYAN='\033[0;36m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo ""
echo -e "${CYAN}  ███████╗███████╗███╗   ██╗████████╗██╗███╗   ██╗███████╗██╗      ██╗  ██╗${NC}"
echo -e "${CYAN}  ╚════██║███████╗╚═╝  ██╗███╗███╗██║╚═╝  ██╗╚══════╝╚══════╝╚═╝  ╚═╝${NC}"
echo ""
echo -e "${CYAN}  Sentinel-X AI — Autonomous QA Platform${NC}"
echo ""

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"

check_cmd() {
    if ! command -v "$1" &>/dev/null; then
        echo -e "${RED}  [ERROR] '$1' not found. Please install it.${NC}"
        exit 1
    fi
}

echo -e "${YELLOW}  [CHECK] Verifying prerequisites...${NC}"
check_cmd node
check_cmd npm
NODE_VER=$(node --version)
echo -e "${GREEN}  [OK] Node.js $NODE_VER${NC}"

# .env setup
if [ ! -f "$BACKEND/.env" ]; then
    cp "$BACKEND/.env.example" "$BACKEND/.env"
    echo -e "${YELLOW}  [WARN] Created .env — set ANTHROPIC_API_KEY for full AI features${NC}"
fi

# Install flag
if [[ "$1" == "--install" ]]; then
    echo -e "${CYAN}  [INSTALL] Installing backend dependencies...${NC}"
    cd "$BACKEND" && npm install
    echo -e "${CYAN}  [INSTALL] Installing frontend dependencies...${NC}"
    cd "$FRONTEND" && npm install
    cd "$ROOT"
fi

echo ""
echo -e "${CYAN}  [START] Launching services...${NC}"
echo ""

# Backend
echo -e "  -> Backend  : http://localhost:3001"
cd "$BACKEND"
npm run dev &
BACKEND_PID=$!
cd "$ROOT"

sleep 2

# Frontend
echo -e "  -> Frontend : http://localhost:5173"
cd "$FRONTEND"
npm run dev &
FRONTEND_PID=$!
cd "$ROOT"

echo ""
echo -e "${GREEN}  [READY] Sentinel-X AI is starting up!${NC}"
echo -e "${CYAN}  Open: http://localhost:5173${NC}"
echo ""
echo -e "  Press Ctrl+C to stop all services."
echo ""

# Wait and trap
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; echo 'Stopped.'; exit 0" SIGINT SIGTERM
wait
