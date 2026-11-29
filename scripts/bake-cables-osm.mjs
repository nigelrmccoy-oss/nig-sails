#!/usr/bin/env node
/**
 * OSM submarine=yes (ODbL) via public Overpass.
 * Default: dry run, writes nothing.
 * --go queries one documented bbox (southern North Sea and the Dover Strait,
 * 50.5°N–53.5°N, 2°W–5°E), not the planet and not the Ontario extract.
 * Mirrors: overpass-api.de, kumi.systems, private.coffee. Never maps.mail.ru.
 * Ways without geometry are skipped. Long lines are downsampled to 40 points
 * (the kept vertices are still from OSM; nothing is invented).
 * A failed query leaves data/cables-osm.json unchanged.
 */
import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const OUT = new URL('../data/cables-osm.json', import.meta.url);
const go = process.argv.includes('--go');
const MIRRORS = [
  { name: 'overpass-api.de', url: 'https://overpass-api.de/api/interpreter' },
  { name: 'kumi', url: 'https://overpass.kumi.systems/api/interpreter' },
  { name: 'private.coffee', url: 'https://overpass.private.coffee/api/interpreter' },
];
const QUERY = `[out:json][timeout:60];
way["submarine"="yes"](50.5,-2,53.5,5);
out geom 40;`;

console.log(JSON.stringify({
  script: 'bake-cables-osm.mjs',
  source: 'https://www.openstreetmap.org/copyright',
  bbox: '50.5,-2,53.5,5',
  mirrors: MIRRORS.map((m) => m.name),
  out: OUT.pathname,
  go,
  status: go ? 'running' : 'dry-run',
}, null, 2));
if (!go) process.exit(0);

function thin(coords) {
  if (coords.length <= 40) return coords;
  const step = Math.ceil(coords.length / 39);
  const out = [];
  for (let i = 0; i < coords.length; i += step) out.push(coords[i]);
  const last = coords[coords.length - 1];
  const end = out[out.length - 1];
  if (!end || end[0] !== last[0] || end[1] !== last[1]) out.push(last);
  return out;
}

async function query() {
  let last = 'no mirror';
  for (const m of MIRRORS) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(m.url, {
          method: 'POST',
          headers: {
            'User-Agent': 'nig-sails/0.1 (nigelrmccoy-oss; research)',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: `data=${encodeURIComponent(QUERY)}`,
          signal: AbortSignal.timeout(70_000),
        });
        if (!res.ok) throw new Error(`${m.name} HTTP ${res.status}`);
        const json = await res.json();
        if (!Array.isArray(json.elements) || json.elements.length === 0) {
          throw new Error(`${m.name} returned no elements`);
        }
        return json;
      } catch (err) {
        last = err instanceof Error ? err.message : String(err);
        console.error(`miss ${m.name} ${attempt}/3: ${last}`);
      }
    }
  }
  throw new Error(last);
}

try {
  const json = await query();
  const features = [];
  for (const el of json.elements) {
    if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 2) continue;
    const coords = thin(el.geometry.map((p) => [p.lon, p.lat]));
    if (coords.length < 2) continue;
    const tags = el.tags || {};
    const name = tags.name || tags.ref || `OSM way ${el.id}`;
    features.push({
      type: 'Feature',
      id: `osm-way-${el.id}`,
      properties: {
        id: `osm-way-${el.id}`,
        name,
        kind: 'cable',
        cableType: tags.power ? 'power' : (tags.communication || tags.man_made || 'submarine'),
        sourceName: 'OpenStreetMap',
        sourceUrl: `https://www.openstreetmap.org/way/${el.id}`,
        licence: 'ODbL (© OpenStreetMap contributors)',
        estimate: false,
        bbox: '50.5N–53.5N, 2W–5E',
      },
      geometry: { type: 'LineString', coordinates: coords },
    });
  }
  if (features.length < 1) throw new Error('no ways with geometry');
  const body = { type: 'FeatureCollection', features };
  const tmp = new URL('../data/cables-osm.json.tmp', import.meta.url);
  writeFileSync(tmp, JSON.stringify(body));
  renameSync(tmp, OUT);
  console.log(JSON.stringify({ wrote: features.length }));
} catch (err) {
  console.error('OSM cable bake failed; data/cables-osm.json left unchanged.', err instanceof Error ? err.message : err);
  try { JSON.parse(readFileSync(OUT, 'utf8')); } catch { /* keep going */ }
  process.exit(1);
}
