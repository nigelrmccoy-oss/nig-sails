#!/usr/bin/env node
/**
 * OpenSeaMap / OSM lights bake (ODbL).
 * Default: print the source and exit 0 without writing.
 * --go queries public Overpass for a documented sample of lighthouses
 * (English Channel, Fastnet, Cape Cod, Monterey Bay) and merges them into
 * data/lights.json. Not a planet extract.
 *
 * Mirrors: overpass-api.de, overpass.kumi.systems, overpass.private.coffee.
 * Never http://127.0.0.1:12346 (Ontario-only) and never maps.mail.ru.
 * A mirror is cooled after 3 failures. On total failure the JSON is left as-is.
 */
import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const SOURCE = 'https://www.openseamap.org/';
const OUT = new URL('../data/lights.json', import.meta.url);
const go = process.argv.includes('--go');
const MIRRORS = [
  { name: 'overpass-api.de', url: 'https://overpass-api.de/api/interpreter' },
  { name: 'kumi', url: 'https://overpass.kumi.systems/api/interpreter' },
  { name: 'private.coffee', url: 'https://overpass.private.coffee/api/interpreter' },
];
const MISS_LIMIT = 3;
// man_made=lighthouse is the tag that actually returns nodes. seamark:type=lighthouse
// came back empty from overpass-api.de on 2026-11-29.
const QUERY = `[out:json][timeout:60];
(
  node["man_made"="lighthouse"](49.5,-6.2,51.6,-1.0);
  node["man_made"="lighthouse"](51.3,-10.7,51.5,-9.4);
  node["man_made"="lighthouse"](41.2,-71.2,42.6,-69.8);
  node["man_made"="lighthouse"](36.5,-122.6,37.9,-121.7);
);
out body 80;`;

console.log(JSON.stringify({
  script: 'bake-lights.mjs',
  source: SOURCE,
  out: OUT.pathname,
  go,
  mirrors: MIRRORS.map((m) => m.name),
  sample: 'English Channel, Fastnet, Cape Cod, Monterey Bay',
  status: go ? 'running' : 'dry-run',
}, null, 2));
if (!go) process.exit(0);

const UA = 'nig-sails/0.1 (nigelrmccoy-oss; research; +https://github.com/nigelrmccoy-oss/nig-sails)';

function num(v) {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : null;
}

async function query() {
  const misses = new Map();
  let lastErr = 'no mirror tried';
  for (const m of MIRRORS) {
    if ((misses.get(m.name) || 0) >= MISS_LIMIT) continue;
    for (let attempt = 0; attempt < MISS_LIMIT; attempt++) {
      try {
        const res = await fetch(m.url, {
          method: 'POST',
          headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(QUERY)}`,
          signal: AbortSignal.timeout(70_000),
        });
        if (!res.ok) throw new Error(`${m.name} HTTP ${res.status}`);
        const json = await res.json();
        if (!json || !Array.isArray(json.elements)) throw new Error(`${m.name} missing elements`);
        if (json.elements.length === 0) throw new Error(`${m.name} returned no elements`);
        return json;
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err);
        misses.set(m.name, (misses.get(m.name) || 0) + 1);
        console.error(`miss ${m.name} (${misses.get(m.name)}/${MISS_LIMIT}): ${lastErr}`);
        if ((misses.get(m.name) || 0) >= MISS_LIMIT) break;
      }
    }
  }
  throw new Error(lastErr);
}

try {
  const json = await query();
  const fresh = [];
  for (const el of json.elements) {
    if (el.type !== 'node' || !Number.isFinite(el.lat) || !Number.isFinite(el.lon)) continue;
    const tags = el.tags || {};
    const name = tags.name || tags['seamark:name'] || tags.ref || `Lighthouse ${el.id}`;
    const character = tags['seamark:light:character'] || tags['seamark:light:1:character'] || '';
    const rangeNm = num(tags['seamark:light:range'] || tags['seamark:light:1:range']);
    const noteBits = ['OSM man_made=lighthouse.'];
    if (character) noteBits.push(`Character ${character}.`);
    if (rangeNm != null) noteBits.push(`Range ${rangeNm} nm.`);
    const rec = {
      id: `osm-${el.id}`,
      name,
      lat: el.lat,
      lon: el.lon,
      notes: noteBits.join(' '),
      sourceName: 'OpenStreetMap / OpenSeaMap',
      sourceUrl: `https://www.openstreetmap.org/node/${el.id}`,
      licence: 'ODbL (© OpenStreetMap contributors)',
    };
    if (character) rec.character = character;
    if (rangeNm != null) rec.rangeNm = rangeNm;
    fresh.push(rec);
  }
  if (fresh.length < 2) throw new Error(`only ${fresh.length} lights returned`);
  const prev = JSON.parse(readFileSync(OUT, 'utf8'));
  const byId = new Map();
  for (const row of Array.isArray(prev) ? prev : []) {
    if (row && row.id) byId.set(row.id, row);
  }
  for (const row of fresh) byId.set(row.id, row);
  const merged = [...byId.values()];
  const tmp = new URL('../data/lights.json.tmp', import.meta.url);
  writeFileSync(tmp, `${JSON.stringify(merged, null, 2)}\n`);
  renameSync(tmp, OUT);
  console.log(JSON.stringify({ wrote: merged.length, fromOverpass: fresh.length }));
} catch (err) {
  console.error('Lights bake failed; data/lights.json left unchanged.', err instanceof Error ? err.message : err);
  process.exit(1);
}
