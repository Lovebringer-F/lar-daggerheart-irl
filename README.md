# LAR - Daggerheart IRL

A **Foundry VTT (v13–v14)** module that brings **Daggerheart** to hybrid in-person tables: players open their character sheets on phones or tablets over local Wi-Fi, roll real 3D dice in Foundry (*Dice So Nice!* compatible), track Hope/Fear/Stress/HP/Armor/Gold, use domain cards, move their tokens with a tactile joystick, and interact with shared MindMap boards on a tabletop TV.

* **Required Companion Server (Free):** [Download LAR Hub](https://github.com/Lovebringer-F/Lar-hub/releases/latest)
* **Support & 4K Animated Battlemaps:** [Patreon — Lovebringer's Animated Realms](https://www.patreon.com/larbattlemaps)

---

## Features

* **Two-Way Mobile Character Sheet:** Live synchronization between Foundry VTT and player phones/tablets (HP, Stress, Hope, Armor, Evasion, Thresholds, Traits, Experiences, Gold, Equipment, Domain Cards, Features, Prayer Dice, Favor, Blood Tokens, Conditions, and Death Moves).
* **Foundry Rolls & 3D Dice:** Trigger Duality rolls, weapon/spell damage rolls, item actions, and custom rolls straight from a phone — all resolved natively inside Foundry VTT.
* **Tabletop Token Joystick & Range Rings:** Optional on-screen movement joystick with per-character step limits (1 tap = 5 ft) and range ring overlays for hybrid TV tables.
* **Optional LAR - MindMap Integration:** View and edit shared campaign boards or personal player maps from mobile devices and project boards onto a designated tabletop display user.
* **Bilingual UI:** Full English and Russian localization for both Foundry settings and the mobile companion.

---

## How It Works

```text
Foundry VTT (GM's PC)  ⇄  LAR Hub (Local Wi-Fi Server)  ⇄  Player Phones / Tablets / TV
```

This module runs inside Foundry VTT and connects locally to **[LAR Hub](https://github.com/Lovebringer-F/Lar-hub)** — a lightweight standalone server running on the GM's PC. LAR Hub proxies the companion web UI and character assets directly from your running Foundry VTT world to player devices on the same Wi-Fi network.

---

## Installation

### 1. Install the Module in Foundry VTT
1. Open Foundry VTT → **Add-on Modules → Install Module**.
2. Paste the Manifest URL into the **Manifest URL** field at the bottom:
   ```text
   https://github.com/Lovebringer-F/lar-daggerheart-irl/releases/latest/download/module.json
   ```
3. Click **Install**, then enable **LAR - Daggerheart IRL** inside your Daggerheart world.

### 2. Install & Run LAR Hub
1. Download the free **[LAR Hub](https://github.com/Lovebringer-F/Lar-hub/releases/latest)** (`LAR-Hub.exe` for Windows, or `server.js` for macOS/Linux).
2. Run **LAR Hub** on the GM's computer (anywhere outside Foundry's `Data/modules` folder).
3. Open your Daggerheart world as the GM — the module connects to LAR Hub automatically.
4. In Foundry **Module Settings → LAR - Daggerheart IRL → Configure Characters**, select which player characters should be accessible on phones.
5. Share the Wi-Fi link or **QR Code** (from LAR Hub or the module's **Show QR Code** menu) with your players.

---

## Privacy & Local Network Security

* **100% Local Tabletop Traffic:** All character data, rolls, and actions stay inside your local Wi-Fi network between Foundry VTT and your players' browsers. There are no external accounts, cloud relays, or tracking/telemetry.
* **Open Source:** Both this module and [LAR Hub](https://github.com/Lovebringer-F/Lar-hub) are fully open source and auditable.

---

## Transparency: AI-Assisted Development

This module is designed, tested, and maintained by a solo creator (**Lovebringer's Animated Realms**) and was built with **significant AI assistance** for writing, structuring, and refactoring the code.

Everything in this repository is open for inspection — bug reports, suggestions, and pull requests are always welcome.

---

## Support & Feedback

* **Patreon (4K Animated Battlemaps & Module Support):** [https://www.patreon.com/larbattlemaps](https://www.patreon.com/larbattlemaps)
* **Bug Reports & Feature Requests:** [GitHub Issues](https://github.com/Lovebringer-F/lar-daggerheart-irl/issues)
