"""API HTTP : jeton d'accès, en-têtes de sécurité, clés jamais exposées, export CSV sûr, validation."""
import pytest
from fastapi.testclient import TestClient

from app import repo, secrets_store
from app.config import settings
from app.main import app


@pytest.fixture
def client():
    # Sans « with » : le cycle de vie (planificateur, index RAG) ne démarre pas, inutile ici.
    test_client = TestClient(app)
    response = test_client.post("/api/auth/register", json={
        "email": "test@example.com", "password": "un-mot-de-passe-solide",
    })
    assert response.status_code == 201
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    return test_client


def test_register_login_and_single_account(client):
    assert client.get("/api/auth/me").json() == {"email": "test@example.com"}
    assert client.post("/api/auth/register", json={
        "email": "other@example.com", "password": "un-autre-mot-de-passe",
    }).status_code == 409
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/secrets").status_code == 401
    assert client.post("/api/auth/login", json={
        "email": "TEST@example.com", "password": "un-mot-de-passe-solide",
    }).status_code == 200
    assert client.post("/api/auth/login", json={
        "email": "test@example.com", "password": "mauvais-mot-de-passe",
    }).status_code == 401


def test_password_reset_invalidates_sessions(client, monkeypatch):
    sent = {}
    monkeypatch.setattr(settings, "smtp_host", "smtp.example.com")
    monkeypatch.setattr(settings, "smtp_from", "radar@example.com")
    monkeypatch.setattr("app.auth.send_reset_email", lambda email, token: sent.update(email=email, token=token))

    response = client.post("/api/auth/forgot-password", json={"email": "test@example.com"})
    assert response.status_code == 200
    assert "test@example.com" not in response.text
    assert client.post("/api/auth/reset-password", json={
        "token": sent["token"], "password": "un-nouveau-mot-de-passe",
    }).status_code == 200
    assert client.get("/api/auth/me").status_code == 401
    assert client.post("/api/auth/login", json={
        "email": "test@example.com", "password": "un-nouveau-mot-de-passe",
    }).status_code == 200
    assert client.post("/api/auth/reset-password", json={
        "token": sent["token"], "password": "encore-un-mot-de-passe",
    }).status_code == 400


def test_forgot_password_requires_smtp_configuration(client, monkeypatch):
    monkeypatch.setattr(settings, "smtp_host", "")
    response = client.post("/api/auth/forgot-password", json={"email": "test@example.com"})
    assert response.status_code == 503


def test_security_headers_are_present(client):
    resp = client.get("/api/secrets")
    assert resp.headers["x-content-type-options"] == "nosniff"
    assert resp.headers["x-frame-options"] == "DENY"


def test_api_token_is_required_when_configured(client, monkeypatch):
    monkeypatch.setattr(settings, "api_token", "jeton-de-test-0123456789")
    assert client.get("/api/secrets").status_code == 401
    assert client.get("/api/secrets", headers={"X-Radar-Token": "mauvais"}).status_code == 401
    assert client.get("/api/secrets", headers={"X-Radar-Token": "jeton-de-test-0123456789"}).status_code == 200


def test_secrets_are_write_only(client):
    key = "sk-proj-0123456789abcdefghijklmnop"
    assert client.put("/api/secrets/openai", json={"value": key}).status_code == 200
    listing = client.get("/api/secrets").text
    assert key not in listing and "mnop" in listing  # seulement les 4 derniers caractères
    assert secrets_store.get("openai") == key
    assert client.put("/api/secrets/inconnu", json={"value": key}).status_code == 404
    assert client.put("/api/secrets/openai", json={"value": "deux mots"}).status_code == 422


def test_only_known_profile_files_are_editable(client):
    assert client.put("/api/files/cv", json={"content": "# CV\nPython"}).status_code == 200
    assert client.get("/api/files/cv").json()["content"].startswith("# CV")
    for name in ("..%2F..%2Fetc%2Fpasswd", "secrets", "AGENT.md"):
        assert client.get(f"/api/files/{name}").status_code == 404


def test_csv_export_neutralizes_formulas(client):
    repo.save_offers("stage-ia", [{"url": "https://jobs.example/1", "title": "=HYPERLINK(\"http://evil\",\"clic\")",
                                   "company": "+cmd|' /C calc'!A0", "score": 80}])
    body = client.get("/api/offers/export.csv").text
    assert "'=HYPERLINK" in body and "'+cmd" in body
    assert ";=HYPERLINK" not in body


def test_saving_an_offer_requires_an_http_url(client):
    good = {"url": "https://jobs.example/2", "title": "Ingénieur IA", "score": 70}
    assert client.post("/api/offers", json=good).status_code == 201
    for url in ("javascript:alert(1)", "data:text/html,x"):
        assert client.post("/api/offers", json={**good, "url": url}).status_code == 422
    assert client.post("/api/offers", json={**good, "score": 1000}).status_code == 422


def test_watch_validation_reports_errors(client):
    resp = client.post("/api/watches/validate", json={"content": "---\nnom: X\n---\n"})
    assert resp.status_code == 200
    assert resp.json()["valid"] is False


def test_unknown_offer_status_is_rejected(client):
    repo.save_offers("stage-ia", [{"url": "https://jobs.example/3", "title": "Dev", "score": 70}])
    offer_id = repo.list_offers()[0]["id"]
    assert client.patch(f"/api/offers/{offer_id}", json={"status": "postule"}).status_code == 200
    assert client.patch(f"/api/offers/{offer_id}", json={"status": "<script>"}).status_code == 422
