# Broadcast Slot Namecard & OCR Studio (BGMI & ScarFall 2.0)

Automatically reads the spectator slot number (1–25) from your **BGMI** or **ScarFall 2.0** game feed or OBS source using OCR and updates a live transparent OBS Browser Source overlay with the assigned **Team Logo** and **Team Name Banner**.

## One-Click Windows Launchers

- **Local Mode:** Double-click `Start-BGMI-Namecard.bat` (auto-installs dependencies if needed, starts the server, and opens `/admin`).
- **Remote / Far-Away Admin Mode:** Double-click `Start-With-Public-Link.bat` (auto-starts the Public HTTPS tunnel so both `/admin` and `/overlay` work from anywhere).

## Quick Start (Terminal)

```bash
npm install
npm start
```

Open in Chrome / Edge:
- **Admin & OCR Studio:** `http://localhost:3000/admin`
- **OBS Browser Source Overlay:** `http://localhost:3000/overlay` (recommended `1920x1080`)

## Features
- **Game Selector (BGMI & ScarFall 2.0):** Switch between **BGMI** (`White on Dark` digits, bottom-left + top-left logos) and **ScarFall 2.0** (`Dark on Light` digits, slanted header-height team tab) from the top bar while keeping separate saved HUD calibrations for each game.
- **Dual-Placement Slot Sync:** Cyan box reads Slot # (`1–25`), updating **both** the **Bottom-Left Logo + Team Name Banner** and (when enabled) the **Top-Left Team Eliminations Logo** (`TOP-LEFT LOGO BOX`) simultaneously.
- **Sharp Rectangle & Slanted Styles:** Clean sharp-cornered rectangular cards (`0px` radius) by default, with full customization for Slanted or Rectangle banner shapes, fonts, borders, colors, show/hide toggles, and visual drag or exact `1920×1080` coordinates.
- **Far-Away Admin Security:** Set an optional Remote Admin Passcode in **Customization & Remote Link** before sharing the public `/admin` URL.

## Public OBS Link Options
1. **One-click Public HTTPS Tunnel:** Click **Start Public Link** inside `/admin` (uses `cloudflared` if installed, or built-in `localtunnel` automatically) to get an `https://.../overlay` URL you can paste into OBS on any machine.
2. **Cloud Hosting (Permanent URL):** Deploy this repository to Render (`render.yaml` included), Railway, or any Node.js host (`Dockerfile` included). Then paste your hosted URL into **Optional: Push local OCR detections to a cloud-hosted server URL** in `/admin` so your local PC OCR scanner updates the cloud overlay in real time.

## Calibration Tips
- In **Game Feed & Slot OCR Reader**, either:
  - Click **Share Game Window / Screen** (or select a Capture Card / OBS Virtual Cam),
  - Connect **OBS WebSocket v5** (`ws://127.0.0.1:4455`), or
  - Upload a BGMI spectator screenshot in **Test Screenshot**.
- Drag and resize the cyan **OCR SLOT BOX** directly over the slot number square (`1–25`).
- Toggle **Show Overlay Preview** to verify the Logo Card and Team Name Banner sit cleanly over the BGMI slot box and `TeamX` banner.
- Click **Start Auto OCR** to run live detection!
