# PortDoctor

A zero-install, browser-based hardware connection diagnostics workbench built to answer:

> *"Why is connecting specialized hardware to laptops still unreliable and frustrating?"*

**Live Demo:** https://portdoctor.netlify.app/

---

## What’s Included (V1–V5)

- **Multi-Protocol Hardware Scanner:** Inspect devices via **WebUSB** (`navigator.usb`), **WebSerial** (`navigator.serial`), **WebHID** (`navigator.hid`), and **Web Bluetooth / BLE** (`navigator.bluetooth`) with GATT/battery checks where supported and plain-English fallbacks when blocked or unsupported.
- **Dynamic Browser Capability Matrix:** Detects real-time API support for the active browser instead of relying on static warnings.
- **VID/PID Chipset Lookup:** Identifies common hardware chipsets (such as CH340, CP210x, FTDI, Arduino, STMicroelectronics, Raspberry Pi Pico, Android/Google, Apple, and Samsung) with known OS driver quirks.
- **Flapping & Power-Drop Analyzer:** Tracks live `connect`, `disconnect`, and `gattserverdisconnected` events and flags rapid disconnects (e.g., 2+ drops within 60 seconds) tied to loose ports, charge-only cables, or hub brownouts.
- **Serial Monitor & Live Plotter:** Configurable baud/framing console with ASCII/HEX view, Quick Baud Probe, and a `<canvas>` waveform plotter with pause/resume and clear controls.
- **Connection Stability Test:** Timed health checks with score badges (*Stable*, *Intermittent*, *Dropped*).
- **OS Quick-Fix Commands & Safe Reset Generator:** Copyable **Windows**, **macOS**, and **Linux** guidance plus VID/PID-scoped PowerShell reset templates (with Administrator warnings).
- **OS Deep Scan Companion Bridge:** Optional `localhost:8765` listener paired with a downloadable/copyable `portdoctor-agent.ps1` script for PnP error codes, COM assignments, and USB Selective Suspend state, with offline fallback.
- **Session History, Profiles & Diffing:** Persistent `localStorage` device nicknames/notes and side-by-side before/after comparison snapshots.
- **Export, Shareable Links & Print Card:** Copy a 5-line summary, download JSON, generate sanitized `#report=...` URL hashes (stripping personal notes), or print a single-page Diagnostic Card (`@media print`).
- **Demo / Simulate Mode:** Test diagnostics, flapping alerts, OS badges, and plotting without physical hardware attached.
- **Offline PWA Support:** Includes `public/manifest.json` and `public/sw.js` for installable app-shell caching.
- **Self-Test & QA Runner:** Built-in 10-check non-destructive runner (`10 / 10 Passed`) with timing, expandable assertions, and markdown export.

---

## Browser Support

| Browser | WebUSB | WebSerial | WebHID | Web Bluetooth |
| :--- | :---: | :---: | :---: | :---: |
| **Google Chrome (Desktop)** | Supported | Supported | Supported | Supported |
| **Microsoft Edge (Desktop)** | Supported | Supported | Supported | Supported |
| **Other Browsers (Safari / Firefox / etc.)** | Limited / Varies | Limited / Varies | Limited / Varies | Limited / Varies |

*HTTPS is required for browser hardware APIs and service workers; unsupported browsers can still use **Demo / Simulate Mode**, **History/Diff**, and **OS Quick-Fixes**.*

---

## Tech Stack

- **React**, **TypeScript**, **Vite**, **Tailwind CSS**, **Lucide React**
- **Browser APIs:** WebUSB, WebSerial, WebHID, Web Bluetooth, Canvas, Service Worker

---

## Local Development

```bash
git clone [https://github.com/NylbertVO/PORTDOCTOR.git](https://github.com/NylbertVO/PORTDOCTOR.git)
cd PORTDOCTOR
npm install
npm run lint
npm run build
npm run dev
