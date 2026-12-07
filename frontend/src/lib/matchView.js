// Presentation helpers shared by the broadcast stage and companion.
// All values are derived from the existing replay state; nothing here computes new cricket stats.

const TEAM_ALIASES = {
  'chennai super kings': 'CSK',
  'gujarat titans': 'GT',
  'mumbai indians': 'MI',
  'royal challengers bengaluru': 'RCB',
  'royal challengers bangalore': 'RCB',
  'kolkata knight riders': 'KKR',
  'sunrisers hyderabad': 'SRH',
  'delhi capitals': 'DC',
  'delhi daredevils': 'DD',
  'rajasthan royals': 'RR',
  'punjab kings': 'PBKS',
  'kings xi punjab': 'KXIP',
  'lucknow super giants': 'LSG',
  'gujarat lions': 'GL',
  'rising pune supergiant': 'RPS',
  'pune warriors': 'PWI',
  'deccan chargers': 'DC',
  'kochi tuskers kerala': 'KTK',
};

export function shortTeam(name = '') {
  if (!name) return '';
  const key = name.trim().toLowerCase();
  if (TEAM_ALIASES[key]) return TEAM_ALIASES[key];
  const words = name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w));
  if (words.length > 1) return words.map((w) => w[0]).join('').toUpperCase().slice(0, 4);
  return name.slice(0, 3).toUpperCase();
}

export function isChase(state) {
  return Boolean(state && state.current_innings === 2 && state.target);
}

export function equationText(state) {
  if (!state) return '';
  if (isChase(state)) {
    const needed = state.runs_needed ?? Math.max(0, (state.target || 0) - state.runs);
    const balls = state.balls_remaining ?? Math.max(0, 120 - (state.legal_balls_bowled || 0));
    const rrr = state.rrr != null ? ` · RRR ${Number(state.rrr).toFixed(2)}` : '';
    return `Need ${needed} off ${balls} balls${rrr}`;
  }
  if (state.target) {
    return `Target ${state.target} · CRR ${Number(state.crr || 0).toFixed(2)}`;
  }
  return `CRR ${Number(state.crr || 0).toFixed(2)}`;
}

// Chase pressure index — an explicit, uncalibrated 0-100 heuristic, NOT a
// probability. It has no fitted model behind it and must never be labelled as
// one. Three weighted components, rounded and clamped:
//   0.60 * clamp(rrr / 15, 0, 1)                        scoring-rate demand
// + 0.25 * (wickets / 10)                                wicket resources lost
// + 0.15 * (1 - balls_remaining / balls_in_the_innings)   how late it is
// Returns null outside a chase.
const PRESSURE_RRR_CEILING = 15; // runs per over treated as maximum demand

export function chasePressure(state) {
  if (!state || !isChase(state)) return null;
  if (state.status === 'COMPLETED') {
    return state.winner === state.batting_team ? 0 : 100;
  }

  const rrr = Number(state.rrr ?? 0);
  const wickets = Number(state.wickets ?? 0);
  const ballsRemaining = Math.max(0, Number(state.balls_remaining ?? 0));
  const inningsBalls =
    (Number(state.legal_balls_bowled ?? 0) || 0) + ballsRemaining || 120;

  const demand = Math.min(1, Math.max(0, rrr / PRESSURE_RRR_CEILING));
  const resources = Math.min(1, Math.max(0, wickets / 10));
  const lateness = Math.min(1, Math.max(0, 1 - ballsRemaining / inningsBalls));

  return Math.round(100 * (0.6 * demand + 0.25 * resources + 0.15 * lateness));
}

export function pressureLabel(pressure) {
  if (pressure == null) return '';
  if (pressure >= 75) return 'Severe';
  if (pressure >= 55) return 'High';
  if (pressure >= 35) return 'Moderate';
  return 'Low';
}

export function ballChipClass(ballText = '') {
  if (ballText.includes('W')) return 'ball-chip ball-wicket';
  if (ballText === '6') return 'ball-chip ball-six';
  if (ballText === '4') return 'ball-chip ball-four';
  if (ballText === '0') return 'ball-chip ball-dot';
  if (ballText.includes('wd') || ballText.includes('nb') || ballText.includes('b') || ballText.includes('lb')) {
    return 'ball-chip ball-extra';
  }
  return 'ball-chip ball-run';
}

export function displayBall(ballText = '') {
  return ballText === '0' ? '•' : ballText;
}

export function momentFromDelivery(over, index, ballText, delivery, state) {
  return {
    ...delivery,
    over,
    ball: delivery ? delivery.ball : index + 1,
    position_label: deliveryPosition(delivery),
    ball_text: ballText,
    bowler: delivery ? delivery.bowler : 'Bowler',
    batter: delivery ? delivery.batter : state?.striker?.name || 'Batter',
    is_wicket: delivery ? delivery.is_wicket : ballText.includes('W'),
    runs_total: delivery ? delivery.runs_total : parseInt(ballText, 10) || 0,
  };
}

export function lastBalls(state, count = 6) {
  if (!state || !state.recent_overs) return [];
  return state.recent_overs
    .flatMap((ov) => ov.balls || [])
    .slice(-count);
}

export function oversLabel(overs) {
  if (overs == null) return '0.0';
  return Number(overs).toFixed(1);
}

export function statusLine(state) {
  if (!state) return 'Connecting to the replay feed…';
  if (state.status === 'COMPLETED' && state.winner) return `Match complete · ${state.winner} won`;
  return `${shortTeam(state.batting_team)} ${state.runs}/${state.wickets} · ${oversLabel(state.overs_completed)} ov · ${equationText(state)}`;
}

// Display cricket notation independently of the raw ordinal used by APIs/clips.
export function deliveryPosition(delivery) {
  if (!delivery || !Number.isFinite(delivery.legal_ball_num)) return null;
  const extra = delivery.extra_type === 'wides' ? ' wd' : delivery.extra_type === 'noballs' ? ' nb' : '';
  const number = delivery.legal_ball_num + (extra ? 1 : 0);
  return `${delivery.over}.${((number - 1) % 6) + 1}${extra}`;
}
