"""Fichiers de veille Markdown : validation de l'en-tête, planning, identifiants, YAML sûr."""
import pytest

from app.watches import check_slug, load_watch, parse_watch, save_watch

VALID = """---
nom: Stage IA Madagascar
planning: "0 8 * * 1-5"
score_minimum: 65
mots_cles: [stage python, stage IA]
connecteurs: [web, jobicy, jobicy]
---

# Objectif
Trouver des stages en IA à Antananarivo.
"""


def test_valid_watch_is_parsed():
    watch = parse_watch("stage-ia", VALID)
    assert watch.valid, watch.error
    assert watch.config.score_minimum == 65
    assert watch.config.connecteurs == ["web", "jobicy"]  # doublons retirés
    assert watch.body.startswith("# Objectif")


def test_unknown_field_is_rejected():
    watch = parse_watch("x-test", VALID.replace("score_minimum: 65", "score_minimum: 65\nshell: rm -rf /"))
    assert not watch.valid
    assert "shell : champ inconnu" in watch.error


def test_planning_more_frequent_than_six_hours_is_refused():
    watch = parse_watch("x-test", VALID.replace('"0 8 * * 1-5"', '"*/30 * * * *"'))
    assert not watch.valid
    assert "fréquence trop élevée" in watch.error


def test_invalid_cron_is_refused():
    watch = parse_watch("x-test", VALID.replace('"0 8 * * 1-5"', '"tous les jours"'))
    assert not watch.valid
    assert "cron invalide" in watch.error


def test_empty_body_is_refused():
    watch = parse_watch("x-test", VALID.split("# Objectif")[0])
    assert not watch.valid


def test_yaml_cannot_instantiate_python_objects():
    """L'en-tête est lu en YAML « sûr » : aucune balise !!python ne peut exécuter de code."""
    payload = VALID.replace("score_minimum: 65", "score_minimum: !!python/object/apply:os.system ['echo pwned']")
    watch = parse_watch("x-test", payload)
    assert not watch.valid
    assert "illisible" in watch.error


def test_apify_actor_must_be_an_actor_name():
    ok = parse_watch("x-test", VALID.replace("score_minimum: 65", "score_minimum: 65\napify_actor: misceres/indeed-scraper"))
    assert ok.valid, ok.error
    bad = parse_watch("x-test", VALID.replace("score_minimum: 65", "score_minimum: 65\napify_actor: ../../v2/users/me"))
    assert not bad.valid


@pytest.mark.parametrize("slug", ["../secrets", "a/b", "A-Majuscule", "-tiret", "x", "nom avec espace", "..", "a" * 80])
def test_dangerous_slugs_are_refused(slug):
    with pytest.raises(ValueError):
        check_slug(slug)


def test_save_and_reload_watch_roundtrip():
    save_watch("stage-ia", VALID)
    watch = load_watch("stage-ia")
    assert watch is not None and watch.valid
