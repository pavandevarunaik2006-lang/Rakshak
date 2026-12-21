// Rakshak risk engine — RULE-BASED v1.
//
// This is a transparent, hand-tuned points system, NOT a machine-learning model.
// Each factor contributes a bounded number of points and is returned with a
// plain-language explanation. The scorer is chosen through `scorers` so a learned
// model can later be registered under another key and compared against v1.

export const RISK_METHOD = { id: 'rule-based-v1', label: 'Rule-based scoring (v1)', isMachineLearning: false };

export const SEVERITY_POINTS = { low: 3, moderate: 6, high: 12, critical: 20 };
export const VERIFICATION_WEIGHT = { verified: 1, in_progress: 1, pending: 0.5 };
export const VERIFICATION_LABEL = { verified: 'verified', in_progress: 'verified, being fixed', pending: 'unverified' };
const RAIN_SENSITIVE = new Set(['flooding', 'waterlogging', 'landslide']);

export function categorize(score) {
  if (score >= 75) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 25) return 'moderate';
  return 'low';
}

/**
 * @param {object} input
 * @param {Array}  input.incidents  active incidents: { severity, status, category, proximity?: 'on'|'near' }
 * @param {number} input.historicalCount  non-rejected incidents in the last 365 days (any status)
 * @param {object|null} input.weather  { rainPast24h, rainNext24h } or null when unavailable
 * @param {string} input.context 'area' | 'route'
 */
function ruleBasedV1({ incidents, historicalCount = 0, weather, context = 'area' }) {
  const factors = [];

  // 1. Active hazards: severity x verification (x proximity for routes).
  let hazardPts = 0;
  let verified = 0, unverified = 0;
  for (const inc of incidents) {
    const v = VERIFICATION_WEIGHT[inc.status] ?? 0;
    const prox = inc.proximity === 'near' ? 0.5 : 1;
    hazardPts += (SEVERITY_POINTS[inc.severity] || 0) * v * prox;
    if (inc.status === 'pending') unverified++; else verified++;
  }
  hazardPts = Math.min(55, hazardPts);
  factors.push({
    key: 'hazards',
    label: 'Active reported hazards',
    points: round(hazardPts),
    max: 55,
    detail: incidents.length
      ? `${verified} verified and ${unverified} unverified hazard${incidents.length === 1 ? '' : 's'}${context === 'route' ? ' on or near the route' : ' in the area'}. Severity points: low 3, moderate 6, high 12, critical 20; unverified reports count half${context === 'route' ? ', and hazards 75–300 m from the route count half again' : ''}.`
      : `No active hazards have been reported${context === 'route' ? ' along this route' : ' in this area'}. This does not mean the road is safe — only that no one has reported a problem.`,
  });

  // 2. Density: many separate reports in one place.
  const n = incidents.length;
  const densityPts = n >= 6 ? 10 : n >= 3 ? 5 : 0;
  factors.push({ key: 'density', label: 'Concentration of reports', points: densityPts, max: 10, detail: `${n} active report${n === 1 ? '' : 's'} (3+ adds 5 points, 6+ adds 10).` });

  // 3. Rainfall (Open-Meteo) using IMD 24-hour categories.
  if (weather) {
    const rain = Math.max(weather.rainPast24h ?? 0, weather.rainNext24h ?? 0);
    let rainPts = rain >= 64.5 ? 20 : rain >= 35.5 ? 14 : rain >= 15.6 ? 8 : rain >= 2.5 ? 3 : 0;
    const rainSensitive = incidents.some((i) => RAIN_SENSITIVE.has(i.category));
    if (rainPts > 0 && rainSensitive) rainPts = Math.min(20, rainPts + 4);
    factors.push({
      key: 'rainfall', label: 'Rainfall', points: rainPts, max: 20,
      detail: `${(weather.rainPast24h ?? 0).toFixed(1)} mm in the past 24 h, ${(weather.rainNext24h ?? 0).toFixed(1)} mm forecast for the next 24 h (Open-Meteo).${rainPts && rainSensitive ? ' +4 because flood or landslide hazards are already reported here.' : ''}`,
    });
  } else {
    factors.push({ key: 'rainfall', label: 'Rainfall', points: 0, max: 20, unavailable: true, detail: 'Weather data is unavailable right now, so rainfall was not included. The real risk may be higher.' });
  }

  // 4. Historical frequency — includes resolved incidents from the past year.
  const histPts = Math.min(15, historicalCount * 1.5);
  factors.push({ key: 'history', label: 'Incident history (12 months)', points: round(histPts), max: 15, detail: `${historicalCount} incident${historicalCount === 1 ? '' : 's'} reported here in the past year, including resolved ones (1.5 points each, up to 15).` });

  const score = Math.min(100, Math.round(factors.reduce((s, f) => s + f.points, 0)));
  return { score, category: categorize(score), factors, method: RISK_METHOD, verifiedCount: verified, unverifiedCount: unverified };
}

const round = (x) => Math.round(x * 10) / 10;

export const scorers = { 'rule-based-v1': ruleBasedV1 };

export function scoreRisk(input, method = 'rule-based-v1') {
  const fn = scorers[method];
  if (!fn) throw new Error(`Unknown risk scorer: ${method}`);
  return { ...fn(input), updatedAt: new Date().toISOString() };
}
