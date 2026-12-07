import mapping from '../data/rcbMiHighlights.json';

export function highlightForMoment(matchId, moment) {
  if (String(matchId) !== mapping.match_id || !moment) return null;
  const clip = mapping.clips.find((clip) => moment.delivery_index != null
    ? clip.delivery_index === moment.delivery_index
    : clip.innings === moment.innings && clip.over === moment.over && clip.ball === moment.ball) || null;
  if (!clip) return null;
  if (moment.kind === 'wicket_cluster' && clip.delivery_index === 224) {
    return {...clip, start: 622, end: 669, title: 'Bosch takes consecutive wickets: Jitesh and Tim David'};
  }
  if (moment.kind === 'over_surge' && clip.delivery_index === 253) {
    return {...clip, start: 752, end: 846, title: 'Final-over comeback and finish'};
  }
  return clip;
}
