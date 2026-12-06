"""Clés API saisies dans l'app : chiffrées sur disque, jamais renvoyées en clair."""
import os
import stat

import pytest

from app import secrets_store
from app.config import settings

KEY = "gsk_" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4"


def test_secret_is_encrypted_on_disk():
    secrets_store.set_secret("groq", KEY)
    raw = (settings.data_dir / "secrets.enc").read_bytes()
    assert KEY.encode() not in raw
    assert secrets_store.get("groq") == KEY


@pytest.mark.skipif(os.name == "nt", reason="droits POSIX")
def test_key_files_are_private():
    secrets_store.set_secret("groq", KEY)
    for name in ("secrets.enc", "secret.key"):
        mode = stat.S_IMODE((settings.data_dir / name).stat().st_mode)
        assert mode == 0o600, name


def test_describe_never_returns_the_value():
    secrets_store.set_secret("groq", KEY)
    info = next(s for s in secrets_store.describe() if s["name"] == "groq")
    assert info["set"] is True and info["source"] == "app" and info["env"] == "GROQ_API_KEY"
    assert info["hint"] == "…" + KEY[-4:]
    assert KEY not in str(secrets_store.describe())


def test_env_value_is_used_as_fallback_and_comments_are_ignored(monkeypatch):
    monkeypatch.setattr(settings, "mistral_api_key", "env-key-123456789")
    assert secrets_store.get("mistral") == "env-key-123456789"
    info = next(s for s in secrets_store.describe() if s["name"] == "mistral")
    assert info["source"] == "env"
    monkeypatch.setattr(settings, "mistral_api_key", "# gratuit : https://console.mistral.ai")
    assert secrets_store.get("mistral") == ""


def test_app_value_overrides_env_and_can_be_deleted(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", "env-key-123456789")
    secrets_store.set_secret("groq", KEY)
    assert secrets_store.get("groq") == KEY
    secrets_store.delete_secret("groq")
    assert secrets_store.get("groq") == "env-key-123456789"


@pytest.mark.parametrize("value", ["", "   ", "avec espace", "ligne\nnouvelle", "x" * 501])
def test_invalid_values_are_refused(value):
    with pytest.raises(ValueError):
        secrets_store.set_secret("groq", value)


def test_unknown_secret_name_is_refused():
    with pytest.raises(KeyError):
        secrets_store.set_secret("../../etc/passwd", KEY)


def test_wrong_encryption_key_does_not_crash(monkeypatch):
    secrets_store.set_secret("groq", KEY)
    (settings.data_dir / "secret.key").write_bytes(b"0" * 43 + b"=")
    secrets_store._cache = None
    from cryptography.fernet import Fernet
    monkeypatch.setenv("RADAR_SECRET_KEY", Fernet.generate_key().decode())
    assert secrets_store.get("groq") == ""  # illisible : ignoré, pas d'exception


def test_redact_masks_known_and_key_like_values():
    secrets_store.set_secret("openai", "sk-proj-abcdefghijklmnopqrstuvwx")
    message = "401 Incorrect API key sk-proj-abcdefghijklmnopqrstuvwx ; autre gsk_ZZZZZZZZZZZZZZZZZZZZ"
    clean = secrets_store.redact(message)
    assert "abcdefghij" not in clean and "gsk_ZZZZ" not in clean
    assert clean.count("***") == 2
