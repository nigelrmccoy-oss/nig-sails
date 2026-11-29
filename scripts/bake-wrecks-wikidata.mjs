#!/usr/bin/env node
/**
 * Wikidata shipwrecks (CC0 facts).
 * Default: dry run, writes nothing.
 * --go runs one SPARQL query (instance of shipwreck, with coordinates),
 * caps the rows, and merges them into data/wrecks.json.
 * Curated rows are kept. A Wikidata item already cited by sourceUrl is not
 * duplicated. No Wikipedia prose. A failed query leaves the file unchanged.
 */
import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const SOURCE = 'https://query.wikidata.org/sparql';
const OUT = new URL('../data/wrecks.json', import.meta.url);
const go = process.argv.includes('--go');
const LIMIT = 40;

const SPARQL = `
SELECT ?item ?itemLabel ?lat ?lon ?date WHERE {
  ?item wdt:P31 wd:Q852190 .
  ?item p:P625 ?stmt .
  ?stmt ps:P625 ?coord .
  FILTER NOT EXISTS { ?stmt wikibase:rank wikibase:DeprecatedRank . }
  BIND(geof:latitude(?coord) AS ?lat)
  BIND(geof:longitude(?coord) AS ?lon)
  FILTER(BOUND(?lat) && BOUND(?lon))
  OPTIONAL { ?item wdt:P585 ?date . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
LIMIT ${LIMIT}
`;

console.log(JSON.stringify({
  script: 'bake-wrecks-wikidata.mjs',
  source: SOURCE,
  out: OUT.pathname,
  go,
  limit: LIMIT,
  status: go ? 'running' : 'dry-run',
}, null, 2));
if (!go) process.exit(0);

function qidOf(uri) {
  const m = String(uri || '').match(/Q\d+$/);
  return m ? m[0] : '';
}

try {
  const res = await fetch(SOURCE, {
    method: 'POST',
    headers: {
      'User-Agent': 'nig-sails/0.1 (nigelrmccoy-oss; https://github.com/nigelrmccoy-oss/nig-sails)',
      Accept: 'application/sparql-results+json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: `query=${encodeURIComponent(SPARQL)}`,
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const bindings = json?.results?.bindings;
  if (!Array.isArray(bindings) || bindings.length === 0) throw new Error('empty SPARQL result');
  const prev = JSON.parse(readFileSync(OUT, 'utf8'));
  if (!Array.isArray(prev) || prev.length < 15) throw new Error('fixture missing');
  const cited = new Set();
  for (const row of prev) {
    const q = qidOf(row.sourceUrl) || (String(row.sourceName || '').match(/Q\d+/) || [])[0];
    if (q) cited.add(q);
    cited.add(row.id);
  }
  const extra = [];
  for (const b of bindings) {
    const q = qidOf(b.item?.value);
    const lat = Number(b.lat?.value);
    const lon = Number(b.lon?.value);
    if (!q || cited.has(q) || cited.has(`wd-${q}`)) continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const name = b.itemLabel?.value || q;
    if (!name || name === q) continue;
    const date = b.date?.value ? String(b.date.value).slice(0, 10) : '';
    extra.push({
      id: `wd-${q}`,
      name,
      lat,
      lon,
      depthM: null,
      date,
      notes: 'Wikidata item that is an instance of shipwreck, with a coordinate. Short fact only.',
      sourceName: `Wikidata ${q}`,
      sourceUrl: `https://www.wikidata.org/wiki/${q}`,
      licence: 'CC0 (Wikidata facts)',
    });
    cited.add(q);
  }
  const merged = prev.concat(extra);
  const tmp = new URL('../data/wrecks.json.tmp', import.meta.url);
  writeFileSync(tmp, `${JSON.stringify(merged, null, 2)}\n`);
  renameSync(tmp, OUT);
  console.log(JSON.stringify({ kept: prev.length, added: extra.length, total: merged.length }));
} catch (err) {
  console.error('Wikidata bake failed; data/wrecks.json left unchanged.', err instanceof Error ? err.message : err);
  process.exit(1);
}
