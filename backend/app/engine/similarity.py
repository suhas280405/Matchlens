import duckdb
from typing import Optional, List, Any, Dict
from .models import MatchTwinResult, MatchTwinItem
from ..config import DB_PATH

# ---------------------------------------------------------------- methodology
# Candidate envelope (all conditions are ANDed):
#   |balls_remaining - query| <= 12          (two overs either side)
#   |current_wickets - query| <= 2           (one batting pair either side)
#   |runs_needed    - query| <= 25%, min 6   (chase-equation constraint)
#   match_id <> current match                (no self-precedent / spoiler)
#   match_date < current match date          (no future precedent)
#
# Ranking score (lower is closer):
#   penalty = 0.35*|Δballs_remaining|
#           + 0.35*|Δwickets| * 6           (1 wicket ~ 6 balls)
#           + 0.30*|Δrrr|     * 4           (1 run/over ~ 4 balls)
#
# Counting: `chase_checkpoints` stores several over-end snapshots per match, so
# each match contributes exactly ONE row - its closest checkpoint to the query.
# The win rate is therefore a rate over matches, not over snapshots.
BALL_TOLERANCE = 12
WICKET_TOLERANCE = 2
RUNS_NEEDED_TOLERANCE_RATIO = 0.25
RUNS_NEEDED_TOLERANCE_MIN = 6
MIN_SAMPLE_MATCHES = 10

PENALTY_SQL = """(
                0.35 * ABS(balls_remaining - ?) +
                0.35 * ABS(current_wickets - ?) * 6 +
                0.30 * ABS(rrr - ?) * 4
            )"""


class MatchTwinEngine:
    def __init__(self, db_path: str = str(DB_PATH)):
        self.db_path = db_path

    def find_similar_situations(
        self,
        balls_remaining: int,
        wickets_lost: int,
        runs_needed: int,
        rrr: float,
        venue: Optional[str] = None,
        limit: int = 3,
        exclude_match_id: Optional[str] = None,
        before_date: Optional[str] = None,
    ) -> MatchTwinResult:
        """Return historical chases that were in a comparable situation.

        `venue` is accepted for API compatibility but is not part of the
        similarity score or the filter envelope; the checkpoint table has no
        venue-par baseline to compare against.
        """
        ball_min = max(0, balls_remaining - BALL_TOLERANCE)
        ball_max = min(120, balls_remaining + BALL_TOLERANCE)
        wkt_min = max(0, wickets_lost - WICKET_TOLERANCE)
        wkt_max = min(10, wickets_lost + WICKET_TOLERANCE)
        rn_tolerance = max(
            RUNS_NEEDED_TOLERANCE_MIN,
            int(round(abs(runs_needed) * RUNS_NEEDED_TOLERANCE_RATIO)),
        )
        rn_min = max(0, runs_needed - rn_tolerance)
        rn_max = runs_needed + rn_tolerance

        where = [
            "balls_remaining BETWEEN ? AND ?",
            "current_wickets BETWEEN ? AND ?",
            "runs_needed BETWEEN ? AND ?",
        ]
        where_params: List[Any] = [ball_min, ball_max, wkt_min, wkt_max, rn_min, rn_max]
        if exclude_match_id:
            where.append("match_id <> ?")
            where_params.append(str(exclude_match_id))
        if before_date:
            where.append("CAST(match_date AS DATE) < CAST(? AS DATE)")
            where_params.append(str(before_date))
        where_sql = " AND ".join(where)

        filters: Dict[str, Any] = {
            "balls_remaining": [ball_min, ball_max],
            "wickets_lost": [wkt_min, wkt_max],
            "runs_needed": [rn_min, rn_max],
            "excluded_match_id": str(exclude_match_id) if exclude_match_id else None,
            "before_date": str(before_date) if before_date else None,
            "min_sample_matches": MIN_SAMPLE_MATCHES,
            "penalty_formula": "0.35*|dballs| + 0.35*|dwickets|*6 + 0.30*|drrr|*4",
        }

        con = duckdb.connect(self.db_path, read_only=True)
        try:
            # Win rate across distinct matches, one closest checkpoint per match.
            stats_query = f"""
            WITH candidates AS (
                SELECT match_id, chase_won, {PENALTY_SQL} AS penalty
                FROM chase_checkpoints
                WHERE {where_sql}
            ),
            per_match AS (
                SELECT match_id,
                       CAST(arg_min(CAST(chase_won AS INTEGER), penalty) AS INTEGER) AS chase_won
                FROM candidates
                GROUP BY match_id
            )
            SELECT COUNT(*) AS total_matches,
                   COALESCE(SUM(chase_won), 0) AS wins
            FROM per_match;
            """
            penalty_params: List[Any] = [balls_remaining, wickets_lost, rrr]
            stat_row = con.execute(stats_query, penalty_params + where_params).fetchone()
            total_hist = int(stat_row[0]) if stat_row and stat_row[0] else 0
            total_wins = int(stat_row[1]) if stat_row and stat_row[1] else 0

            # One row per match: its closest checkpoint to the queried situation.
            query = f"""
            SELECT match_id, season, match_date, venue, batting_team, bowling_team,
                   winner, chase_won, target_runs, balls_remaining, current_wickets,
                   runs_needed, rrr, penalty_score
            FROM (
                SELECT c.*,
                       ROW_NUMBER() OVER (PARTITION BY match_id ORDER BY penalty_score ASC) AS rn
                FROM (
                    SELECT match_id, season, CAST(match_date AS VARCHAR) AS match_date,
                           venue, batting_team, bowling_team, winner, chase_won,
                           target_runs, balls_remaining, current_wickets, runs_needed, rrr,
                           {PENALTY_SQL} AS penalty_score
                    FROM chase_checkpoints
                    WHERE {where_sql}
                ) c
            )
            WHERE rn = 1
            ORDER BY penalty_score ASC
            LIMIT ?;
            """
            rows = con.execute(query, penalty_params + where_params + [int(limit)]).fetchall()
        finally:
            con.close()

        has_enough = total_hist >= MIN_SAMPLE_MATCHES
        win_pct = (
            round((total_wins * 100.0) / total_hist, 1)
            if has_enough and total_hist > 0
            else None
        )

        items: List[MatchTwinItem] = []
        for r in rows:
            items.append(MatchTwinItem(
                match_id=str(r[0]),
                season=str(r[1]),
                match_date=str(r[2]),
                venue=str(r[3]),
                batting_team=str(r[4]),
                bowling_team=str(r[5]),
                winner=str(r[6]),
                chase_won=bool(r[7]),
                target_runs=int(r[8]),
                balls_remaining=int(r[9]),
                current_wickets=int(r[10]),
                runs_needed=int(r[11]),
                rrr=float(r[12]),
                penalty_score=round(float(r[13]), 2),
                match_summary=(
                    f"{r[4]} successfully completed the chase against {r[5]} ({r[6]} won)."
                    if r[7]
                    else f"{r[5]} successfully defended the target against {r[4]} ({r[6]} won)."
                ),
            ))

        note = ""
        if not has_enough:
            note = (
                f"Only {total_hist} comparable chase{'s' if total_hist != 1 else ''} found; "
                f"at least {MIN_SAMPLE_MATCHES} are needed before quoting a win rate."
            )

        return MatchTwinResult(
            total_historical_matches=total_hist,
            win_percentage=win_pct,
            has_enough_samples=has_enough,
            min_sample_matches=MIN_SAMPLE_MATCHES,
            filters=filters,
            note=note,
            similar_matches=items,
        )
