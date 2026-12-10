# Changelog

All notable changes to this project are documented here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Assistant chat history: conversations are saved, listed, reopened, renamed and deleted (`/api/chats`).
- "Searches" tab on each watch: every query run by the agent, its sources, results and the offers it found.
- Offer details panel with every field (salary, contract, reasons, red flags, source query).
- Eight ready-to-use watch templates for common, in-demand jobs (`/api/watches/examples`).

### Fixed
- OpenAI GPT-5 models now go through the Responses API, which fixes the error
  "Function tools with reasoning_effort are not supported" in the assistant.

## [1.0.0] - 2026-12-08

### Added
- English README (`README.md`) and French README (`README.fr.md`), license, security policy, contributing guide.
- Backend test suite (pytest) and frontend tests (Vitest); GitHub Actions CI with dependency audit and Docker build.
- SSRF protection for every page read and redirect.
- Optional API token (`RADAR_API_TOKEN`) and UI password (`RADAR_UI_PASSWORD`).
- Security headers on the API and the web app.

### Changed
- Docker ports bound to `127.0.0.1` by default, containers run with `no-new-privileges`.
- Apify token sent in an `Authorization` header instead of the URL.

### Fixed
- CSV export neutralises spreadsheet formulas.
- API keys are masked in error messages and logs.
- Offer links only accept `http(s)` URLs.

## [0.3.0] - 2026-11-30

### Added
- API keys entered in the app, encrypted at rest.
- Near-miss offers, source and query on each offer, search details per run.
- Tabs per watch (offers, runs, settings) and a "Run now" button.
- One-off search from the assistant with offer cards.

### Fixed
- The assistant recovers when the model calls a tool that does not exist.

## [0.2.0] - 2026-11-25

### Added
- Public job APIs (Jobicy, Arbeitnow, RemoteOK, Himalayas) and Apify connector.
- JSON-LD `JobPosting` parsing, Jina Reader fallback, parallel page reading.
- Live run progress over SSE, models page with provider logos.
- Multi-provider LLM routing (fixed, smart, performance) with circuit breaker.

## [0.1.0] - 2026-11-21

### Added
- Markdown-driven watches with cron scheduling.
- LangGraph watch pipeline, custom MCP server, profile RAG, caches and token budget.
- Next.js dashboard with dark mode and charts.
