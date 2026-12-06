"""Stockage des offres : validation des URL, données personnelles, doublons, filtres et statuts."""
import pytest

from app import repo


def offer(**overrides):
    base = {"url": "https://jobs.example.mg/offre/1", "title": "Développeur Python", "company": "Nova Digital",
            "score": 82, "skills": ["Python", "FastAPI"], "reasons": ["Stack alignée"], "summary": "Agents IA"}
    return {**base, **overrides}


def test_offers_are_saved_once_per_watch_and_url():
    assert repo.save_offers("stage-ia", [offer()]) == {"saved": 1, "skipped": 0}
    assert repo.save_offers("stage-ia", [offer()]) == {"saved": 0, "skipped": 1}
    assert repo.save_offers("autre-veille", [offer()])["saved"] == 1


@pytest.mark.parametrize("url", ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "", "/relatif"])
def test_non_http_urls_are_never_stored(url):
    assert repo.save_offers("stage-ia", [offer(url=url)]) == {"saved": 0, "skipped": 1}


def test_personal_data_is_removed_before_storage():
    repo.save_offers("stage-ia", [offer(contact="jean.rakoto@gmail.com", summary="Appeler le 034 12 345 67")])
    stored = repo.list_offers(watch="stage-ia")[0]
    assert "jean.rakoto" not in stored["contact"]
    assert "345 67" not in stored["summary"]


def test_score_and_lengths_are_bounded():
    repo.save_offers("stage-ia", [offer(score=999, title="T" * 1000, skills=["x" * 100] * 50)])
    stored = repo.list_offers(watch="stage-ia")[0]
    assert stored["score"] == 100
    assert len(stored["title"]) <= 300
    assert len(stored["skills"]) <= 15 and all(len(s) <= 40 for s in stored["skills"])


def test_near_offers_are_separated_from_kept_offers():
    repo.save_offers("stage-ia", [offer(url="https://a.example/1", score=80),
                                  offer(url="https://a.example/2", score=55, kept=False)])
    assert [o["score"] for o in repo.list_offers(kept=True)] == [80]
    assert [o["score"] for o in repo.list_offers(kept=False)] == [55]
    assert len(repo.list_offers()) == 2


def test_filters_sort_and_search():
    repo.save_offers("stage-ia", [offer(url="https://a.example/1", score=60, title="Data analyst"),
                                  offer(url="https://a.example/2", score=90, title="Ingénieur LLM")])
    assert [o["score"] for o in repo.list_offers(sort="score")] == [90, 60]
    assert [o["title"] for o in repo.list_offers(search="LLM")] == ["Ingénieur LLM"]
    assert repo.list_offers(min_score=70)[0]["title"] == "Ingénieur LLM"


def test_search_is_parameterized():
    repo.save_offers("stage-ia", [offer()])
    assert repo.list_offers(search="'; DROP TABLE offers; --") == []
    assert len(repo.list_offers()) == 1


def test_status_workflow_and_validation():
    repo.save_offers("stage-ia", [offer()])
    offer_id = repo.list_offers()[0]["id"]
    assert repo.update_offer_status(offer_id, "postule")["status"] == "postule"
    assert len(repo.list_offers(status="postule,entretien")) == 1
    assert repo.list_offers(status="inconnu") == []
    with pytest.raises(ValueError):
        repo.update_offer_status(offer_id, "supprime")
    with pytest.raises(KeyError):
        repo.update_offer_status("absent", "postule")


def test_seen_urls_make_watches_incremental():
    urls = ["https://a.example/1", "https://a.example/2"]
    assert repo.filter_unseen("stage-ia", urls) == urls
    repo.mark_seen("stage-ia", urls[:1])
    assert repo.filter_unseen("stage-ia", urls) == urls[1:]
    assert repo.filter_unseen("autre-veille", urls) == urls
