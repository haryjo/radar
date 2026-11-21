"""Agent conversationnel : le LLM choisit lui-même ses outils.

Outils : recherche web, lecture de page, profil (RAG) et 4 outils du serveur MCP en lecture seule.
Les outils MCP sont enveloppés ici et renvoient toujours du texte : le format reste identique quel que
soit le fournisseur (certains refusent les contenus d'outil structurés).
"""
import json
import logging

from langchain_core.messages import SystemMessage, trim_messages
from langchain_core.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

from ..guardrails import SYSTEM_RULES, wrap_untrusted
from ..llm import chat_runnable
from ..tools.mcp_client import mcp_call
from ..tools.profile_rag import profile_index
from ..tools.web import read_page, search_web
from ..watches import read_instructions

log = logging.getLogger("radar.chat")
MAX_HISTORY_TOKENS = 6000

CHAT_SYSTEM = SYSTEM_RULES + """

# Rôle
Tu es Radar, l'assistant de veille d'offres de l'utilisateur. Réponds en français, de façon concise et structurée.
- Pour les offres déjà trouvées par les veilles, utilise d'abord nouvelles_offres ou chercher_offres.
- Pour une information récente, utilise recherche_web puis lire_page.
- Pour juger l'adéquation avec le candidat, utilise chercher_profil.
- Cite toujours l'URL source d'une offre. N'invente jamais d'offre."""


def _json(data) -> str:
    return json.dumps(data, ensure_ascii=False, default=str)[:12000]


@tool
async def recherche_web(requete: str) -> str:
    """Recherche web (DuckDuckGo). Renvoie titres, extraits et URLs."""
    try:
        results = await search_web(requete, max_results=6)
    except Exception as exc:  # noqa: BLE001
        return f"Recherche indisponible : {exc}"
    listing = "\n".join(f"- {r['title']} | {r['snippet'][:200]} | {r['url']}" for r in results) or "Aucun résultat"
    return wrap_untrusted(listing, "recherche web")[0]


@tool
async def lire_page(url: str) -> str:
    """Lit le contenu principal d'une page web (offre d'emploi, page carrières)."""
    page = await read_page(url, max_chars=4000)
    if page.get("error"):
        return f"Lecture impossible : {page['error']}"
    return wrap_untrusted(f"{page['title']}\n\n{page['content']}", url)[0]


@tool
async def chercher_profil(question: str) -> str:
    """Cherche dans le profil du candidat (CV, préférences) les passages utiles."""
    chunks = await profile_index.asearch(question, k=4)
    return "\n---\n".join(c["text"] for c in chunks) or "Profil vide ou index indisponible"


@tool
async def nouvelles_offres(veille: str = "", score_minimum: int = 0, limite: int = 10) -> str:
    """Offres non encore traitées trouvées par les veilles (serveur MCP). veille : identifiant optionnel."""
    return _json(await mcp_call("get_new_offers", {"watch": veille or None, "min_score": score_minimum,
                                                   "limit": max(1, min(limite, 30))}))


@tool
async def chercher_offres(texte: str, limite: int = 10) -> str:
    """Recherche plein texte dans toutes les offres trouvées (titre, entreprise, compétences)."""
    return _json(await mcp_call("search_offers", {"text": texte, "limit": max(1, min(limite, 30))}))


@tool
async def lister_veilles() -> str:
    """Liste les veilles configurées (fichiers Markdown) avec leur statut."""
    return _json(await mcp_call("list_watches", {}))


@tool
async def retours_utilisateur(veille: str) -> str:
    """Mémoire long terme : entreprises et compétences appréciées ou ignorées sur une veille."""
    return _json(await mcp_call("get_feedback_summary", {"watch": veille}))


# Garde-fou : aucun outil d'écriture n'est exposé à la conversation.
TOOLS = [recherche_web, lire_page, chercher_profil, nouvelles_offres, chercher_offres, lister_veilles,
         retours_utilisateur]


def _count_tokens(messages) -> int:
    try:
        from langchain_core.messages.utils import count_tokens_approximately
        return count_tokens_approximately(messages)
    except ImportError:
        return sum(len(str(m.content)) // 4 for m in messages)


def build_chat_graph(checkpointer):
    system = SystemMessage(CHAT_SYSTEM + "\n\n# Instructions générales\n" + read_instructions())

    async def agent(state: MessagesState):
        # Le modèle est résolu à chaque tour : un changement de réglages s'applique immédiatement.
        model, _ = chat_runnable(TOOLS)
        history = trim_messages(state["messages"], max_tokens=MAX_HISTORY_TOKENS, strategy="last",
                                token_counter=_count_tokens, start_on="human", include_system=False)
        return {"messages": [await model.ainvoke([system, *history])]}

    graph = StateGraph(MessagesState)
    graph.add_node("agent", agent)
    graph.add_node("tools", ToolNode(TOOLS, handle_tool_errors=True))
    graph.add_edge(START, "agent")
    graph.add_conditional_edges("agent", tools_condition)
    graph.add_edge("tools", "agent")
    return graph.compile(checkpointer=checkpointer)


def tool_preview(content) -> str:
    text = content if isinstance(content, str) else json.dumps(content, ensure_ascii=False, default=str)
    return text[:240]
