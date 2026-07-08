#!/bin/bash
set -e

echo "========================================"
echo "  RMM Platform - Starting (no Docker)"
echo "========================================"
echo

if ! command -v node &> /dev/null; then
  echo "Node.js not found on PATH - checking common install locations..."
  for dir in "/usr/local/bin" "/opt/homebrew/bin" "$HOME/.nvm/current/bin"; do
    if [ -x "$dir/node" ]; then
      echo "Found Node.js at: $dir"
      export PATH="$dir:$PATH"
      break
    fi
  done
fi

if ! command -v node &> /dev/null; then
  echo "ERROR: Node.js is not installed (or installed somewhere this script"
  echo "doesn't know to check)."
  echo "Download it from https://nodejs.org (the LTS version), install it,"
  echo "then run ./start.sh again."
  exit 1
fi

echo "Using Node.js: $(node -v)"
echo

if [ ! -f "backend/.env" ]; then
  echo "No backend/.env found yet."
  echo "Copy backend/.env.example to backend/.env and fill it in first"
  echo "(see README.md), then run this again."
  exit 1
fi

if [ ! -f "frontend/.env.local" ]; then
  echo "No frontend/.env.local found yet."
  echo "Copy frontend/.env.local.example to frontend/.env.local first,"
  echo "then run this again."
  exit 1
fi

echo "[1/4] Installing backend dependencies (first run only, may take a minute)..."
cd backend
npm install

echo "[2/4] Setting up the database..."
npx prisma generate
npx prisma db push
cd ..

echo "[3/4] Starting backend on http://localhost:4000 ..."
(cd backend && npm run start:dev) &
BACKEND_PID=$!

echo "[4/4] Starting dashboard on http://localhost:3000 ..."
cd frontend
npm install
cd ..
(cd frontend && npm run dev) &
FRONTEND_PID=$!

echo
echo "========================================"
echo "Both services are starting."
echo "Give them ~15 seconds, then open: http://localhost:3000"
echo "Press Ctrl+C here to stop both."
echo "========================================"

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null" EXIT
wait
