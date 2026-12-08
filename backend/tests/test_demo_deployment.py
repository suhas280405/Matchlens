"""Single-match deployment keeps analytics but restricts playable replays."""
from backend.app import library


def test_demo_library_only_offers_featured_match(monkeypatch):
    monkeypatch.setattr(library, "DEMO_MATCH_ONLY", True)
    library.build_library.cache_clear()
    try:
        result = library.build_library()
        assert [m['match_id'] for m in result['catalog']] == ['1529297']
        assert result['featured']['match_id'] == '1529297'
        assert result['total_available'] == 1
        assert library.is_replay_available('1529297')
        assert not library.is_replay_available('1370353')
    finally:
        library.build_library.cache_clear()
