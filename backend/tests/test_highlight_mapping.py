"""Check transcript mapping identity and media transport without inspecting video."""
import json
from pathlib import Path

from fastapi.testclient import TestClient

import backend.app.main as main
from backend.app.engine.replay_feed import ReplayMatchFeed


def test_transcript_map_matches_recorded_deliveries():
    root = Path(__file__).resolve().parents[2]
    mapping = json.loads((root / 'frontend/src/data/rcbMiHighlights.json').read_text())
    feed = ReplayMatchFeed(mapping['match_id'])
    indices = []
    for clip in mapping['clips']:
        d = feed.deliveries[clip['delivery_index']]
        assert (d.innings, d.over, d.ball, d.batter, d.bowler) == (
            clip['innings'], clip['over'], clip['ball'], clip['batter'], clip['bowler'])
        assert 0 <= clip['start'] < clip['end'] <= 14 * 60 + 14
        indices.append(clip['delivery_index'])
    assert len(indices) == len(set(indices))


def test_media_range_and_missing_file(tmp_path, monkeypatch):
    # Use synthetic bytes, never open or decode the real highlights video.
    path = tmp_path / 'synthetic.mp4'
    path.write_bytes(b'0123456789')
    monkeypatch.setattr(main, 'HIGHLIGHTS_VIDEO_PATH', path)
    client = TestClient(main.app)
    response = client.get('/api/media/highlights/1529297.mp4', headers={'Range': 'bytes=2-5'})
    assert response.status_code == 206
    assert response.content == b'2345'
    assert response.headers['content-type'] == 'video/mp4'
    assert response.headers['content-range'] == 'bytes 2-5/10'
    monkeypatch.setattr(main, 'HIGHLIGHTS_VIDEO_PATH', tmp_path / 'missing.mp4')
    assert client.get('/api/media/highlights/1529297.mp4').status_code == 404
