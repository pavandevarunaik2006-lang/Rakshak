import L from 'leaflet';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CATEGORIES, SEVERITIES } from '../../lib/constants';
import type { Category, Severity, Status } from '../../lib/types';

const cache = new Map<string, L.DivIcon>();

/** Pin coloured by hazard category, ringed by severity; dashed when unverified, faded when resolved. */
export function hazardIcon(category: Category, severity: Severity, status: Status, selected = false) {
  const key = `${category}|${severity}|${status}|${selected}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = CATEGORIES[category];
  const sev = SEVERITIES[severity].color;
  const icon = renderToStaticMarkup(createElement(c.icon, { size: 15, color: '#fff', strokeWidth: 2.25 }));
  const size = selected ? 40 : 34;
  const faded = status === 'resolved' ? 'opacity:.55;filter:saturate(.4);' : '';
  const dash = status === 'pending' ? 'stroke-dasharray="3 2.5"' : '';
  const pulse = severity === 'critical' && status !== 'resolved'
    ? `<span style="position:absolute;left:50%;top:${size * 0.42}px;width:${size * 0.7}px;height:${size * 0.7}px;margin:-${size * 0.35}px 0 0 -${size * 0.35}px;border-radius:9999px;background:${sev};" class="animate-pulse-ring"></span>`
    : '';
  const html = `
    <div class="pin" style="position:relative;width:${size}px;height:${size * 1.18}px;${faded}">
      ${pulse}
      <svg width="${size}" height="${size * 1.18}" viewBox="0 0 34 40" style="position:absolute;inset:0;filter:drop-shadow(0 3px 6px rgb(0 0 0 / .45))">
        <path d="M17 39s13-12.1 13-22A13 13 0 1 0 4 17c0 9.9 13 22 13 22z" fill="${c.color}" stroke="${sev}" stroke-width="2.6" ${dash}/>
      </svg>
      <div style="position:absolute;left:0;right:0;top:${size * 0.2}px;display:flex;justify-content:center">${icon}</div>
    </div>`;
  const div = L.divIcon({ html, className: 'rk-marker rk-pop', iconSize: [size, size * 1.18], iconAnchor: [size / 2, size * 1.15], popupAnchor: [0, -size] });
  cache.set(key, div);
  return div;
}

export function pointIcon(kind: 'origin' | 'destination' | 'me' | 'pick') {
  const color = { origin: '#22c55e', destination: '#ef4444', me: '#38bdf8', pick: '#38bdf8' }[kind];
  if (kind === 'me') {
    return L.divIcon({
      className: 'rk-marker', iconSize: [22, 22], iconAnchor: [11, 11],
      html: `<div style="position:relative;width:22px;height:22px"><span class="animate-pulse-ring" style="position:absolute;inset:0;border-radius:9999px;background:${color}"></span><span style="position:absolute;inset:4px;border-radius:9999px;background:${color};border:2.5px solid #fff;box-shadow:0 2px 6px rgb(0 0 0/.5)"></span></div>`,
    });
  }
  const label = kind === 'origin' ? 'A' : kind === 'destination' ? 'B' : '';
  return L.divIcon({
    className: 'rk-marker', iconSize: [30, 38], iconAnchor: [15, 37], popupAnchor: [0, -34],
    html: `<div class="pin" style="position:relative;width:30px;height:38px">
      <svg width="30" height="38" viewBox="0 0 34 40" style="filter:drop-shadow(0 3px 6px rgb(0 0 0/.5))"><path d="M17 39s13-12.1 13-22A13 13 0 1 0 4 17c0 9.9 13 22 13 22z" fill="${color}" stroke="#fff" stroke-width="2.5"/></svg>
      <span style="position:absolute;left:0;right:0;top:7px;text-align:center;font:700 12px Inter,sans-serif;color:#fff">${label || '<span style="display:inline-block;width:8px;height:8px;border-radius:9999px;background:#fff;margin-top:3px"></span>'}</span></div>`,
  });
}
