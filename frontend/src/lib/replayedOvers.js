// Presentation of recorded deliveries only. The backend position bounds the
// list before grouping, including extras; this never advances or scores replay.
export function replayedOvers(schedule, state) {
  if (!Array.isArray(schedule) || !Number.isInteger(state.replay?.position)
      || schedule.some(delivery => delivery.match_id !== state.match_id)) return null;
  const overs = [];
  for (const [index, recorded] of schedule.slice(0, state.replay.position).entries()) {
    let over = overs.at(-1);
    if (!over || over.innings !== recorded.innings || over.over_num !== recorded.over) {
      over = { innings: recorded.innings, over_num: recorded.over, runs: 0, wickets: 0, legal: 0, deliveries: [] };
      overs.push(over);
    }
    over.runs += recorded.runs_total;
    over.wickets += Number(recorded.is_wicket);
    over.legal += Number(!['wides', 'noballs'].includes(recorded.extra_type));
    over.deliveries.push({ ...recorded, delivery_index: index });
  }
  return overs;
}

export function deliverySymbol(delivery) {
  if (delivery.is_wicket) return delivery.runs_total ? `${delivery.runs_total}W` : 'W';
  const suffix = { wides: 'wd', noballs: 'nb', byes: 'b', legbyes: 'lb' }[delivery.extra_type] || '';
  return delivery.runs_total === 0 && !suffix ? '•' : `${delivery.runs_total}${suffix}`;
}
