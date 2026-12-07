// Windows contain all events after the preceding legal ball, including extras.
// Only events supplied by the replay-bounded cache are used.
export function tacticalWindow(events, innings, size = 12) {
  const visible = events.filter(event => event.innings === innings);
  const legalIndices = visible.flatMap((event, index) => event.legal ? [index] : []);
  const count = legalIndices.length;
  const start = size === 'innings' || count <= size ? 0 : legalIndices[count - size - 1] + 1;
  const recent = visible.slice(start);
  const previousStart = size !== 'innings' && count > size * 2 ? legalIndices[count - size * 2 - 1] + 1 : 0;
  const previous = size !== 'innings' && count >= size * 2 ? visible.slice(previousStart, start) : null;
  return { recent, previous, totalLegalBalls: count };
}

export function summarizeTactics(events) {
  const runs = events.reduce((sum, e) => sum + e.runs, 0);
  const balls = events.filter(e => e.legal).length;
  const dots = events.filter(e => e.legal && e.runs === 0).length;
  const boundaryKnown = events.every(e => Number.isFinite(e.boundary_runs));
  const boundaryRuns = boundaryKnown ? events.reduce((sum, e) => sum + e.boundary_runs, 0) : null;
  const batterRuns = events.reduce((sum, e) => sum + e.batter_runs, 0);
  return {
    runs, balls, dots, wickets: events.filter(e => e.wicket).length,
    rate: balls ? runs * 6 / balls : null,
    dotPct: balls ? dots * 100 / balls : null,
    boundaryRuns, boundaryPct: boundaryKnown && runs ? boundaryRuns * 100 / runs : null,
    fours: boundaryKnown ? events.filter(e => e.boundary_runs === 4).length : null,
    sixes: boundaryKnown ? events.filter(e => e.boundary_runs === 6).length : null,
    otherBatRuns: boundaryKnown ? batterRuns - boundaryRuns : null,
    extras: runs - batterRuns,
  };
}
