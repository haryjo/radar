"""Protection SSRF : l'agent ne doit jamais lire une adresse interne, même via une redirection."""
import httpx
import pytest

from app.config import settings
from app.tools import url_guard, web
from app.tools.url_guard import UnsafeURLError, check_url_syntax, ensure_public_url


@pytest.mark.parametrize("url", [
    "file:///etc/passwd",
    "ftp://example.com/x",
    "javascript:alert(1)",
    "gopher://example.com",
    "http://user:pass@example.com/",
    "http://localhost:8000/api/secrets",
    "http://127.0.0.1:8001/mcp",
    "http://0.0.0.0/",
    "http://10.0.0.5/admin",
    "http://192.168.1.1/",
    "http://172.17.0.2:8000/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://api:8000/api/secrets",
    "http://ollama:11434/api/tags",
    "http://router.local/",
    "http://metadata.google.internal/",
])
def test_internal_or_dangerous_urls_are_refused(url):
    with pytest.raises(UnsafeURLError):
        check_url_syntax(url)


@pytest.mark.parametrize("url", ["https://jobs.example.mg/offre/1", "http://93.184.216.34/", "https://example.com:8443/x"])
def test_public_urls_pass_syntax_check(url):
    check_url_syntax(url)


async def test_domain_resolving_to_private_ip_is_refused(monkeypatch):
    async def fake_resolve(host):
        return {"93.184.216.34", "10.0.0.7"}  # une seule adresse privée suffit à refuser (DNS rebinding)
    monkeypatch.setattr(url_guard, "_resolve", fake_resolve)
    with pytest.raises(UnsafeURLError):
        await ensure_public_url("https://evil.example.com/")


async def test_domain_resolving_to_public_ip_is_accepted(monkeypatch):
    async def fake_resolve(host):
        return {"93.184.216.34"}
    monkeypatch.setattr(url_guard, "_resolve", fake_resolve)
    await ensure_public_url("https://jobs.example.com/offre")


async def test_redirect_to_internal_address_is_blocked():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(302, headers={"location": "http://127.0.0.1:8000/api/secrets"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(UnsafeURLError):
            await web._safe_get(client, "http://93.184.216.34/offre")


async def test_body_is_truncated_to_the_size_limit():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, headers={"content-type": "text/html"}, content=b"a" * 50_000)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        resp = await web._safe_get(client, "http://93.184.216.34/page", max_bytes=1000)
    assert len(resp.content) == 1000


async def test_read_page_refuses_internal_urls_without_any_request():
    result = await web.read_page("http://127.0.0.1:8000/api/secrets")
    assert "error" in result and "refusée" in result["error"]


def test_private_urls_can_be_allowed_explicitly(monkeypatch):
    monkeypatch.setattr(settings, "allow_private_urls", True)
    assert check_url_syntax("http://localhost:8000/") == "localhost"
