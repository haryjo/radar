"""Routage LLM et robustesse : JSON imparfait, classification des erreurs, choix des modèles."""
import pytest

from app import llm, secrets_store
from app.providers import LLMSettings


@pytest.mark.parametrize("text", [
    '{"score": 80}',
    '```json\n{"score": 80}\n```',
    '<think>je réfléchis {"faux": 1}</think>{"score": 80}',
    'Voici la réponse : {"score": 80} Bonne journée',
])
def test_parse_json_tolerates_model_formatting(text):
    assert llm.parse_json(text) == {"score": 80}


def test_parse_json_raises_when_there_is_no_object():
    with pytest.raises(ValueError):
        llm.parse_json("aucun JSON ici")


class FakeHTTPError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status_code = status


@pytest.mark.parametrize("status,message,kind", [
    (429, "Rate limit reached, retry in 12s", "rate_limit"),
    (401, "Invalid API key", "auth"),
    (404, "The model `llama-3.3-70b` has been decommissioned", "not_found"),
    (400, "tool call validation failed", "bad_request"),
    (503, "upstream overloaded", "server"),
])
def test_errors_are_classified(status, message, kind):
    assert llm.classify(FakeHTTPError(status, message)).kind == kind


def test_error_messages_never_leak_api_keys():
    secrets_store.set_secret("groq", "gsk_SECRETSECRETSECRET1234")
    error = llm.classify(FakeHTTPError(401, "Invalid API Key: gsk_SECRETSECRETSECRET1234"))
    assert "SECRETSECRET" not in str(error)


def configure(*providers):
    for pid in providers:
        secrets_store.set_secret(pid, f"key-{pid}-0123456789")


def test_no_provider_gives_a_clear_configuration_error():
    with pytest.raises(llm.LLMConfigError):
        llm.plan_targets("extract", 100, LLMSettings(chain=["groq"]))


def test_intelligent_routing_uses_fast_models_then_strong_fallback():
    configure("groq", "gemini")
    cfg = LLMSettings(routing="intelligent", chain=["groq", "gemini"])
    targets = llm.plan_targets("extract", 500, cfg)
    assert [t.tier for t in targets] == ["fast", "fast", "strong"]
    assert targets[0].provider == "groq"


def test_long_inputs_escalate_to_strong_models():
    configure("groq")
    cfg = LLMSettings(routing="intelligent", chain=["groq"], escalate_chars=2000)
    assert {t.tier for t in llm.plan_targets("extract", 50_000, cfg)} == {"strong"}


def test_fixed_routing_uses_a_single_target():
    configure("groq", "gemini")
    targets = llm.plan_targets("score", 100, LLMSettings(routing="fixe", chain=["gemini", "groq"]))
    assert [t.provider for t in targets] == ["gemini"]


def test_same_model_is_never_tried_twice():
    configure("groq")
    cfg = LLMSettings(routing="intelligent", chain=["groq"],
                      models={"groq": {"fast": "openai/gpt-oss-120b", "strong": "openai/gpt-oss-120b"}})
    targets = llm.plan_targets("extract", 100, cfg)
    assert len(targets) == len({t.key for t in targets}) == 1


def test_unknown_provider_in_settings_is_refused():
    with pytest.raises(ValueError):
        LLMSettings(chain=["groq", "fournisseur-inconnu"])


def test_performance_score_prefers_reliable_fast_models():
    assert llm._perf_score(ok=19, calls=20, latency_s=1.0) > llm._perf_score(ok=10, calls=20, latency_s=1.0)
    assert llm._perf_score(ok=19, calls=20, latency_s=1.0) > llm._perf_score(ok=19, calls=20, latency_s=12.0)
