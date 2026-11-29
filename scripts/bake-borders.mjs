#!/usr/bin/env node
/**
 * Natural Earth admin-0 countries (public domain).
 * Default: dry run, writes nothing.
 * --go downloads the 110m cultural GeoJSON (50m is heavier) from the
 * Natural Earth vector repository, keeps name + iso_a3, and rounds
 * coordinates to 2 decimal degrees. 110m coastlines are already a
 * coarse ESTIMATE of the shoreline; the rounding is the same idea.
 * On failure data/borders.geojson is left unchanged.
 */
import { writeFileSync, renameSync } from 'node:fs';

const SOURCE = 'https://www.naturalearthdata.com/';
const ZIP_DOC = 'https://naciscdn.org/naturalearth/50m/cultural/ne_50m_admin_0_countries.zip';
const GEOJSON = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson';
const OUT = new URL('../data/borders.geojson', import.meta.url);
const go = process.argv.includes('--go');

console.log(JSON.stringify({
  script: 'bake-borders.mjs',
  source: SOURCE,
  documented50mZip: ZIP_DOC,
  download: GEOJSON,
  scale: '110m',
  out: OUT.pathname,
  go,
  status: go ? 'running' : 'dry-run',
}, null, 2));
if (!go) process.exit(0);

function roundCoords(value) {
  if (typeof value === 'number') return value;
  if (!Array.isArray(value)) return value;
  if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
    return [Math.round(value[0] * 100) / 100, Math.round(value[1] * 100) / 100];
  }
  const out = value.map(roundCoords);
  if (out.length && Array.isArray(out[0]) && typeof out[0][0] === 'number') {
    const deduped = [];
    for (const pt of out) {
      const prev = deduped[deduped.length - 1];
      if (!prev || prev[0] !== pt[0] || prev[1] !== pt[1]) deduped.push(pt);
    }
    return deduped.length >= 2 ? deduped : out;
  }
  return out;
}

try {
  const res = await fetch(GEOJSON, {
    headers: { 'User-Agent': 'nig-sails/0.1 (nigelrmccoy-oss; research)' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = await res.json();
  if (!raw || raw.type !== 'FeatureCollection' || !Array.isArray(raw.features) || raw.features.length < 10) {
    throw new Error('unexpected Natural Earth payload');
  }
  const features = [];
  for (const f of raw.features) {
    const p = f.properties || {};
    const name = p.ADMIN || p.NAME || p.name;
    const iso = p.ISO_A3 && p.ISO_A3 !== '-99' ? p.ISO_A3 : (p.ADM0_A3 || '');
    if (!name || !f.geometry) continue;
    features.push({
      type: 'Feature',
      properties: {
        name,
        iso_a3: iso,
        kind: 'border',
        licence: 'public domain (Natural Earth)',
        scale: '110m',
      },
      geometry: { type: f.geometry.type, coordinates: roundCoords(f.geometry.coordinates) },
    });
  }
  if (features.length < 10) throw new Error(`only ${features.length} countries`);
  const body = { type: 'FeatureCollection', features };
  const tmp = new URL('../data/borders.geojson.tmp', import.meta.url);
  writeFileSync(tmp, JSON.stringify(body));
  renameSync(tmp, OUT);
  console.log(JSON.stringify({ wrote: features.length }));
} catch (err) {
  console.error('Borders bake failed; data/borders.geojson left unchanged.', err instanceof Error ? err.message : err);
  process.exit(1);
}
