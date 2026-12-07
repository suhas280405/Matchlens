export function buildVisuals(events) {
  return [1, 2].map(innings => {
    const deliveries = events.filter(e => e.innings === innings);
    let runs = 0, balls = 0, wickets = 0, standRuns = 0, standBalls = 0;
    const points = [{ x: 0, y: 0, wickets: 0, over: -1 }], overs = [], stands = [];
    let standPoints = [{ x: 0, y: 0 }];
    const phases = [{ label: 'Powerplay · 1–6', runs: 0, balls: 0, wickets: 0 }, { label: 'Middle · 7–15', runs: 0, balls: 0, wickets: 0 }, { label: 'Death · 16–20', runs: 0, balls: 0, wickets: 0 }];
    deliveries.forEach(e => {
      runs += e.runs; balls += Number(e.legal); wickets += Number(e.wicket);
      standRuns += e.runs; standBalls += Number(e.legal);
      points.push({ x: balls, y: runs, wickets, wicket: e.wicket, over: e.over });
      standPoints.push({ x: balls, y: standRuns });
      const over = overs[e.over] ||= { over: e.over + 1, runs: 0, balls: 0, wickets: 0 };
      over.runs += e.runs; over.balls += Number(e.legal); over.wickets += Number(e.wicket);
      const phase = phases[e.over < 6 ? 0 : e.over < 15 ? 1 : 2];
      phase.runs += e.runs; phase.balls += Number(e.legal); phase.wickets += Number(e.wicket);
      if (e.wicket) {
        stands.push({ runs: standRuns, balls: standBalls, points: standPoints, ended: true });
        standRuns = standBalls = 0; standPoints = [{ x: balls, y: 0 }];
      }
    });
    if (standPoints.length > 1) stands.push({ runs: standRuns, balls: standBalls, points: standPoints, ended: false });
    return { innings, points, overs, phases, stands, runs, balls, wickets, started: deliveries.length > 0 };
  });
}
