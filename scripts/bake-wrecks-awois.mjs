#!/usr/bin/env node
/**
 * NOAA wrecks.
 * AWOIS was retired. The official page
 * https://nauticalcharts.noaa.gov/data/wrecks-and-obstructions.html
 * points at ENC Direct. --go reads named harbour-scale ENC wreck points
 * (layer Harbor.Wreck_point) and writes data/wrecks-awois.json.
 * Positions are copied as published. QUASOU 3, 4, 8, or 9 is marked ESTIMATE.
 * Cap: named wrecks on the harbour ENC only (a few dozen, not every sounding).
 * Dry run writes nothing. A failed --go does not truncate the file.
 */
import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const SOURCE = 'https://nauticalcharts.noaa.gov/data/wrecks-and-obstructions.html';
const QUERY = 'https://gis.charttools.noaa.gov/arcgis/rest/services/encdirect/enc_harbour/MapServer/36/query';
const OUT = new URL('../data/wrecks-awois.json', import.meta.url);
const go = process.argv.includes('--go');
const DOUBTFUL = new Set(['3', '4', '8', '9']);

console.log(JSON.stringify({
  script: 'bake-wrecks-awois.mjs',
  source: SOURCE,
  query: QUERY,
  out: OUT.pathname,
  go,
  status: go ? 'running' : 'dry-run',
  note: 'AWOIS retired; ENC Direct harbour wreck points are the NOAA successor used here.',
}, null, 2));
if (!go) process.exit(0);

function ymd(s) {
  const m = String(s || '').match(/^(\d{4})(\d{2})(\d{2})$/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
}

try {
  const url = new URL(QUERY);
  url.searchParams.set('where', 'OBJNAM IS NOT NULL');
  url.searchParams.set('outFields', 'OBJECTID,OBJNAM,VALSOU,SORDAT,QUASOU,INFORM,DSNM,CATWRK');
  url.searchParams.set('returnGeometry', 'true');
  url.searchParams.set('f', 'json');
  url.searchParams.set('resultRecordCount', '80');
  const res = await fetch(url, {
    headers: { 'User-Agent': 'nig-sails/0.1 (nigelrmccoy-oss; research)' },
    signal: AbortSignal.timeout(40_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(JSON.stringify(json.error));
  const features = json.features;
  if (!Array.isArray(features) || features.length === 0) throw new Error('no wreck features');
  const rows = [];
  for (const f of features) {
    const a = f.attributes || {};
    const g = f.geometry || {};
    const lon = Number(g.x);
    const lat = Number(g.y);
    const name = String(a.OBJNAM || '').trim();
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const quasou = a.QUASOU == null ? '' : String(a.QUASOU);
    const estimate = DOUBTFUL.has(quasou);
    const depth = Number(a.VALSOU);
    const bits = ['NOAA ENC harbour wreck point (AWOIS was retired; this is the ENC Direct successor).'];
    if (a.CATWRK) bits.push(String(a.CATWRK));
    if (a.DSNM) bits.push(`Cell ${a.DSNM}.`);
    const srcDate = ymd(a.SORDAT);
    if (srcDate) bits.push(`Chart source date ${srcDate} (not necessarily the date of loss).`);
    if (a.INFORM) bits.push(String(a.INFORM));
    if (estimate) bits.push(`ESTIMATE: NOAA QUASOU ${quasou} (doubtful, unreliable, or reported). Position was not edited.`);
    rows.push({
      id: `awois-${a.OBJECTID}`,
      name,
      lat,
      lon,
      depthM: Number.isFinite(depth) ? depth : null,
      date: '',
      notes: bits.join(' '),
      sourceName: 'NOAA ENC Direct (harbour wrecks)',
      sourceUrl: SOURCE,
      licence: 'US public domain (NOAA)',
      ...(estimate ? { estimate: true } : {}),
    });
  }
  if (rows.length < 5) throw new Error(`only ${rows.length} named wrecks`);
  const tmp = new URL('../data/wrecks-awois.json.tmp', import.meta.url);
  writeFileSync(tmp, `${JSON.stringify(rows, null, 2)}\n`);
  renameSync(tmp, OUT);
  console.log(JSON.stringify({ wrote: rows.length }));
} catch (err) {
  console.error('AWOIS/ENC bake failed; data/wrecks-awois.json left unchanged.', err instanceof Error ? err.message : err);
  try {
    JSON.parse(readFileSync(OUT, 'utf8'));
  } catch {
    console.error('existing file is not valid JSON');
  }
  process.exit(1);
}
