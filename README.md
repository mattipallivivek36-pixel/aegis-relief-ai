# AEGIS-NET — Autonomous AI Emergency Supply & Relief Command

An AI-powered emergency response and supply chain coordination platform built for disaster relief logistics during floods, cyclones, bridge collapses, and major supply disruptions.

## Problem & Solution
During emergencies, fragmented manual coordination causes critical delays while storm cells and flooded bridges invalidate static routes. **AEGIS-NET** replaces manual bottlenecks with a collaborative network of **5 specialized autonomous AI agents** that continuously monitor weather & GPS telemetry, discover regional supplier stock, compute hazard-aware A* routes, and dynamically reroute multi-modal relief fleets in real time.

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

## Key Features
- **Continuous Weather Radar & Live Open-Meteo Telemetry:** Animated storm cells dynamically impact road flood saturation; operators can also switch to live **Open-Meteo** real-world weather feeds (`Visakhapatnam`, `Chennai`, `Vijayawada`, `Mumbai`) with automatic offline fallback.
- **Regional Supplier Inventory & Split-Order Coordination:** Tracks live stock (`Medical Kits`, `Clean Water`, `Food Rations`, `Generators`) across 4 elevated depots and automatically splits oversized orders across multiple units/depots.
- **Real-Time Hazard-Aware A* Safe Routing:** Evaluates road integrity, bridge failures, and flood saturation per modality (`TRUCK`, `AMPHIBIOUS`, `DRONE`) and autonomously reroutes active convoys mid-mission when new hazards appear.
- **AI Commander Natural-Language Console:** Type plain-English emergency reports (e.g., *"75 units of medical kits urgently at Harborview Shelter"* or *"Flood blocked Central River Span"*) using the built-in multi-entity NLP engine (or optional `gemini-2.5-flash` API key).
- **Live Telemetry & Inter-Agent Protocol Bus:** Real-time Corridor Integrity vs. Storm Severity sparkline, interactive GIS inspector, Auto-SOS escalation wave mode, and live animated AI Agent Mesh.

## Quick Start (Zero Build Required)
- **Option 1:** Double-click `index.html` or open it directly in Chrome / Edge.
- **Option 2 (Windows PowerShell local server):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File serve.ps1
  ```
  Then open `http://127.0.0.1:8765`.

## Repository Compliance
- Lightweight static architecture (< 200 KB, well below the 10 MB hackathon limit)
- Single-branch clean Git history (`main`)
