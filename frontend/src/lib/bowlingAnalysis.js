export function phaseBowling(events, innings, phase = 'all') {
  const rows = new Map();
  for (const e of events.filter(e => e.innings === innings && (phase === 'all' || (e.over < 6 ? 'powerplay' : e.over < 15 ? 'middle' : 'death') === phase))) {
    const row = rows.get(e.bowler) || { name: e.bowler, balls: 0, runs: 0, wickets: 0, dots: 0, known: true };
    row.balls += Number(e.legal); row.dots += Number(e.legal && e.runs === 0);
    row.known &&= Number.isFinite(e.bowler_runs) && Number.isFinite(e.bowler_wickets);
    row.runs += e.bowler_runs || 0; row.wickets += e.bowler_wickets || 0;
    rows.set(e.bowler, row);
  }
  return [...rows.values()];
}

