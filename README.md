# Multi-Tenant RMM Platform (No Docker Required)

A device monitoring and management platform built around one primary
workflow: **Dashboard → select device → click Remote → ScreenConnect opens
directly to that endpoint.**

This version runs directly with Node.js — no Docker, no Postgres server, no
Nginx, no virtualization. Good for running on your own machine right now;
see "Going further" at the bottom for what changes if you later host this
for real clients on a server.

## What you need installed

Just **[Node.js](https://nodejs.org)** (the LTS version). That's it. No
Docker, no database server, no WSL, no virtualization settings to enable.

## Architecture

```
Organization (your MSP account / tenant)
  └── Customer (one of your clients)
        └── Device (a monitored Windows endpoint)
```

- **Dashboard**: Next.js, runs on port 3000
- **Backend**: NestJS + SQLite (a single file, `backend/dev.db` — no
  database server to install or run), runs on port 4000
- **Agent**: Go, compiles to a single Windows service binary
- **Remote engine**: ScreenConnect (not reimplemented — this builds the
  correct deep link into your existing ScreenConnect console)

## Don't want to run start.bat every time?

Run `autostart-install.bat` once. It registers a Windows scheduled task that
starts the backend and dashboard silently in the background every time you
log in — no visible windows, nothing to remember to run.

- Logs go to `logs\backend.log` and `logs\frontend.log` if you need to check
  what happened (there's no window to watch anymore).
- To undo it: run `autostart-uninstall.bat`.
- Do this *after* you've run `start.bat` successfully at least once —
  autostart assumes dependencies are already installed.

## Installing the agent before your backend is running

This now works correctly. Previously, if the agent's first registration
attempt failed (because the backend wasn't up yet), the agent would crash
and stay dead — a real bug, now fixed. It now retries indefinitely (waiting
15s, then backing off up to 5 minutes between attempts) until the backend
becomes reachable, then registers automatically. Rebuild the agent
installer (see below) to pick up this fix if you already built one.

## Get a Telegram message when a new device registers

Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in `backend/.env` — setup
steps are inline as comments in `backend/.env.example`. Leave them blank to
skip; nothing else depends on this being configured.

## First run

**1. Copy the env files and fill them in:**
```bash
cp backend/.env.example backend/.env
cp frontend/.env.local.example frontend/.env.local
```
Open `backend/.env` and fill in `JWT_SECRET`, `ENCRYPTION_KEY`,
`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`. Leave `DATABASE_URL` and
`PUBLIC_BASE_URL` as-is for now (localhost is fine to start).

**2. Run the start script:**
- Windows: double-click `start.bat` (or run it from a terminal)
- Mac/Linux: `./start.sh`

This installs dependencies, creates the SQLite database file automatically,
and starts both the backend and dashboard. First run takes a minute or two;
after that it's fast.

**3. Open http://localhost:3000** and log in with the admin email/password
you set in `backend/.env`.

**4. In the dashboard:**
- **Settings** → paste your ScreenConnect URL
- **Agents** → download the Windows installer for your first customer
- Run the installer (as Administrator) on a machine → it appears on the
  Dashboard within ~30 seconds
- Click **Launch ScreenConnect Session**

### If you want to monitor OTHER devices on your network (not just this one)

Find your machine's local IP (`ipconfig` on Windows, `ifconfig` on Mac/Linux
— something like `192.168.1.42`), then in `backend/.env` change:
```
PUBLIC_BASE_URL=http://192.168.1.42:4000/api
```
Restart the backend. Now installers you download will point other machines
on your WiFi/network at this one correctly.

**Honest limitation**: this only works while your computer is on and the
two `start` windows/processes are running. Close them (or shut down your
machine), and devices stop being able to check in until you start it again.
Fine for personal use and testing — not something you'd rely on for real
client devices, which need 24/7 uptime (see "Going further" below).

Also honest: this setup uses plain HTTP, not HTTPS. That's a reasonable
trade for something running on your own local network that only you access
— it's not something you'd want once real client machines connect over the
open internet.

## Building the agent installer

Same as before — the backend downloads a pre-built installer and injects
each customer's token into it, it never compiles anything on demand.

```bash
cd agent
GOOS=windows GOARCH=amd64 go build -o rmm-agent.exe .
# On Windows, with Inno Setup installed:
iscc installer.iss
cp dist/rmm-agent-installer.exe ../backend/dist-agent/
```
Restart the backend afterward. `.github/workflows/agent.yml` also builds
this automatically on a real Windows CI runner if you push this to GitHub.

## What changed from the earlier Docker-based version

- **Postgres → SQLite**: one file (`backend/dev.db`), zero services to
  install or keep running. Downside, stated plainly: SQLite handles far
  less concurrent load than Postgres. Completely fine for one admin
  managing devices; would need to switch back to Postgres before serving
  many simultaneous technicians/customers at scale.
- **Removed Nginx**: not needed without multiple containers to route
  between. The backend and frontend just run as two plain Node processes
  on their own ports.
- **Removed Docker entirely**: no Dockerfiles, no docker-compose, no
  virtualization requirement. Trade-off: you now have two processes to
  keep running yourself (the start scripts handle this) instead of one
  `docker compose up -d` managing everything in the background
  automatically, including auto-restart on crash — Docker did give you that
  for free, and native Node processes don't unless you set up something
  like `pm2` (a reasonable next step if this becomes something you rely on
  daily).

## Going further (when you're ready to serve real clients)

- Put this on an always-on server (VPS or similar) instead of your laptop.
- Get a real domain + TLS certificate (Let's Encrypt) — required for real
  agents on the open internet to trust the connection.
- Move back to Postgres for concurrent multi-technician load.
- Consider `pm2` or a proper process manager instead of the raw `start`
  scripts, so the backend restarts itself if it crashes.

I can build any of these out when you're actually at that point — no need
to solve them now while you're just testing on your own machine.

## Security posture

- RBAC enforced server-side (ADMIN / TECHNICIAN / READONLY), not just
  hidden UI buttons.
- ScreenConnect API key encrypted at rest (AES-256-GCM).
- All sensitive actions audit-logged with actor, target, and metadata.
- Rate limiting on auth and agent registration endpoints.
- Still worth adding before any commercial use: a script-approval workflow
  so TECHNICIAN-role users can't run unrestricted PowerShell unsupervised.
