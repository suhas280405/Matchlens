// Deterministic options from the visible Analyst snapshot, never future events.
export function bowlingOptions(snapshot, events) {
  const active = snapshot.balls_remaining > 0 && snapshot.wickets < 10
    && !(snapshot.innings === 2 && snapshot.runs_needed <= 0);
  if (!active) return { active: false, candidates: [], rotations: [], partialOver: false };
  const partialOver = snapshot.legal_balls % 6 !== 0;
  const candidates = snapshot.bowling_resources.filter(p => p.used_in_innings && p.quota_balls_remaining > 0);
  // At an over boundary the last bowler cannot bowl consecutive overs.
  const lastBowler = events.filter(e => e.innings === snapshot.innings).at(-1)?.bowler;
  const first = candidates.filter(p => p.quota_balls_remaining >= 6 && p.name !== lastBowler);
  const pairs = !partialOver && snapshot.balls_remaining >= 12
    ? first.map(a => candidates.filter(b => b.name !== a.name && b.quota_balls_remaining >= 6)
      .map(b => [a, b])) : [];
  // Show a variety of opening bowlers before additional alternatives.
  const rotations = [...pairs.flatMap(group => group.slice(0, 1)), ...pairs.flatMap(group => group.slice(1))].slice(0, 4);
  return { active, partialOver, candidates, rotations, lastBowler };
}

export function whatIf(snapshot, runs, wickets = 0) {
  const ballsUsed = Math.min(6, snapshot.balls_remaining);
  const ballsLeft = snapshot.balls_remaining - ballsUsed;
  const wicketsAfter = Math.min(10, snapshot.wickets + wickets);
  const total = snapshot.runs + runs;
  if (snapshot.innings !== 2) return { ballsUsed, ballsLeft, total, wicketsAfter, outcome: wicketsAfter === 10 || !ballsLeft ? 'innings_end' : 'continues' };
  const needed = Math.max(0, snapshot.runs_needed - runs);
  const outcome = !needed ? 'target_reached'
    : wicketsAfter === 10 || !ballsLeft ? needed === 1 ? 'scores_level' : 'short' : 'continues';
  return { ballsUsed, ballsLeft, total, wicketsAfter, needed,
    rate: needed && ballsLeft && wicketsAfter < 10 ? needed * 6 / ballsLeft : null, outcome };
}
