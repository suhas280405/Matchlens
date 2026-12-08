// Static display metadata from the project's match archive. No replay is loaded.
const previews = [
  ['1370353', '2023', '2023-05-29', 'Narendra Modi Stadium, Ahmedabad', 'Gujarat Titans', 'Chennai Super Kings', 'Final'],
  ['1181768', '2019', '2019-05-12', 'Rajiv Gandhi International Stadium', 'Mumbai Indians', 'Chennai Super Kings', 'Final'],
  ['1426312', '2024', '2024-05-26', 'MA Chidambaram Stadium, Chepauk, Chennai', 'Sunrisers Hyderabad', 'Kolkata Knight Riders', 'Final'],
  ['1426300', '2024', '2024-05-12', 'M Chinnaswamy Stadium, Bengaluru', 'Royal Challengers Bengaluru', 'Delhi Capitals', ''],
].map(([match_id, season, match_date, venue, team1, team2, stage]) => ({
  match_id, season, match_date, venue, team1, team2, stage, static_preview: true, replay_available: false,
}));

export function demoLibrary(library, enabled) {
  if (!enabled || !library?.featured) return library;
  const catalog = [library.featured, ...previews];
  const counts = new Map();
  for (const match of catalog) for (const team of [match.team1, match.team2]) counts.set(team, (counts.get(team) || 0) + 1);
  return { ...library, catalog, total_available: catalog.length,
    collections: [{id:'previews',title:'Explore the match collection', subtitle:'One interactive demo. Four more matches to explore as static previews.',matches:catalog}],
    seasons: [...new Set(catalog.map(match => match.season))].sort().reverse(),
    teams: [...counts].sort(([a],[b]) => a.localeCompare(b)).map(([name,matches]) => ({name,matches})),
  };
}
