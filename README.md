# Xiangyunsha Workshop (莨作 · 香云纱)

<p align="center">
  <strong>An AI-assisted educational game exploring traditional Xiangyunsha (gambiered Canton gauze) silk-dyeing craftsmanship.</strong>
</p>

<p align="center">
  <img src="docs/images/xiangyunsha-preview.jpg" alt="Xiangyunsha Workshop title screen" width="840" />
</p>

<p align="center">
  <a href="README_zh.md">中文文档</a> ·
  <a href="RUN_GUIDE.md">Run Guide</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#api-overview">API Overview</a>
</p>

---

## Overview

**Xiangyunsha Workshop** is an interactive intangible cultural heritage (ICH) educational game set in a Chinese ink-wash village. Players apprentice under an AI craft master and walk through the traditional Xiangyunsha dyeing workflow—harvesting *Dioscorea cirrhosa* (shuliang), repeated dipping, sun-drying, river-mud blackening, and garment finishing. Craft parameters such as dipping rounds, chosen patterns, and process steps directly drive the AI master's feedback, generated fabric textures, and multi-dimensional evaluation.

**Tech Stack:** React · TypeScript · Vite · Three.js · Unity WebGL · FastAPI · Qwen · Wanxiang (Tongyi Wanxiang) · ChromaDB · SQLite

## Key Features

- **Village Exploration & Craft Quests** — Explore an ink-wash village, converse with NPCs, and practice traditional dyeing, sun-drying, and mud-coating stages while observing how process conditions affect fabric finish.
- **AI Craft Master Agent** — Evaluates player operations with rule-based process validation and tool-augmented Qwen retrieval over craft steps, materials, and failure cases.
- **AI Texture Generation & 5D Scoring** — Generates custom silk textures via Wanxiang based on craft parameters and motifs, and scores finished works across five dimensions: *Craftsmanship, Pattern, Color, Culture, and Progress*.
- **3D Workshop & Sample Review** — Connects a Unity WebGL interactive workshop with a Three.js web viewer so players can inspect textured 3D garments alongside scoring rationales and local history records.

## Repository Branches

| Branch | Description |
| --- | --- |
| `main` | Integrated version with the React frontend, FastAPI backend, Unity WebGL workshop, and Three.js 3D review (used by the commands below). |
| [`figma_flow_plus`](https://github.com/KevinZou2023/xiangyunsha-workshop/tree/figma_flow_plus) | Earlier full-stack demo featuring village quests, AI master guidance, and progression events. |
| [`feature/sample-review-3d`](https://github.com/KevinZou2023/xiangyunsha-workshop/tree/feature/sample-review-3d) | Public branch focused on the 3D sample inspection and review experience. |

## Workshop & Generation Flow

1. Players select motifs and craft parameters inside the embedded **Unity WebGL** workshop (`frontend/public/3d-ui-new/`, built from `3d/3dpart/` using Unity `2022.3.25f1c1`).
2. Operations and craft parameters are forwarded to the **React** frontend and sent to the **FastAPI** backend.
3. The backend generates silk textures and computes five-dimensional scores with master commentary.
4. The frontend maps the generated texture onto a **Three.js** 3D fabric model on the review screen.

For WebGL rebuild instructions, see [WebGL Workshop Notes](frontend/public/3d-ui-new/README.md).

## Quick Start

### Prerequisites

- Git & [Git LFS](https://git-lfs.com/) (required for Unity assets)
- Node.js 22+
- Python 3.11+ (optional if previewing frontend with sample fallback data)

### 1. Frontend

```bash
git lfs install
git clone https://github.com/KevinZou2023/xiangyunsha-workshop.git
cd xiangyunsha-workshop/frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. Run `npm run build` to produce `frontend/dist`.

### 2. Backend (AI Master, Texture Generation & Scoring)

In a second terminal at the repository root:

```bash
conda create -n feiyi_game python=3.11 -y
conda activate feiyi_game
python -m pip install -e ".[dev]"
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env`. Add your `DASHSCOPE_API_KEY` to `.env`, then seed the knowledge base and launch FastAPI:

```bash
python scripts/seed_data.py
python -m uvicorn app.main:app --port 8000 --reload
```

Vite proxies `/api`, `/static`, and `/health` to port `8000`.
- Health check: `http://localhost:8000/health`
- Swagger API docs: `http://localhost:8000/docs`
- Detailed setup: [RUN_GUIDE.md](RUN_GUIDE.md)

## API Overview

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/master/chat` | AI craft master dialogue and process feedback |
| `POST` | `/api/v1/events/check` | Check whether current actions trigger story events |
| `POST` | `/api/v1/artwork/generate` | Generate silk texture from craft parameters |
| `POST` | `/api/v1/scoring/evaluate` | Compute 5D evaluation and master critique |
| `GET` | `/api/v1/scoring/{artwork_id}` | Retrieve saved scores and commentary |
| `GET` / `PUT` | `/api/v1/user/{player_id}/state` | Read or update player progression state |

## Project Structure

- `frontend/` — React UI, ink-wash village scenes, quests, and Three.js 3D review
- `app/` — FastAPI routes, AI master agent, craft rules, and persistence
- `3d/` — Unity project sources for the interactive dyeing workshop
- `data/processed/` — Structured Xiangyunsha craft knowledge base
- `scripts/` — Knowledge seeding and API verification utilities
