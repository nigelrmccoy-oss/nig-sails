#!/usr/bin/env node
/**
 * EMODnet Human Activities cables (CC BY 4.0).
 * Default: dry run, writes nothing.
 * --go reads a v0.1 subset of open WFS layers (telecom, power, pipelines).
 * There is no Dutch telecom layer in the current WFS list; none is added.
 * Geometries are thinned to 48 vertices. A layer whose response exceeds
 * 1.5 MB is skipped. A total failure leaves data/cables-emodnet.json unchanged.
 */
import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const WFS = 'https://ows.emodnet-humanactivities.eu/wfs';
const PAGE = 'https://emodnet.ec.europa.eu/en/human-activities';
const OUT = new URL('../data/cables-emodnet.json', import.meta.url);
const go = process.argv.includes('--go');
const LAYERS = [
  ['emodnet:ukfibrecables', 'telecom', 30],
  ['emodnet:maltacables', 'telecom', 20],
  ['emodnet:sigcables', 'telecom', 12],
  ['emodnet:shomcables', 'telecom', 12],
  ['emodnet:cicacables', 'telecom', 12],
  ['emodnet:bshcontiscables', 'telecom', 12],
  ['emodnet:pcablesnve', 'power', 12],
  ['emodnet:pcablesshom', 'power', 8],
  ['emodnet:pcablesbshcontis', 'power', 8],
  ['emodnet:pipelines', 'pipeline', 12],
];

console.log(JSON.stringify({
  script: 'bake-cables-emodnet.mjs',
  source: PAGE,
  wfs: WFS,
  layers: LAYERS.map((l) => l[0]),
  out: OUT.pathname,
  go,
  status: go ? 'running' : 'dry-run',
}, null, 2));
if (!go) process.exit(0);

function thin(coords, max = 48) {
  if (!Array.isArray(coords) || coords.length <= max) return coords;
  const step = Math.ceil(coords.length / (max - 1));
  const out = [];
  for (let i = 0; i < coords.length; i += step) out.push(coords[i]);
  const last = coords[coords.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

function thinGeom(geom) {
  if (!geom) return null;
  if (geom.type === 'LineString') {
    const c = thin(geom.coordinates);
    return c && c.length >= 2 ? { type: 'LineString', coordinates: c } : null;
  }
  if (geom.type === 'MultiLineString') {
    const lines = geom.coordinates.map((line) => thin(line)).filter((line) => line && line.length >= 2);
    if (!lines.length) return null;
    if (lines.length === 1) return { type: 'LineString', coordinates: lines[0] };
    return { type: 'MultiLineString', coordinates: lines };
  }
  return null;
}

function pickName(props, fallback) {
  for (const key of ['pipe_name', 'name', 'cable_name', 'NAME', 'desc_', 'operator']) {
    if (props[key]) return String(props[key]);
  }
  return fallback;
}

try {
  const features = [];
  for (const [typeName, cableType, count] of LAYERS) {
    const url = new URL(WFS);
    url.searchParams.set('service', 'WFS');
    url.searchParams.set('version', '2.0.0');
    url.searchParams.set('request', 'GetFeature');
    url.searchParams.set('typeNames', typeName);
    url.searchParams.set('count', String(count));
    url.searchParams.set('outputFormat', 'application/json');
    const res = await fetch(url, {
      headers: { 'User-Agent': 'nig-sails/0.1 (nigelrmccoy-oss; research)' },
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) {
      console.error(`skip ${typeName} HTTP ${res.status}`);
      continue;
    }
    const text = await res.text();
    if (text.length > 1_500_000) {
      console.error(`skip ${typeName} response ${text.length} bytes`);
      continue;
    }
    const json = JSON.parse(text);
    for (const f of json.features || []) {
      const geometry = thinGeom(f.geometry);
      if (!geometry) continue;
      const props = f.properties || {};
      const id = `emodnet-${typeName.split(':')[1]}-${props.id ?? features.length}`;
      features.push({
        type: 'Feature',
        id,
        properties: {
          id,
          name: pickName(props, typeName),
          kind: 'cable',
          cableType,
          sourceName: 'EMODnet Human Activities',
          sourceUrl: PAGE,
          licence: 'EMODnet (CC BY 4.0)',
          estimate: false,
          layer: typeName,
        },
        geometry,
      });
    }
  }
  if (features.length < 3) throw new Error(`only ${features.length} features`);
  const tmp = new URL('../data/cables-emodnet.json.tmp', import.meta.url);
  writeFileSync(tmp, JSON.stringify({ type: 'FeatureCollection', features }));
  renameSync(tmp, OUT);
  console.log(JSON.stringify({ wrote: features.length }));
} catch (err) {
  console.error('EMODnet cable bake failed; data/cables-emodnet.json left unchanged.', err instanceof Error ? err.message : err);
  try { JSON.parse(readFileSync(OUT, 'utf8')); } catch { /* unchanged */ }
  process.exit(1);
}
