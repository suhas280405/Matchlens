// Keep the featured dashboard and its older tools on the same reviewed pool.
// This only adapts display fields; filtering and ranking stay in the cache builder.
export function cachedMatchTwin(data) {
  const s = data.snapshot;
  const twins = s.match_twins;
  if (!twins) return {
    total_historical_matches: 0, win_percentage: null, has_enough_samples: false,
    similar_matches: [], note: 'Comparable chases require an active chase with runs and balls remaining.',
  };
  const f = twins.filters;
  return {
    total_historical_matches: twins.sample_matches,
    win_percentage: twins.historical_chase_success_pct,
    has_enough_samples: twins.historical_chase_success_pct != null,
    min_sample_matches: f.minimum_matches_for_rate,
    note: `Historical outcomes, not live win probability. Rate withheld below ${f.minimum_matches_for_rate} matches.`,
    filters: {
      balls_remaining: [Math.max(0, s.balls_remaining - f.balls_tolerance), Math.min(120, s.balls_remaining + f.balls_tolerance)],
      wickets_lost: [Math.max(0, s.wickets - f.wickets_tolerance), Math.min(10, s.wickets + f.wickets_tolerance)],
      runs_needed: [Math.max(0, s.runs_needed - f.runs_tolerance), s.runs_needed + f.runs_tolerance],
      before_date: data.provenance.historical_cutoff_exclusive,
    },
    similar_matches: twins.examples.map(t => ({ ...t,
      season: t.date.slice(0, 4), match_date: t.date, current_wickets: t.wickets,
    })),
  };
}
