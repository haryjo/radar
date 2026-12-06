"""Serveur MCP maison : les outils exposés appliquent les mêmes règles que l'API."""
import pytest

from app.watches import save_watch
from mcp_server import server

WATCH = "---\nnom: Stage IA\nplanning: \"0 8 * * 1-5\"\n---\n\nTrouver des stages en IA.\n"


def test_expected_tools_are_registered():
    names = {tool.name for tool in server.mcp._tool_manager.list_tools()}
    assert {"list_watches", "filter_unseen", "mark_seen", "save_offers", "get_new_offers", "search_offers",
            "update_offer_status", "get_feedback_summary", "run_watch"} <= names


def test_save_and_read_offers_through_mcp_tools():
    save_watch("stage-ia", WATCH)
    result = server.save_offers("stage-ia", [{"url": "https://jobs.example/1", "title": "Stage IA", "score": 85},
                                             {"url": "javascript:alert(1)", "title": "Piège", "score": 99}])
    assert result["saved"] == 1 and result["skipped"] == 1
    offers = server.get_new_offers("stage-ia")
    assert [o["title"] for o in offers] == ["Stage IA"]


def test_offers_cannot_be_saved_for_an_unknown_watch():
    with pytest.raises(ValueError):
        server.save_offers("inexistante", [{"url": "https://jobs.example/1", "title": "X", "score": 50}])


def test_incremental_tools():
    urls = ["https://jobs.example/1", "https://jobs.example/2"]
    server.mark_seen("stage-ia", urls[:1])
    assert server.filter_unseen("stage-ia", urls) == urls[1:]


async def test_run_watch_refuses_path_injection():
    with pytest.raises(ValueError):
        await server.run_watch("../secrets")
