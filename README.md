<div align="center">

<img src="frontend/app/icon.svg" width="72" alt="Radar logo" />

# Radar

**An AI agent that watches job boards for you, driven by plain Markdown files.**

Write what you are looking for in a `.md` file, set a schedule, and Radar searches, reads, extracts
and scores new job offers against your CV. Only the new, relevant ones reach you.

[![CI](https://github.com/haryjo/radar/actions/workflows/ci.yml/badge.svg)](https://github.com/haryjo/radar/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-agent-1C3C3C)
![MCP](https://img.shields.io/badge/MCP-custom%20server-8A2BE2)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**English** · [Français](README.fr.md)

<img src="docs/screenshots/offres-light.png" alt="Radar dashboard" width="900" />

</div>

---

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Writing a watch](#writing-a-watch)
- [How it works](#how-it-works)
- [LLM providers and routing](#llm-providers-and-routing)
- [MCP server](#mcp-server)
- [Security](#security)
- [Performance and cost](#performance-and-cost)
- [Tests](#tests)
- [Project structure](#project-structure)
- [Demo scenario](#demo-scenario-5-min)
- [License](#license)

## Features

- **Markdown-driven watches.** Each watch is a `.md` file: a YAML header for settings (cron schedule,
  minimum score, keywords, exclusions, sources) and a body with instructions in natural language.
  Edit the file and the watch is revalidated and rescheduled within a second.
- **Autonomous agent (LangGraph).** Plans its own queries, searches, triages results before reading,
  extracts structured offers, scores them against your profile and reformulates when results are thin.
- **Fast, free sources.** DuckDuckGo plus public job APIs (Jobicy, Arbeitnow, RemoteOK, Himalayas),
  optional Apify actors, and JSON-LD `JobPosting` parsing that needs no LLM call at all.
- **Custom MCP server.** Nine tools, two resources and a prompt over streamable HTTP, used by the
  agent and pluggable into Claude Desktop.
- **Seven LLM providers.** Groq, Gemini, Mistral, OpenRouter, Ollama (free options), OpenAI and Claude.
  Fixed, smart or performance-based routing with automatic failover.
- **Profile RAG.** Your CV is indexed (multilingual embeddings + BM25 + reranking) to justify each score.
- **Live tracking.** Server-sent events show every step, query and scored offer as it happens.
- **Assistant.** A chat agent with read-only tools that can also run a one-off search across all sources.
- **Application tracking.** Kept, near-miss, interested, applied and interview views, plus CSV export.
- **Guardrails and security.** Prompt-injection filtering, SSRF protection, PII redaction, encrypted
  API keys, a user account, secure sessions and email password recovery.

## Screenshots

| Dark mode | A watch and its offers |
|---|---|
| ![Dark mode](docs/screenshots/offres-dark.png) | ![Watch detail](docs/screenshots/veille-detail.png) |
| **Live run tracking** | **One-off search in the assistant** |
| ![Run](docs/screenshots/execution-light.png) | ![Assistant](docs/screenshots/assistant.png) |
| **Markdown watches** | **Models and routing** |
| ![Watches](docs/screenshots/veilles.png) | ![Models](docs/screenshots/modeles.png) |

<sub>Screenshots use demo data.</sub>

## Quick start

Requirements: Docker with Compose v2, and one free LLM key (Groq or Gemini) or a local Ollama.

```bash
git clone https://github.com/haryjo/radar.git && cd radar
cp .env.example .env        # add GROQ_API_KEY or GEMINI_API_KEY (or enter keys later in the UI)
docker compose up -d --build
```

| Service | URL |
|---|---|
| Web app (and API through `/api`) | http://localhost:3000 |
| API docs (Swagger) | http://localhost:8000/docs |
| MCP server | http://localhost:8001/mcp |

All ports listen on `127.0.0.1` only. The first start downloads the embedding and reranking
models (about 400 MB) into the `radar-models` volume.

On first visit, create Radar's single account from **Create account**. To enable **Forgot password**,
configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `SMTP_FROM` in `.env`, then
restart the services. Set `APP_URL` to the public UI address if it is not `http://localhost:3000`.
When serving the UI over HTTPS, also set `AUTH_COOKIE_SECURE=true`.

**Fully local, no API key:**

```bash
docker compose --profile local-llm up -d --build
docker compose exec ollama ollama pull qwen2.5:3b
docker compose exec ollama ollama pull qwen2.5:7b
```

Then enable Ollama in the **Models** page.

**Slow or unstable connection:** the Dockerfiles keep a pip and npm cache and retry on network errors.
Just run the build again, or build images one at a time (`docker compose build api`, then `web`).

## Writing a watch

`config/veilles/stage-ia-madagascar.md`:

```markdown
---
nom: Stage IA Madagascar
planning: "0 8 * * 1-5"          # weekdays at 08:00 (at least 6 h between runs)
score_minimum: 65
mots_cles: [stage développeur IA, stage python Antananarivo]
localisation: Antananarivo ou télétravail
fraicheur_jours: 7
connecteurs: [web, jobicy, himalayas]
exclure: [stage non rémunéré]
notification: app
---

# Goal
Find final-year internships or first jobs in AI, automation or web development.

# Instructions
- Raise the score when the offer mentions AI agents, chatbots or automation.
- Ignore recruitment agencies that do not name the company.
```

| Field | Example | Rule |
|---|---|---|
| `nom` | `Stage IA Madagascar` | required |
| `planning` | `"0 8 * * 1-5"` | 5-field cron, minimum 6 h between runs |
| `score_minimum` | `65` | 0 to 100; offers up to 20 points below are kept as "near" |
| `mots_cles` | `[stage python]` | up to 15 |
| `connecteurs` | `[web, jobicy]` | `web`, `jobicy`, `arbeitnow`, `remoteok`, `himalayas`, `apify` |
| `exclure` | `[unpaid]` | strict exclusion, applied without the LLM |
| `fraicheur_jours` | `7` | 1 to 60 |
| `max_resultats` | `10` | 1 to 30 |
| `notification` | `app` | `app`, `telegram` or `aucune` |
| `budget_tokens` | `40000` | optional per-run cap |
| `apify_actor` | `author/actor-name` | with the `apify` connector |

Unknown fields are rejected and errors are shown in the UI. General rules live in
`config/instructions/AGENT.md` and `scoring.md`, your profile in `config/profil/cv.md` and `preferences.md`.

## How it works

```mermaid
flowchart LR
    MD["config/*.md<br/>watches · instructions · profile"] -->|watchdog| API
    subgraph API["FastAPI (:8000)"]
        S[APScheduler<br/>cron per watch] --> G[LangGraph<br/>watch graph]
        C[Chat agent]
        R[(Profile RAG)]
        G --> R
    end
    G -->|search / read| WEB[DuckDuckGo · job APIs<br/>Apify · web pages]
    G -->|LLM router| LLM[Groq · Gemini · Mistral · OpenRouter<br/>Ollama · OpenAI · Claude]
    G -->|MCP streamable HTTP| MCP["Custom MCP server (:8001)"]
    C --> MCP
    MCP --> DB[(SQLite<br/>offers · seen URLs · runs)]
    UI["Next.js (:3000)"] -->|/api proxy + SSE| API
    CD[Claude Desktop] --> MCP
```

One run of the watch graph (`backend/app/agent/watch_graph.py`):

```
load_context → plan_queries → search → filter_seen → triage → read_pages → extract → score
      ▲                                                                                │
      └──────── next_round ◄── (not enough offers, budget left, max 2 rounds) ◄────────┤
                                                                                       ▼
                                                             save (MCP) → digest → notify
```

| Step | What happens | Model |
|---|---|---|
| `plan_queries` | varied queries, never repeating the ones already tried | fast |
| `search` | web and job APIs in parallel, exact and semantic cache | none |
| `filter_seen` | incremental watch through MCP: a URL is never processed twice | none |
| `triage` | keeps promising results from title and snippet, before any page is read | fast |
| `read_pages` | robots.txt, SSRF check, JSON-LD first, page compression | none |
| `extract` | structured offer validated by Pydantic | fast |
| `score` | score out of 100 with profile excerpts from the RAG | strong |

## LLM providers and routing

| Provider | Key | Free tier |
|---|---|---|
| Groq | `GROQ_API_KEY` | yes |
| Google Gemini | `GEMINI_API_KEY` | yes |
| Mistral AI | `MISTRAL_API_KEY` | yes (Experiment plan) |
| OpenRouter | `OPENROUTER_API_KEY` | `:free` models |
| Ollama | none (local) | yes |
| OpenAI | `OPENAI_API_KEY` | no |
| Anthropic (Claude) | `ANTHROPIC_API_KEY` | no |

Keys can be set in `.env` or directly in the **Models** page, where they are encrypted and never
sent back to the browser. Each provider has a fast model (planning, triage, extraction) and a strong
model (scoring, digest, chat).

| Routing | Behaviour |
|---|---|
| Fixed | always the first active provider |
| Smart | fast or strong model depending on the task, long inputs escalate, automatic failover |
| Performance | ranks models on real results (valid answers, latency) with a little exploration |

Every call is measured. Failing models are paused by a circuit breaker, rate limits are retried
after the delay the provider asks for, and invalid JSON gets one automatic repair attempt.

## MCP server

`backend/mcp_server/server.py` is a FastMCP server over streamable HTTP.

| Type | Names |
|---|---|
| Tools | `list_watches`, `filter_unseen`, `mark_seen`, `save_offers`, `get_new_offers`, `search_offers`, `update_offer_status`, `get_feedback_summary`, `run_watch` |
| Resources | `watch://{slug}`, `offers://new` |
| Prompts | `veille(slug)` |

Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "radar": { "command": "npx", "args": ["-y", "mcp-remote", "http://localhost:8001/mcp"] }
  }
}
```

You can also explore it with `npx @modelcontextprotocol/inspector`.

## Security

Radar is built to run on your own machine. Details and reporting: [SECURITY.md](SECURITY.md).

| Threat | Protection |
|---|---|
| Prompt injection in web pages | instruction hierarchy, content wrapped in `<contenu_non_fiable>`, suspicious lines removed |
| SSRF (agent tricked into reading internal URLs) | http(s) only, every resolved IP and every redirect must be public |
| Leaked API keys | Fernet-encrypted store, write-only API, keys masked in errors and logs |
| Unauthorised access | single account, HttpOnly session cookie, hashed passwords and protected API |
| XSS through offer links | only `http(s)` URLs are stored and rendered as links |
| CSV formula injection | cells starting with `= + - @` are neutralised |
| Personal data | personal e-mails and phone numbers removed, generic mailboxes kept |
| Abuse of sites | robots.txt, per-domain delay, LinkedIn and social networks blocked |
| Runaway costs | minimum 6 h between runs, limits on queries, pages, rounds and tokens |

**Opening the UI to your local network:** set `RADAR_API_TOKEN` and `RADAR_BIND=0.0.0.0`
in `.env`, and serve the UI behind HTTPS with `AUTH_COOKIE_SECURE=true`.

## Performance and cost

| Technique | Where |
|---|---|
| Incremental watch (hashed, normalised URLs) | `repo.filter_unseen` |
| Triage on snippets before reading pages | `triage` node |
| JSON-LD `JobPosting` read without LLM | `tools/web.py` |
| Page compression by similarity to the watch goal | `tools/web.py` |
| Exact LLM cache and semantic search cache (SQLite) | `llm.py`, `tools/web.py` |
| Batched scoring in one call for one-off searches | `quick_search.py` |
| Stable prompt prefix for provider prompt caching | `agent/prompts.py` |
| Trimmed short-term memory, long-term feedback memory | `chat_graph.py`, `repo.feedback_summary` |
| Token budget per run | `context.py` |

## Tests

```bash
# backend: 100+ tests (guardrails, SSRF, watches, secrets, repository, routing, API, MCP)
cd backend && pip install -r requirements-dev.txt && python -m pytest

# frontend: types, unit tests, production build
cd frontend && npm ci && npm run typecheck && npm test && npm run build
```

GitHub Actions runs both suites, a dependency audit (`pip-audit`, `npm audit`) and the Docker build
on every push.

## Project structure

```
radar/
├── backend/
│   ├── app/
│   │   ├── agent/          # LangGraph watch graph, chat agent, prompts, schemas
│   │   ├── tools/          # web search and reading, job APIs, RAG, embeddings, SSRF guard, MCP client
│   │   ├── llm.py          # multi-provider router, circuit breaker, cache
│   │   ├── guardrails.py   # instruction hierarchy, injections, PII
│   │   ├── secrets_store.py
│   │   └── main.py         # REST API and SSE
│   ├── mcp_server/         # custom MCP server
│   └── tests/
├── frontend/               # Next.js 16, React 19, Tailwind 4
├── config/                 # your watches, instructions and profile (Markdown)
├── docs/screenshots/
└── docker-compose.yml
```

## Demo scenario (5 min)

1. **Watches → New watch**: write a file and watch it validate live
   (try `planning: "*/10 * * * *"` to trigger the frequency guardrail).
2. **Save and run**: follow the live timeline (queries, triage, guardrails, scored offers).
3. **Offers**: mark one offer *Interested* and another *Ignore* (long-term memory).
4. Run the same watch again: already-seen URLs are skipped, caches hit, token usage drops.
5. Edit the `.md` file in a text editor: the watch is rescheduled automatically.
6. **Assistant**: "Find Python developer jobs in Antananarivo" (one-off search with cards).
7. **Models**: switch to Performance routing, test a model, look at the statistics.
8. **Claude Desktop**: call `get_new_offers` on the same MCP server.

## Development without Docker

```bash
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
export CONFIG_DIR=../config DATA_DIR=../data MODELS_DIR=../models \
       MCP_URL=http://localhost:8001/mcp API_URL=http://localhost:8000 MCP_HOST=127.0.0.1
python -m mcp_server.server &
uvicorn app.main:app --reload

cd frontend && npm install && npm run dev
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for conventions.

## License

[MIT](LICENSE) © 2026 Ny Ranto Joharitsimba
