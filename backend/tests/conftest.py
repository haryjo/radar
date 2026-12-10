"""Environnement de test isolé : dossiers temporaires, aucune clé réelle, aucun appel réseau vers un LLM."""
import os
import shutil
import sys
import tempfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
_TMP = Path(tempfile.mkdtemp(prefix="radar-tests-"))

# Avant tout import de l'application : la configuration est lue à l'import.
os.environ.update({
    "CONFIG_DIR": str(_TMP / "config"),
    "DATA_DIR": str(_TMP / "data"),
    "MODELS_DIR": str(_TMP / "models"),
    "RADAR_SECRET_KEY": "",
    "API_TOKEN": "",
    "ALLOW_PRIVATE_URLS": "false",
})
for key in ("GROQ_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "MISTRAL_API_KEY",
            "OPENROUTER_API_KEY", "APIFY_TOKEN", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "RADAR_API_TOKEN"):
    os.environ.pop(key, None)
sys.path.insert(0, str(ROOT))

from app import db  # noqa: E402
from app.config import settings  # noqa: E402

settings.ensure_dirs()
db.init_db()

import time

from app.tools import embeddings

embeddings._failed_at = time.monotonic() + 86400


@pytest.fixture(autouse=True)
def clean_state():
    """Chaque test part d'une base et d'un dossier de configuration vides."""
    with db.get_conn() as conn:
        for table in ("auth_sessions", "password_reset_tokens", "auth_users", "offers", "seen_urls", "runs",
                      "page_cache", "search_cache", "llm_calls", "llm_cache"):
        for table in ("offers", "seen_urls", "runs", "page_cache", "search_cache", "llm_calls", "llm_cache",
                      "chats", "chat_messages"):
            conn.execute(f"DELETE FROM {table}")
    for folder in (settings.watches_dir, settings.profile_dir, settings.instructions_dir):
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True, exist_ok=True)
    for name in ("secrets.enc", "secret.key", "llm_settings.json"):
        (settings.data_dir / name).unlink(missing_ok=True)
    from app import secrets_store
    secrets_store._cache = None
    yield


def pytest_sessionfinish(session, exitstatus):
    shutil.rmtree(_TMP, ignore_errors=True)
