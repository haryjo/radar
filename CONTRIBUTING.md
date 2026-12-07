# Contributing

Thanks for your interest in Radar.

## Workflow

1. Create a branch from `main`: `feat/<topic>`, `fix/<topic>`, `docs/<topic>` or `chore/<topic>`.
2. Keep commits small and use [Conventional Commits](https://www.conventionalcommits.org/):
   `feat(agent): ...`, `fix(web): ...`, `docs: ...`, `test: ...`, `chore(deps): ...`.
3. Run the checks below, then open a pull request.

## Checks

```bash
cd backend && python -m pytest
cd frontend && npm run typecheck && npm test && npm run build
```

## Conventions

- Python 3.12, type hints, no network calls in tests (use `httpx.MockTransport` or monkeypatch).
- User-facing text is in French; code, commits and identifiers are in English.
- Never commit `.env`, API keys or real personal data (the CV in `config/profil/` is an example).
- A new job source goes in `backend/app/tools/sources.py` and must return items through `normalize()`.
