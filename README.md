# AEGIS-NET — Autonomous AI Emergency Supply & Relief Command

[![Live Demo](https://img.shields.io/badge/Live_App-aegis--relief--ai.vercel.app-10b981?style=flat-square&logo=vercel)](https://aegis-relief-ai.vercel.app)
[![Hackathon](https://img.shields.io/badge/PromptWars_x_NIAT--Aurora-Emergency_AI-06b6d4?style=flat-square)](#)
[![Architecture](https://img.shields.io/badge/Multi--Agent_Mesh-5_Autonomous_Agents-10b981?style=flat-square)](#architecture-5-agent-mesh)
[![Repo Size](https://img.shields.io/badge/Size-%3C_200_KB_(Zero_Dependencies)-38bdf8?style=flat-square)](#quick-start)

> **Live Hosted Platform:** https://aegis-relief-ai.vercel.app

An AI-powered emergency response and supply chain coordination platform that continuously monitors weather hazards and fleet GPS telemetry, discovers regional supplier inventory, computes hazard-aware A* safe routes, and autonomously coordinates relief deliveries across a collaborative network of specialized AI agents.

---

## Problem & Solution
During floods, cyclones, and infrastructure failures, fragmented manual coordination causes 40–60% of critical response delays while static routing sends convoys into flooded corridors. **AEGIS-NET** replaces manual bottlenecks with an autonomous, fault-tolerant 5-agent command grid that detects hazards, reserves stock, splits oversized orders across multi-modal fleets (`TRUCK`, `AMPHIBIOUS`, `DRONE`), and reroutes active vehicles mid-mission in real time.

## Architecture (5-Agent Mesh)
```mermaid
flowchart LR
  SEN[SENTINEL<br/>Weather & Hazards] -->|Hazard Graph| PTH[PATHFINDER<br/>Hazard-Aware A*]
  SEN -->|Storm Alerts| CMD[COMMANDER CORE<br/>Triage & Consensus]
  CMD -->|Bid Request| SCT[SCOUT<br/>Regional Depots]
  SCT -->|Stock Lock| CMD
  PTH -->|Safe Corridor| DSP[DISPATCH<br/>Fleet GPS & Reroute]
  DSP -->|POD & Telemetry| CMD
```

| Agent | Autonomous Responsibility |
| :--- | :--- |
| **SENTINEL** | Tracks moving storm radar cells, live **Open-Meteo** weather feeds, and road/bridge flood saturation. |
| **SCOUT** | Queries 4 elevated regional depots (`Medical Kits`, `Clean Water`, `Food Rations`, `Generators`) and resolves split-order sourcing. |
| **PATHFINDER** | Runs real-time hazard-weighted **A\*** pathfinding tailored per vehicle modality (`TRUCK`, `AMPHIBIOUS`, `DRONE`). |
| **DISPATCH** | Assigns optimal fleet units by capacity/ETA, tracks live GPS pickup & delivery progress, and triggers instant mid-route diversions. |
| **COMMANDER** | Triages SOS severity (`CRITICAL > HIGH > MEDIUM`), interprets natural-language operator commands, and commits auditable relief orders. |

---

## Key Capabilities
- **1-Click Automated Judge Demo (`🎬 Judge Demo`):** Runs a live end-to-end showcase—dispatches a split-order Medical SOS, floods `West Channel Bridge` mid-route, triggers instant **PATHFINDER** rerouting, and launches a multi-shelter escalation wave with tactical toast callouts.
- **AI Commander Natural-Language Console:** Enter plain-English commands (e.g., *"75 units of medical kits urgently at Harborview Shelter"* or *"Flood blocked West Channel Bridge"*) using the built-in multi-entity local NLP parser, with optional `gemini-2.5-flash` upgrade via the `⚡ AI` button.
- **Live Open-Meteo Real-World Weather Sync:** Switch between simulated tactical radar and live weather telemetry for `Visakhapatnam`, `Chennai`, `Vijayawada`, or `Mumbai` with automatic offline fallback.
- **Interactive Tactical GIS Map & Telemetry:** Click any road/bridge in `⚡ Click Road to Disrupt` mode to inject or clear hazards, inspect live vehicle GPS/heading/cargo status, toggle `🌊 Auto-SOS`, and watch the live **Route Integrity vs. Storm Severity** sparkline.
- **Live AI Agent Mesh & Protocol Bus:** Visualize inter-agent message packets (`BID_REQUEST`, `STOCK_LOCK`, `ROUTE_PLAN`, `DYNAMIC_REROUTE`, `POD_VERIFIED`) in real time.

---

## Quick Start
Zero build tools or package installs required:

1. **Direct Launch:** Open `index.html` in Chrome, Edge, or any modern browser.
2. **Local HTTP Server (Windows PowerShell):**
   ```powershell
   powershell -ExecutionPolicy Bypass -File serve.ps1
   ```
   Then open `http://127.0.0.1:8765/`.

## Project Structure
- `index.html` — Command Center, AI Agent Mesh, Architecture & Impact views, and modals
- `css/styles.css` — Dark tactical command-center UI, responsive grid, and HUD styling
- `js/network.js` — 15-node / 25-edge regional GIS graph, 3 disaster scenarios, and hazard-aware A* pathfinder
- `js/agents.js` — 5-agent coordination engine, split-order fulfillment, live mid-route rerouting, and telemetry snapshots
- `js/weatherSync.js` — Live Open-Meteo weather integration with tactical radar fallback
- `js/nlpCommand.js` — Natural-language emergency command parser (local NLP + optional Gemini API)
- `js/mapRenderer.js` — High-DPI Canvas GIS renderer with storm radar, heading chevrons, and hit-testing
- `js/app.js` — Simulation loop, sparkline chart, toast alerts, 1-click judge demo, and interactive bindings
