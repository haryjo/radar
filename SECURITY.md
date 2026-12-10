# Security policy

## Reporting a vulnerability

Please do not open a public issue for security problems. Use GitHub's
[private vulnerability reporting](https://github.com/haryjo/radar/security/advisories/new)
or e-mail ranto.joharitsimba@gmail.com with the steps to reproduce. You should get an answer within a week.

## Deployment model

Radar is designed to run on your own computer. With the default `docker-compose.yml`:

- the web app, API, MCP server and Ollama listen on `127.0.0.1` only;
- containers run as non-root users with `no-new-privileges`.

Before exposing the web app to a network, set in `.env`:

| Variable | Effect |
|---|---|
| First account | The first registration creates the only account; create it before exposing the app |
| `RADAR_API_TOKEN` | the API refuses any request without this token; the web server adds it, the browser never sees it |
| `RADAR_SECRET_KEY` | key used to encrypt API keys entered in the app (otherwise generated in the data volume) |
| `RADAR_BIND=0.0.0.0` | only then is the web app reachable from other machines |
| HTTPS + `AUTH_COOKIE_SECURE=true` | required for secure session cookies on a network deployment |

Do not expose ports 8000 (API) or 8001 (MCP) directly. Put a reverse proxy with HTTPS in front of
port 3000 if Radar must be reachable from the Internet.
Password recovery requires SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`,
`SMTP_FROM`) and the public frontend URL in `APP_URL`.

## What is protected

| Threat | Protection | Code |
|---|---|---|
| Prompt injection from web pages | system rules first, web content wrapped as untrusted data, suspicious lines removed | `backend/app/guardrails.py` |
| SSRF | http(s) only, no credentials in URLs, internal hostnames refused, every resolved IP and every redirect must be public, response size capped | `backend/app/tools/url_guard.py`, `tools/web.py` |
| API key disclosure | Fernet-encrypted store (`0600`), write-only API that returns only the last 4 characters, keys masked in errors, logs and run reports, Apify token sent in a header | `backend/app/secrets_store.py` |
| Unauthorised access | single account, scrypt password hashes, random HttpOnly sessions, auth middleware and path-safe API proxy | `backend/app/auth.py`, `backend/app/main.py`, `frontend/proxy.ts`, `frontend/app/api/[...path]/route.ts` |
| XSS | offer URLs must be http(s) to be stored and rendered as links, Markdown rendered without raw HTML, security headers | `backend/app/repo.py`, `frontend/lib/safe-url.ts`, `frontend/next.config.ts` |
| CSV formula injection | cells starting with `= + - @` are prefixed with `'` | `backend/app/main.py` |
| Path traversal | watch identifiers restricted to `[a-z0-9-]`, editable files from a fixed list | `backend/app/watches.py` |
| Unsafe YAML | front matter parsed with the safe loader, unknown fields rejected | `backend/app/watches.py` |
| Personal data | personal e-mails and phone numbers removed before storage, in the agent and in the MCP server | `backend/app/guardrails.py`, `repo.py` |
| Resource abuse | minimum 6 h between runs, limits on queries, pages, rounds and tokens, robots.txt and per-domain delay | `backend/app/watches.py`, `context.py` |

These protections are covered by tests in `backend/tests/` (notably `test_url_guard.py`,
`test_secrets_store.py`, `test_api.py` and `test_guardrails.py`). Dependencies are audited in CI with
`pip-audit` and `npm audit`, and kept up to date by Dependabot.

## Known limits

- DNS rebinding between the SSRF check and the request is mitigated, not eliminated.
- The prompt-injection filter is pattern-based: it reduces risk but cannot catch every phrasing. The agent's
  tools are read-only or limited to the Radar database, which bounds the impact.
- Radar has one account and shared data by design; it does not isolate multiple users.
