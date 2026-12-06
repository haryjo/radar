"""Recherche express : le texte envoyé au LLM reste un JSON valide, même tronqué."""
import json

from app.quick_search import to_tool_text


def test_tool_text_stays_valid_json_when_too_long():
    offers = [{"title": f"Offre {i}", "company": "X" * 200, "location": "Antananarivo", "score": 90 - i,
               "reason": "R" * 300, "url": f"https://jobs.example/{i}", "source": "jobicy", "contract": "CDI"}
              for i in range(60)]
    text = to_tool_text({"query": "python", "offers": offers, "sources": {}})
    data = json.loads(text)
    assert len(text) <= 9000
    assert 0 < len(data["offers"]) < 60
    assert data["offers"][0]["title"] == "Offre 0"  # on garde les meilleures
