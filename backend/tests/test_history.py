"""Historique de l'assistant, recherches faites par une veille, modèles de veilles et routage OpenAI."""
import json

import pytest
from fastapi.testclient import TestClient

from app import db, repo
from app.main import app
from app.providers import PROVIDERS
from app.watches import load_examples


@pytest.fixture
def client():
    test_client = TestClient(app)
    response = test_client.post("/api/auth/register", json={
        "email": "test@example.com", "password": "un-mot-de-passe-solide",
    })
    assert response.status_code == 201
    return test_client


def test_chat_history_is_saved_listed_renamed_and_deleted(client):
    repo.add_chat_message("web-abc123", "user", "Trouve des offres de téléconseiller à Antananarivo")
    repo.add_chat_message("web-abc123", "assistant", "Voici 3 offres.", [{"name": "recherche_express", "detail": "x"}],
                          {"offers": [], "sources": [], "total": 3, "duration": 1.2})
    chats = client.get("/api/chats").json()
    assert chats[0]["id"] == "web-abc123" and chats[0]["messages"] == 2
    assert chats[0]["title"].startswith("Trouve des offres")
    chat = client.get("/api/chats/web-abc123").json()
    assert [m["role"] for m in chat["messages"]] == ["user", "assistant"]
    assert chat["messages"][1]["tools"][0]["name"] == "recherche_express"
    assert chat["messages"][1]["express"]["total"] == 3
    assert client.patch("/api/chats/web-abc123", json={"title": "Téléconseiller"}).json()["title"] == "Téléconseiller"
    assert client.get("/api/chats/inconnu").status_code == 404


def test_chat_thread_id_is_validated(client):
    resp = client.post("/api/chat", json={"message": "bonjour", "thread_id": "../../etc"})
    assert resp.status_code == 422


def test_long_titles_are_shortened():
    repo.add_chat_message("t1", "user", "mot " * 60)
    assert len(repo.list_chats()[0]["title"]) <= 70


def test_watch_searches_are_grouped_with_their_offers():
    events = [{"type": "event", "kind": "search", "message": "2 recherches", "data": {"searches": [
        {"source": "web", "label": "Recherche web", "query": "téléconseiller Antananarivo", "count": 8, "error": None},
        {"source": "jobicy", "label": "Jobicy", "query": "téléconseiller Antananarivo", "count": 2, "error": "délai"},
    ]}}]
    with db.get_conn() as conn:
        for _ in range(2):
            conn.execute("INSERT INTO runs (watch, trigger, status, started_at, events) VALUES (?, ?, ?, ?, ?)",
                         ("centre-appels", "manuel", "done", db.now_iso(), json.dumps(events)))
    repo.save_offers("centre-appels", [{"url": "https://jobs.example/a", "title": "Téléconseiller", "score": 80,
                                        "query": "téléconseiller Antananarivo"}])
    result = repo.watch_searches("centre-appels")
    assert result["runs_scanned"] == 2
    entry = result["queries"][0]
    assert entry["query"] == "téléconseiller Antananarivo"
    assert entry["results"] == 20 and entry["errors"] == 2 and entry["runs"] == 2
    assert entry["sources"] == ["Recherche web", "Jobicy"]
    found = repo.list_offers(watch="centre-appels", from_query="téléconseiller Antananarivo")
    assert len(found) == 1 and entry["offers"] == 1


def test_examples_are_valid_watches(client):
    examples = load_examples()
    assert len(examples) >= 6
    for example in examples:
        assert example["description"] and example["content"].startswith("---")
    assert client.get("/api/watches/examples").json()[0]["slug"] == examples[0]["slug"]


def test_openai_uses_the_responses_api(monkeypatch):
    """Les modèles GPT-5 refusent les outils sur /v1/chat/completions : on passe par /v1/responses."""
    from app import llm, secrets_store
    monkeypatch.setattr(secrets_store, "get", lambda name: "sk-test-0123456789abcdef")
    llm.clear_model_cache()
    try:
        assert llm.build_chat_model(llm.Target("openai", "gpt-5.6-terra", "strong"), for_tools=True).use_responses_api
        assert not llm.build_chat_model(llm.Target("groq", "openai/gpt-oss-20b", "fast")).use_responses_api
        assert PROVIDERS["openai"].responses_api
    finally:
        llm.clear_model_cache()
