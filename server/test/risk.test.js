import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreRisk, categorize } from '../src/risk/engine.js';
import { haversine, nearestOnLine } from '../src/services/geo.js';

test('categories follow the 0-24/25-49/50-74/75-100 bands', () => {
  assert.equal(categorize(0), 'low');
  assert.equal(categorize(24), 'low');
  assert.equal(categorize(25), 'moderate');
  assert.equal(categorize(50), 'high');
  assert.equal(categorize(75), 'critical');
});

test('no reports gives a low score with an explicit not-safe caveat', () => {
  const r = scoreRisk({ incidents: [], historicalCount: 0, weather: { rainPast24h: 0, rainNext24h: 0 } });
  assert.equal(r.score, 0);
  assert.match(r.factors[0].detail, /does not mean the road is safe/);
  assert.equal(r.method.isMachineLearning, false);
});

test('unverified reports weigh half of verified ones', () => {
  const v = scoreRisk({ incidents: [{ severity: 'high', status: 'verified', category: 'pothole' }], weather: null });
  const u = scoreRisk({ incidents: [{ severity: 'high', status: 'pending', category: 'pothole' }], weather: null });
  assert.equal(v.factors[0].points, 12);
  assert.equal(u.factors[0].points, 6);
});

test('missing weather is flagged, not invented', () => {
  const r = scoreRisk({ incidents: [], weather: null });
  const rain = r.factors.find((f) => f.key === 'rainfall');
  assert.equal(rain.unavailable, true);
  assert.equal(rain.points, 0);
});

test('heavy rain with a flood report reaches the rain cap and score stays <= 100', () => {
  const incidents = Array.from({ length: 8 }, () => ({ severity: 'critical', status: 'verified', category: 'flooding' }));
  const r = scoreRisk({ incidents, historicalCount: 40, weather: { rainPast24h: 120, rainNext24h: 10 } });
  assert.equal(r.factors.find((f) => f.key === 'rainfall').points, 20);
  assert.equal(r.score, 100);
  assert.equal(r.category, 'critical');
});

test('geometry helpers', () => {
  const d = haversine({ lat: 12.9716, lng: 77.5946 }, { lat: 12.9816, lng: 77.5946 });
  assert.ok(Math.abs(d - 1112) < 5);
  const line = [[77.59, 12.97], [77.60, 12.97]];
  const near = nearestOnLine({ lat: 12.9709, lng: 77.595 }, line);
  assert.ok(Math.abs(near.distance - 100) < 3, `got ${near.distance}`);
  assert.ok(near.along > 500 && near.along < 590);
});
