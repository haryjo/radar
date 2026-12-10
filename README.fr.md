<div align="center">

<img src="frontend/app/icon.svg" width="72" alt="Logo Radar" />

# Radar

**Un agent IA qui surveille les offres d'emploi pour toi, piloté par de simples fichiers Markdown.**

Décris ce que tu cherches dans un fichier `.md`, choisis un planning : Radar cherche, lit, extrait
et note les nouvelles offres selon ton CV. Seules les nouvelles offres pertinentes te parviennent.

[![CI](https://github.com/haryjo/radar/actions/workflows/ci.yml/badge.svg)](https://github.com/haryjo/radar/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-agent-1C3C3C)
![MCP](https://img.shields.io/badge/MCP-serveur%20maison-8A2BE2)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
[![Licence : MIT](https://img.shields.io/badge/Licence-MIT-green.svg)](LICENSE)

[English](README.md) · **Français**

<img src="docs/screenshots/offres-light.png" alt="Tableau de bord Radar" width="900" />

</div>

---

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Captures](#captures)
- [Démarrage rapide](#démarrage-rapide)
- [Écrire une veille](#écrire-une-veille)
- [Fonctionnement](#fonctionnement)
- [Fournisseurs LLM et routage](#fournisseurs-llm-et-routage)
- [Serveur MCP](#serveur-mcp)
- [Sécurité](#sécurité)
- [Performance et coût](#performance-et-coût)
- [Tests](#tests)
- [Structure du projet](#structure-du-projet)
- [Scénario de démonstration](#scénario-de-démonstration-5-min)
- [Licence](#licence)

## Fonctionnalités

- **Veilles pilotées par Markdown.** Chaque veille est un fichier `.md` : un en-tête YAML pour les
  réglages (planning cron, score minimum, mots-clés, exclusions, sources) et un corps d'instructions en
  langage naturel. Modifier le fichier suffit : la veille est revalidée et replanifiée en une seconde.
- **Agent autonome (LangGraph).** Il planifie ses requêtes, cherche, trie les résultats avant de lire,
  extrait des offres structurées, les note selon ton profil et reformule si les résultats manquent.
- **Sources rapides et gratuites.** DuckDuckGo et des API d'emploi publiques (Jobicy, Arbeitnow,
  RemoteOK, Himalayas), les Actors Apify en option, et la lecture JSON-LD `JobPosting` sans appel LLM.
- **Serveur MCP maison.** Neuf outils, deux ressources et un prompt en streamable HTTP, utilisés par
  l'agent et branchables sur Claude Desktop.
- **Sept fournisseurs LLM.** Groq, Gemini, Mistral, OpenRouter, Ollama (options gratuites), OpenAI et
  Claude. Routage fixe, intelligent ou par performance, avec bascule automatique.
- **RAG sur le profil.** Le CV est indexé (embeddings multilingues + BM25 + reranking) pour justifier
  chaque note.
- **Suivi en direct.** Le flux SSE affiche chaque étape, requête et offre notée au fil de l'eau.
- **Assistant.** Un agent conversationnel aux outils en lecture seule, capable aussi d'une recherche
  ponctuelle sur toutes les sources.
- **Suivi des candidatures.** Vues Retenues, Proches, Intéressé, Candidatures, et export CSV.
- **Garde-fous et sécurité.** Filtrage des injections de prompt, protection SSRF, masquage des données
  personnelles, clés API chiffrées, compte utilisateur, sessions sécurisées et récupération de mot de passe par e-mail.

## Captures

| Mode sombre | Une veille et ses offres |
|---|---|
| ![Mode sombre](docs/screenshots/offres-dark.png) | ![Détail d'une veille](docs/screenshots/veille-detail.png) |
| **Exécution suivie en direct** | **Recherche express dans l'assistant** |
| ![Exécution](docs/screenshots/execution-light.png) | ![Assistant](docs/screenshots/assistant.png) |
| **Veilles Markdown** | **Modèles et routage** |
| ![Veilles](docs/screenshots/veilles.png) | ![Modèles](docs/screenshots/modeles.png) |

<sub>Captures réalisées avec des données de démonstration.</sub>

## Démarrage rapide

Prérequis : Docker avec Compose v2, et une clé LLM gratuite (Groq ou Gemini) ou Ollama en local.

```bash
git clone https://github.com/haryjo/radar.git && cd radar
cp .env.example .env        # ajoute GROQ_API_KEY ou GEMINI_API_KEY (ou saisis les clés plus tard dans l'app)
docker compose up -d --build
```

| Service | URL |
|---|---|
| Interface (et API via `/api`) | http://localhost:3000 |
| Documentation de l'API (Swagger) | http://localhost:8000/docs |
| Serveur MCP | http://localhost:8001/mcp |

Tous les ports écoutent uniquement sur `127.0.0.1`. Au premier démarrage, les modèles d'embeddings et
de reranking (environ 400 Mo) sont téléchargés dans le volume `radar-models`.

À la première ouverture, crée le compte unique de Radar depuis **Créer un compte**. Pour activer
« Mot de passe oublié », configure les variables `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
`SMTP_PASSWORD` et `SMTP_FROM` dans `.env`, puis redémarre les services. Renseigne `APP_URL` avec
l’adresse publique de l’interface si elle n’est pas `http://localhost:3000`. Si l’interface est
exposée en HTTPS, active aussi `AUTH_COOKIE_SECURE=true`.

**Tout en local, sans clé :**

```bash
docker compose --profile local-llm up -d --build
docker compose exec ollama ollama pull qwen2.5:3b
docker compose exec ollama ollama pull qwen2.5:7b
```

Active ensuite Ollama dans la page **Modèles**.

**Connexion lente ou instable :** les Dockerfiles gardent un cache pip et npm et réessaient en cas de
coupure. Relance simplement le build, ou construis les images une par une
(`docker compose build api`, puis `docker compose build web`).

## Écrire une veille

`config/veilles/stage-ia-madagascar.md` :

```markdown
---
nom: Stage IA Madagascar
planning: "0 8 * * 1-5"          # du lundi au vendredi à 8 h (au moins 6 h entre deux exécutions)
score_minimum: 65
mots_cles: [stage développeur IA, stage python Antananarivo]
localisation: Antananarivo ou télétravail
fraicheur_jours: 7
connecteurs: [web, jobicy, himalayas]
exclure: [stage non rémunéré]
notification: app
---

# Objectif
Trouver des stages de fin d'études ou premiers emplois en IA, automatisation ou développement web.

# Instructions
- Augmente le score si l'offre parle d'agents IA, de chatbot ou d'automatisation.
- Ignore les cabinets de recrutement qui ne nomment pas l'entreprise.
```

| Champ | Exemple | Règle |
|---|---|---|
| `nom` | `Stage IA Madagascar` | obligatoire |
| `planning` | `"0 8 * * 1-5"` | cron à 5 champs, au moins 6 h entre deux exécutions |
| `score_minimum` | `65` | 0 à 100 ; les offres jusqu'à 20 points en dessous sont gardées comme « proches » |
| `mots_cles` | `[stage python]` | 15 maximum |
| `connecteurs` | `[web, jobicy]` | `web`, `jobicy`, `arbeitnow`, `remoteok`, `himalayas`, `apify` |
| `exclure` | `[stage non rémunéré]` | exclusion stricte, sans LLM |
| `fraicheur_jours` | `7` | 1 à 60 |
| `max_resultats` | `10` | 1 à 30 |
| `notification` | `app` | `app`, `telegram` ou `aucune` |
| `budget_tokens` | `40000` | plafond optionnel par exécution |
| `apify_actor` | `auteur/nom-actor` | avec le connecteur `apify` |

Les champs inconnus sont refusés et les erreurs s'affichent dans l'interface. Les règles générales
sont dans `config/instructions/AGENT.md` et `scoring.md`, ton profil dans `config/profil/cv.md` et
`preferences.md`.

## Fonctionnement

```mermaid
flowchart LR
    MD["config/*.md<br/>veilles · instructions · profil"] -->|watchdog| API
    subgraph API["FastAPI (:8000)"]
        S[APScheduler<br/>cron par veille] --> G[Graphe LangGraph<br/>de veille]
        C[Agent conversationnel]
        R[(RAG du profil)]
        G --> R
    end
    G -->|recherche / lecture| WEB[DuckDuckGo · API d'emploi<br/>Apify · pages web]
    G -->|routeur LLM| LLM[Groq · Gemini · Mistral · OpenRouter<br/>Ollama · OpenAI · Claude]
    G -->|MCP streamable HTTP| MCP["Serveur MCP maison (:8001)"]
    C --> MCP
    MCP --> DB[(SQLite<br/>offres · URL vues · exécutions)]
    UI["Next.js (:3000)"] -->|proxy /api + SSE| API
    CD[Claude Desktop] --> MCP
```

Une exécution du graphe de veille (`backend/app/agent/watch_graph.py`) :

```
load_context → plan_queries → search → filter_seen → triage → read_pages → extract → score
      ▲                                                                                │
      └──────── next_round ◄── (pas assez d'offres, budget OK, 2 tours max) ◄──────────┤
                                                                                       ▼
                                                             save (MCP) → digest → notify
```

| Étape | Rôle | Modèle |
|---|---|---|
| `plan_queries` | requêtes variées, sans répéter celles déjà essayées | rapide |
| `search` | web et API d'emploi en parallèle, cache exact et sémantique | aucun |
| `filter_seen` | veille incrémentale via MCP : une URL n'est jamais traitée deux fois | aucun |
| `triage` | garde les résultats prometteurs sur titre et extrait, avant toute lecture | rapide |
| `read_pages` | robots.txt, contrôle SSRF, JSON-LD d'abord, compression des pages | aucun |
| `extract` | fiche structurée validée par Pydantic | rapide |
| `score` | note sur 100 avec des extraits du profil trouvés par le RAG | puissant |

**Offres retenues, proches et suivi.** Radar ne postule jamais à ta place : « Ouvrir l'offre » mène à
l'annonce, et les statuts Intéressé, J'ai postulé, Entretien et Ignorer servent à ton suivi tout en
apprenant tes goûts à l'agent.

## Fournisseurs LLM et routage

| Fournisseur | Clé | Offre gratuite |
|---|---|---|
| Groq | `GROQ_API_KEY` | oui |
| Google Gemini | `GEMINI_API_KEY` | oui |
| Mistral AI | `MISTRAL_API_KEY` | oui (offre Experiment) |
| OpenRouter | `OPENROUTER_API_KEY` | modèles `:free` |
| Ollama | aucune (local) | oui |
| OpenAI | `OPENAI_API_KEY` | non |
| Anthropic (Claude) | `ANTHROPIC_API_KEY` | non |

Les clés se saisissent dans `.env` ou directement dans la page **Modèles**, où elles sont chiffrées et
jamais renvoyées au navigateur. Chaque fournisseur a un modèle rapide (planification, tri, extraction)
et un modèle puissant (notation, synthèse, assistant).

| Routage | Comportement |
|---|---|
| Fixe | toujours le premier fournisseur actif |
| Intelligent | modèle rapide ou puissant selon la tâche, montée en gamme pour les entrées longues, bascule automatique |
| Performance | classe les modèles selon leurs résultats réels (réponses valides, latence), avec un peu d'exploration |

Chaque appel est mesuré. Un disjoncteur met en pause les modèles en échec, les quotas sont réessayés
après le délai demandé par le fournisseur, et un JSON invalide a droit à une tentative de réparation.

## Serveur MCP

`backend/mcp_server/server.py` est un serveur FastMCP en streamable HTTP.

| Type | Noms |
|---|---|
| Outils | `list_watches`, `filter_unseen`, `mark_seen`, `save_offers`, `get_new_offers`, `search_offers`, `update_offer_status`, `get_feedback_summary`, `run_watch` |
| Ressources | `watch://{slug}`, `offers://new` |
| Prompts | `veille(slug)` |

Claude Desktop (`claude_desktop_config.json`) :

```json
{
  "mcpServers": {
    "radar": { "command": "npx", "args": ["-y", "mcp-remote", "http://localhost:8001/mcp"] }
  }
}
```

Tu peux aussi l'explorer avec `npx @modelcontextprotocol/inspector`.

## Sécurité

Radar est conçu pour tourner sur ta propre machine. Détails et signalement : [SECURITY.md](SECURITY.md).

| Menace | Protection |
|---|---|
| Injection de prompt dans les pages web | hiérarchie des instructions, contenu isolé dans `<contenu_non_fiable>`, lignes suspectes retirées |
| SSRF (agent poussé à lire une URL interne) | http(s) uniquement, chaque IP résolue et chaque redirection doivent être publiques |
| Fuite de clés API | stockage chiffré (Fernet), API en écriture seule, clés masquées dans les erreurs et journaux |
| Accès non autorisé | compte unique, cookie de session HttpOnly, mot de passe haché et API protégée |
| XSS via les liens d'offres | seules les URL `http(s)` sont enregistrées et affichées en lien |
| Injection de formules CSV | les cellules commençant par `= + - @` sont neutralisées |
| Données personnelles | e-mails personnels et téléphones retirés, adresses génériques conservées |
| Abus envers les sites | robots.txt, délai par domaine, LinkedIn et réseaux sociaux bloqués |
| Coûts incontrôlés | 6 h minimum entre deux exécutions, limites de requêtes, pages, tours et tokens |

**Ouvrir l'interface au réseau local :** définis `RADAR_API_TOKEN` et `RADAR_BIND=0.0.0.0`
dans `.env`, et place l’interface derrière HTTPS avec `AUTH_COOKIE_SECURE=true`.

## Performance et coût

| Technique | Où |
|---|---|
| Veille incrémentale (hash des URL normalisées) | `repo.filter_unseen` |
| Tri sur extraits avant lecture des pages | nœud `triage` |
| JSON-LD `JobPosting` lu sans LLM | `tools/web.py` |
| Compression des pages par similarité avec l'objectif | `tools/web.py` |
| Cache exact des réponses LLM et cache sémantique des recherches (SQLite) | `llm.py`, `tools/web.py` |
| Notation groupée en un seul appel pour la recherche express | `quick_search.py` |
| Préfixe de prompt stable (cache de prompt des fournisseurs) | `agent/prompts.py` |
| Mémoire court terme taillée, mémoire long terme des retours | `chat_graph.py`, `repo.feedback_summary` |
| Budget de tokens par exécution | `context.py` |

## Tests

```bash
# backend : plus de 100 tests (garde-fous, SSRF, veilles, clés, stockage, routage, API, MCP)
cd backend && pip install -r requirements-dev.txt && python -m pytest

# frontend : types, tests unitaires, build de production
cd frontend && npm ci && npm run typecheck && npm test && npm run build
```

GitHub Actions lance les deux suites, un audit des dépendances (`pip-audit`, `npm audit`) et le build
Docker à chaque push.

## Structure du projet

```
radar/
├── backend/
│   ├── app/
│   │   ├── agent/          # graphe de veille LangGraph, assistant, prompts, schémas
│   │   ├── tools/          # recherche et lecture web, API d'emploi, RAG, embeddings, garde SSRF, client MCP
│   │   ├── llm.py          # routeur multi-fournisseurs, disjoncteur, cache
│   │   ├── guardrails.py   # hiérarchie des instructions, injections, données personnelles
│   │   ├── secrets_store.py
│   │   └── main.py         # API REST et SSE
│   ├── mcp_server/         # serveur MCP maison
│   └── tests/
├── frontend/               # Next.js 16, React 19, Tailwind 4
├── config/                 # tes veilles, instructions et profil (Markdown)
├── docs/screenshots/
└── docker-compose.yml
```

## Scénario de démonstration (5 min)

1. **Veilles → Nouvelle veille** : écrire un fichier et voir la validation en direct
   (essayer `planning: "*/10 * * * *"` pour déclencher le garde-fou de fréquence).
2. **Enregistrer et lancer** : suivre la frise en direct (requêtes, tri, garde-fous, offres notées).
3. **Offres** : marquer une offre « Intéressé » et une autre « Ignorer » (mémoire long terme).
4. Relancer la même veille : URL déjà vues ignorées, caches utilisés, tokens en baisse.
5. Modifier le fichier `.md` dans un éditeur : la veille est replanifiée automatiquement.
6. **Assistant** : « Cherche des offres de développeur Python à Antananarivo » (cartes d'offres).
7. **Modèles** : passer en routage Performance, tester un modèle, regarder les statistiques.
8. **Claude Desktop** : appeler `get_new_offers` sur le même serveur MCP.

## Développement sans Docker

```bash
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
export CONFIG_DIR=../config DATA_DIR=../data MODELS_DIR=../models \
       MCP_URL=http://localhost:8001/mcp API_URL=http://localhost:8000 MCP_HOST=127.0.0.1
python -m mcp_server.server &
uvicorn app.main:app --reload

cd frontend && npm install && npm run dev
```

Conventions de contribution : [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE) © 2026 Ny Ranto Joharitsimba
