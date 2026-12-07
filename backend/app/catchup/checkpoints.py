"""Durable store for manually saved viewing checkpoints.

Deliberately small: SQLite from the standard library, no new dependency and no
server to run. The DuckDB analytics database stays read-only; checkpoints are
user state and live in their own file.
"""

import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from ..config import CHECKPOINT_DB_PATH
from .models import ViewingCheckpoint

SCHEMA = """
CREATE TABLE IF NOT EXISTS viewing_checkpoints (
    checkpoint_id TEXT PRIMARY KEY,
    viewer_key TEXT NOT NULL,
    match_id TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    delivery_index INTEGER NOT NULL,
    innings INTEGER NOT NULL DEFAULT 1,
    over_num INTEGER NOT NULL DEFAULT 0,
    ball_num INTEGER NOT NULL DEFAULT 1,
    runs INTEGER NOT NULL DEFAULT 0,
    wickets INTEGER NOT NULL DEFAULT 0,
    overs_completed REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_checkpoints_viewer_match
    ON viewing_checkpoints (viewer_key, match_id, created_at DESC);
"""

COLUMNS = (
    "checkpoint_id, viewer_key, match_id, label, delivery_index, innings, "
    "over_num, ball_num, runs, wickets, overs_completed, created_at"
)


def _position_label(runs: int, wickets: int, overs_completed: float) -> str:
    return f"{runs}/{wickets} ({overs_completed} ov)"


class CheckpointStore:
    def __init__(self, db_path: Optional[str] = None):
        self.db_path = str(
            db_path or os.getenv("CHECKPOINT_DB_PATH") or CHECKPOINT_DB_PATH
        )
        Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.db_path)
        connection.row_factory = sqlite3.Row
        return connection

    def _init_schema(self) -> None:
        connection = self._connect()
        try:
            connection.executescript(SCHEMA)
            connection.commit()
        finally:
            connection.close()

    def _row_to_model(self, row: sqlite3.Row) -> ViewingCheckpoint:
        return ViewingCheckpoint(
            checkpoint_id=row["checkpoint_id"],
            viewer_key=row["viewer_key"],
            match_id=row["match_id"],
            label=row["label"],
            delivery_index=int(row["delivery_index"]),
            innings=int(row["innings"]),
            over_num=int(row["over_num"]),
            ball_num=int(row["ball_num"]),
            runs=int(row["runs"]),
            wickets=int(row["wickets"]),
            overs_completed=float(row["overs_completed"]),
            created_at=row["created_at"],
            position=_position_label(
                int(row["runs"]), int(row["wickets"]), float(row["overs_completed"])
            ),
        )

    def save(
        self,
        match_id: str,
        delivery_index: int,
        innings: int,
        over_num: int,
        ball_num: int,
        runs: int,
        wickets: int,
        overs_completed: float,
        label: str = "",
        viewer_key: str = "demo",
    ) -> ViewingCheckpoint:
        checkpoint = ViewingCheckpoint(
            checkpoint_id=str(uuid.uuid4()),
            viewer_key=viewer_key,
            match_id=str(match_id),
            label=label,
            delivery_index=int(delivery_index),
            innings=int(innings),
            over_num=int(over_num),
            ball_num=int(ball_num),
            runs=int(runs),
            wickets=int(wickets),
            overs_completed=float(overs_completed),
            created_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
            position=_position_label(int(runs), int(wickets), float(overs_completed)),
        )

        connection = self._connect()
        try:
            connection.execute(
                f"INSERT INTO viewing_checkpoints ({COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    checkpoint.checkpoint_id,
                    checkpoint.viewer_key,
                    checkpoint.match_id,
                    checkpoint.label,
                    checkpoint.delivery_index,
                    checkpoint.innings,
                    checkpoint.over_num,
                    checkpoint.ball_num,
                    checkpoint.runs,
                    checkpoint.wickets,
                    checkpoint.overs_completed,
                    checkpoint.created_at,
                ),
            )
            connection.commit()
        finally:
            connection.close()
        return checkpoint

    def list(
        self, match_id: Optional[str] = None, viewer_key: str = "demo", limit: int = 20
    ) -> List[ViewingCheckpoint]:
        query = f"SELECT {COLUMNS} FROM viewing_checkpoints WHERE viewer_key = ?"
        params: List[object] = [viewer_key]
        if match_id:
            query += " AND match_id = ?"
            params.append(str(match_id))
        query += " ORDER BY created_at DESC, rowid DESC LIMIT ?"
        params.append(int(limit))

        connection = self._connect()
        try:
            rows = connection.execute(query, params).fetchall()
        finally:
            connection.close()
        return [self._row_to_model(row) for row in rows]

    def latest(
        self, match_id: str, viewer_key: str = "demo"
    ) -> Optional[ViewingCheckpoint]:
        connection = self._connect()
        try:
            row = connection.execute(
                f"SELECT {COLUMNS} FROM viewing_checkpoints "
                "WHERE viewer_key = ? AND match_id = ? "
                "ORDER BY created_at DESC, rowid DESC LIMIT 1",
                [viewer_key, str(match_id)],
            ).fetchone()
        finally:
            connection.close()
        return self._row_to_model(row) if row else None

    def get(
        self, checkpoint_id: str, viewer_key: str = "demo"
    ) -> Optional[ViewingCheckpoint]:
        connection = self._connect()
        try:
            row = connection.execute(
                f"SELECT {COLUMNS} FROM viewing_checkpoints "
                "WHERE checkpoint_id = ? AND viewer_key = ?",
                [str(checkpoint_id), viewer_key],
            ).fetchone()
        finally:
            connection.close()
        return self._row_to_model(row) if row else None

    def delete(self, checkpoint_id: str, viewer_key: str = "demo") -> bool:
        connection = self._connect()
        try:
            cursor = connection.execute(
                "DELETE FROM viewing_checkpoints WHERE checkpoint_id = ? AND viewer_key = ?",
                [str(checkpoint_id), viewer_key],
            )
            connection.commit()
            return cursor.rowcount > 0
        finally:
            connection.close()
