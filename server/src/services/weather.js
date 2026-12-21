import { config } from '../config.js';
import { fetchJson } from './external.js';
import { query } from '../db/pool.js';

export const WMO = {
  0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Depositing rime fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Dense drizzle', 56: 'Freezing drizzle', 57: 'Dense freezing drizzle',
  61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Heavy freezing rain',
  71: 'Slight snow', 73: 'Moderate snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light rain showers',
  81: 'Rain showers', 82: 'Violent rain showers', 85: 'Snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Severe thunderstorm with hail',
};

// 24-hour rainfall categories used by the India Meteorological Department.
export function rainCategory(mm) {
  if (mm == null) return null;
  if (mm >= 204.5) return 'Extremely heavy';
  if (mm >= 115.6) return 'Very heavy';
  if (mm >= 64.5) return 'Heavy';
  if (mm >= 15.6) return 'Moderate';
  if (mm >= 2.5) return 'Light';
  if (mm > 0) return 'Very light';
  return 'None';
}

function advisories(w) {
  const out = [];
  const next = w.rainNext24h ?? 0;
  const past = w.rainPast24h ?? 0;
  if (next >= 115.6) out.push({ level: 'critical', title: 'Very heavy rain expected', detail: `${next.toFixed(1)} mm forecast in the next 24 hours. High chance of flooding and waterlogging.` });
  else if (next >= 64.5) out.push({ level: 'high', title: 'Heavy rain expected', detail: `${next.toFixed(1)} mm forecast in the next 24 hours. Low-lying roads and underpasses may flood.` });
  else if (next >= 15.6) out.push({ level: 'moderate', title: 'Moderate rain expected', detail: `${next.toFixed(1)} mm forecast in the next 24 hours.` });
  if (past >= 64.5) out.push({ level: 'high', title: 'Heavy rain in the last 24 hours', detail: `${past.toFixed(1)} mm recorded. Saturated ground raises flooding and landslide risk.` });
  if ((w.current?.windGusts ?? 0) >= 60) out.push({ level: 'high', title: 'Strong wind gusts', detail: `Gusts up to ${Math.round(w.current.windGusts)} km/h. Watch for fallen trees.` });
  if ([95, 96, 99].includes(w.current?.weatherCode)) out.push({ level: 'high', title: 'Thunderstorm in progress', detail: 'Lightning and sudden heavy rain possible.' });
  if ((w.daily?.[0]?.tempMax ?? 0) >= 40) out.push({ level: 'moderate', title: 'High temperature', detail: `Maximum near ${Math.round(w.daily[0].tempMax)}°C today.` });
  return out;
}

export async function getWeather(lat, lng) {
  const la = Number(lat).toFixed(3), lo = Number(lng).toFixed(3);
  const params = new URLSearchParams({
    latitude: la, longitude: lo, timezone: 'auto', timeformat: 'unixtime', past_days: '1', forecast_days: '7',
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m,wind_gusts_10m,is_day',
    hourly: 'precipitation,precipitation_probability,temperature_2m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',
  });
  const url = `${config.services.openMeteo}/v1/forecast?${params}`;
  const { body, status } = await fetchJson(url, { ttlMs: 10 * 60_000, service: 'Open-Meteo weather service' });
  if (status >= 400 || !body?.current) {
    const err = new Error(body?.reason || 'Weather data unavailable');
    err.status = 503;
    throw err;
  }
  const now = Date.now() / 1000;
  const h = body.hourly;
  let rainPast24h = 0, rainNext24h = 0;
  const hourly = [];
  h.time.forEach((t, i) => {
    const p = h.precipitation[i] ?? 0;
    if (t <= now && t > now - 86400) rainPast24h += p;
    if (t > now && t <= now + 86400) {
      rainNext24h += p;
      hourly.push({ time: t * 1000, precipitation: p, probability: h.precipitation_probability[i], temperature: h.temperature_2m[i] });
    }
  });
  const c = body.current;
  const d = body.daily;
  const result = {
    provider: 'Open-Meteo',
    location: { lat: Number(la), lng: Number(lo), timezone: body.timezone },
    fetchedAt: new Date().toISOString(),
    observedAt: new Date(c.time * 1000).toISOString(),
    current: {
      temperature: c.temperature_2m, apparentTemperature: c.apparent_temperature, humidity: c.relative_humidity_2m,
      precipitation: c.precipitation, rain: c.rain, windSpeed: c.wind_speed_10m, windGusts: c.wind_gusts_10m,
      weatherCode: c.weather_code, condition: WMO[c.weather_code] || 'Unknown', isDay: Boolean(c.is_day),
    },
    rainPast24h: Math.round(rainPast24h * 10) / 10,
    rainNext24h: Math.round(rainNext24h * 10) / 10,
    hourly,
    daily: d.time.slice(1).map((t, i) => ({
      date: new Date(t * 1000).toISOString(), weatherCode: d.weather_code[i + 1], condition: WMO[d.weather_code[i + 1]] || 'Unknown',
      tempMax: d.temperature_2m_max[i + 1], tempMin: d.temperature_2m_min[i + 1], precipitation: d.precipitation_sum[i + 1],
      probability: d.precipitation_probability_max[i + 1], windMax: d.wind_speed_10m_max[i + 1],
    })),
  };
  result.rainPast24hCategory = rainCategory(result.rainPast24h);
  result.rainNext24hCategory = rainCategory(result.rainNext24h);
  result.advisories = advisories(result);
  result.advisoryNote = 'Advisories are computed by Rakshak from forecast thresholds (IMD rainfall categories). They are not official government warnings.';

  query(
    `INSERT INTO weather_records (latitude, longitude, temperature_c, precipitation_mm, rain_past_24h_mm, rain_next_24h_mm, wind_speed_kmh, humidity_pct, weather_code)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? FROM DUAL
     WHERE NOT EXISTS (SELECT 1 FROM weather_records WHERE latitude = ? AND longitude = ? AND fetched_at > (UTC_TIMESTAMP() - INTERVAL 10 MINUTE))`,
    [la, lo, c.temperature_2m, c.precipitation, result.rainPast24h, result.rainNext24h, c.wind_speed_10m, c.relative_humidity_2m, c.weather_code, la, lo],
  ).catch((e) => console.warn('[weather] could not store record:', e.message));

  return result;
}

// Weather is an optional input to risk scoring: never fail the caller because of it.
export async function tryGetWeather(lat, lng) {
  try {
    return await getWeather(lat, lng);
  } catch {
    return null;
  }
}
