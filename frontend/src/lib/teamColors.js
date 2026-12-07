// Team colour artwork for match cards. Licensed thumbnail photography is not
// bundled with the demo, so cards are painted from each franchise's colours.
// These are brand colours only; no match data or results are derived here.

const TEAM_COLORS = {
  'chennai super kings': { primary: '#f2c00d', secondary: '#1d4f9c' },
  'gujarat titans': { primary: '#1d2a44', secondary: '#8fb8d8' },
  'mumbai indians': { primary: '#0d5bb5', secondary: '#c9a227' },
  'royal challengers bengaluru': { primary: '#c8102e', secondary: '#2f2f34' },
  'royal challengers bangalore': { primary: '#c8102e', secondary: '#2f2f34' },
  'kolkata knight riders': { primary: '#3b2370', secondary: '#e2b33c' },
  'sunrisers hyderabad': { primary: '#e8621d', secondary: '#20201f' },
  'delhi capitals': { primary: '#17479e', secondary: '#d5363c' },
  'delhi daredevils': { primary: '#17479e', secondary: '#d5363c' },
  'rajasthan royals': { primary: '#d81b7a', secondary: '#1c3f94' },
  'punjab kings': { primary: '#c8102e', secondary: '#9aa0a6' },
  'kings xi punjab': { primary: '#c8102e', secondary: '#9aa0a6' },
  'lucknow super giants': { primary: '#0a5ca8', secondary: '#9fd356' },
  'gujarat lions': { primary: '#d24a1c', secondary: '#1b4f9c' },
  'rising pune supergiant': { primary: '#5d2a86', secondary: '#d9a53c' },
  'deccan chargers': { primary: '#1c4f9c', secondary: '#c8a24a' },
  'kochi tuskers kerala': { primary: '#e8761f', secondary: '#6f2d86' },
  'pune warriors': { primary: '#2a5c9c', secondary: '#c9ced6' },
};

function hashHue(value) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

export function teamColors(name = '') {
  const key = name.trim().toLowerCase();
  if (TEAM_COLORS[key]) return TEAM_COLORS[key];
  const hue = hashHue(key || 'matchlens');
  return {
    primary: `hsl(${hue} 58% 40%)`,
    secondary: `hsl(${(hue + 46) % 360} 52% 26%)`,
  };
}

export function teamAccent(name = '') {
  return teamColors(name).primary;
}

export function teamStyle(team1 = '', team2 = '') {
  const a = teamColors(team1);
  const b = teamColors(team2);
  return {
    '--team-a': a.primary,
    '--team-b': b.primary,
    '--team-a-soft': a.secondary,
    '--team-b-soft': b.secondary,
  };
}
