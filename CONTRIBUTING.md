# Contributing

Thanks for your interest in Radar.

## Workflow

1. Create a branch from `main`: `feat/<topic>`, `fix/<topic>`, `docs/<topic>` or `chore/<topic>`.
2. Keep commits small and use [Conventional Commits](https://www.conventionalcommits.org/):
   `feat(agent): ...`, `fix(web): ...`, `docs: ...`, `test: ...`, `chore(deps): ...`.
3. Run the checks below, then open a pull request.

## Code review

- Every change goes through a pull request into `main`; do not push to `main` directly.
- One approving review is required before merging, from the CODEOWNERS of the touched paths.
- CI must be green (Backend, Frontend, Docker images). The Dependency audit job is not
  required yet: it currently fails on the known Vitest advisories fixed by the pending
  Dependabot update.
- These rules are enforced by the GitHub branch ruleset (Settings > Rulesets), not by files:
  require a pull request, one CODEOWNERS approval, the CI status checks above, and signed
  commits (see below).

## Signing commits (required)

GitHub shows **Unverified** for unsigned commits. Sign every commit with SSH (works the
same on Windows, macOS and Linux), once per developer, with your own key:

```bash
ssh-keygen -t ed25519 -C "your GitHub email"   # skip if you already have a key
# GitHub > Settings > SSH and GPG keys > New SSH key > type "Signing", paste the .pub key
git config gpg.format ssh
git config user.signingkey ~/.ssh/id_ed25519.pub
git config commit.gpgsign true
git config tag.gpgsign true
```

Your commit email must be linked to your GitHub account, otherwise GitHub still shows
Unverified. Check with `git log --show-signature -1`. Historical commits made before this
was set up stay Unverified: they are not rewritten (that would change every hash and the
published tags); signing applies from now on.

## Dependency updates (Dependabot policy)

Dependabot is configured in `.github/dependabot.yml` to stay quiet and actionable:

- **Grouped**: one PR per ecosystem per month (`pip`, `npm`, `github-actions`), never one
  PR per package. Majors are excluded from groups and reviewed on their own.
- **Capped**: at most 1 open Dependabot PR per ecosystem, monthly cadence — the inbox and
  the PR list stay readable.
- **Severity triage**: minor/patch updates are routine (merge when CI is green). Major
  updates are read carefully: check the linked release notes and the CI result before
  merging; a red CI (tests, Docker build, dependency audit) means hold the merge.
- **Security updates bypass this schedule**: Dependabot security alerts open immediately
  and should be merged promptly, especially when the dependency audit job reports them.
- Before merging any Dependabot PR: CI green (Backend, Frontend, Docker images, audit),
  then merge. Stale PRs based on an old `main` are closed and replaced by the next
  monthly grouped PR against current `main`.

## SonarQube Cloud (optional, owner setup)

Code quality analysis runs in CI through SonarQube Cloud (free for public repositories)
instead of a self-hosted SonarQube server, to avoid hosting a database and a scanner locally.
It activates automatically once configured; until then the CI job logs a warning and skips.

Two ways to set it up:

- **Repository owner (preferred):** create an account and an organization on
  <https://sonarcloud.io>, import this repository (this installs the SonarCloud GitHub App,
  which needs repository admin rights), then fill in `sonar-project.properties` and add the
  token as the `SONAR_TOKEN` repository secret (Settings > Secrets and variables > Actions).
- **Personal account, no admin rights needed:** create your own SonarCloud account and
  organization, then create the project *manually* (do not use the GitHub import flow, which
  requires admin rights on the repository). Fill in `sonar.organization` and
  `sonar.projectKey` from that manual project. Analysis then runs locally with your own token
  (keep it in an environment variable, never commit it) until a repository admin adds the
  `SONAR_TOKEN` secret to enable the CI job:

  ```bash
  # PowerShell: $env:SONAR_TOKEN = "..."   (bash: export SONAR_TOKEN=...)
  docker run --rm -e SONAR_HOST_URL=https://sonarcloud.io -e SONAR_TOKEN \
    -v "${PWD}:/usr/src" sonarsource/sonar-scanner-cli
  ```

Once the first analysis is green, add the Sonar quality gate as a required status check
in the branch ruleset. Until then it is advisory only, like the dependency audit.
Bandit (below) covers Python security findings in CI regardless of SonarCloud.

## Checks

```bash
cd backend && python -m ruff check app tests
cd backend && python -m pytest -q --cov=app --cov-report=xml:coverage.xml --cov-fail-under=40
cd backend && python -m bandit -r app -ll -s B104,B608
cd frontend && npm run typecheck && npm test && npm run build
```

Backend coverage must stay at or above the floor in `backend/pyproject.toml`
(currently 40 %; raise it when real coverage grows, never lower it).
Ruff currently enforces critical errors only (`E9`, `F` in `backend/pyproject.toml`);
expand the rule set progressively in separate PRs.

## Conventions

- Python 3.12, type hints, no network calls in tests (use `httpx.MockTransport` or monkeypatch).
- User-facing text is in French; code, commits and identifiers are in English.
- Never commit `.env`, API keys or real personal data (the CV in `config/profil/` is an example).
- A new job source goes in `backend/app/tools/sources.py` and must return items through `normalize()`.
