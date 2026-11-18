# Radar : agent de veille d'offres piloté par fichiers Markdown

Radar surveille automatiquement les offres d'emploi, de stage et de missions freelance.
Chaque veille est un fichier `.md` : l'en-tête YAML contient les paramètres (planning, score minimum,
exclusions), le corps contient les instructions en langage naturel. L'agent planifie ses recherches,
lit les pages, extrait et note les offres, puis ne livre **que les nouvelles offres pertinentes**.

Stack gratuite par défaut : Python, LangGraph, LangChain, MCP (FastMCP), LLM au choix (Groq, Gemini, Mistral,
OpenRouter, Ollama, ou OpenAI et Claude en payant), DuckDuckGo,
trafilatura, fastembed, FlashRank, SQLite, Next.js 16, Tailwind 4.

## Démarrage rapide

```bash
cp .env.example .env
docker compose up -d --build
```

Interface : http://localhost:3000
