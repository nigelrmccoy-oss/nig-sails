#!/usr/bin/env node
/**
 * Research-site bake. Dry run writes nothing.
 * --go --source=noaa queries Wikidata for items whose official website is on
 * oceanexplorer.noaa.gov and that already have coordinates (CC0). Those rows
 * are merged by id. Existing fixture rows are never dropped.
 * A failed query leaves data/research-sites.json unchanged.
 * --source=soi and --source=mbari (or --source=soi-mbari) use the same rule.
 * --source=onc (oceannetworks.ca) and --source=oet (nautiluslive.org) use the same rule.
 */
import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const OUT = new URL('../data/research-sites.json', import.meta.url);
const SPARQL = 'https://query.wikidata.org/sparql';
const go = process.argv.includes('--go');
const sourceArg = (process.argv.find((a) => a.startsWith('--source=')) || '--source=noaa').split('=')[1];

const SOURCES = {
  noaa: {
    host: 'oceanexplorer.noaa.gov',
    org: 'NOAA Ocean Exploration',
    sourceName: 'NOAA Ocean Exploration',
    licence: 'US public domain (NOAA); coordinates are CC0 Wikidata facts',
  },
  soi: {
    host: 'schmidtocean.org',
    org: 'Schmidt Ocean Institute',
    sourceName: 'Schmidt Ocean Institute',
    licence: 'link out; SOI terms; coordinates are CC0 Wikidata facts',
  },
  mbari: {
    host: 'mbari.org',
    org: 'MBARI',
    sourceName: 'MBARI',
    licence: 'link out; MBARI site terms; coordinates are CC0 Wikidata facts',
  },
  onc: {
    host: 'oceannetworks.ca',
    org: 'Ocean Networks Canada',
    sourceName: 'Ocean Networks Canada',
    licence: 'link out; ONC terms; coordinates are CC0 Wikidata facts',
  },
  oet: {
    host: 'nautiluslive.org',
    org: 'Ocean Exploration Trust',
    sourceName: 'Nautilus Live',
    licence: 'link out; OET terms; coordinates are CC0 Wikidata facts',
  },
};

console.log(JSON.stringify({
  script: 'bake-research.mjs',
  source: sourceArg,
  out: OUT.pathname,
  go,
  status: go ? 'running' : 'dry-run',
}, null, 2));
if (!go) process.exit(0);

const names = sourceArg === 'soi-mbari' ? ['soi', 'mbari'] : [sourceArg];
const specs = names.map((name) => SOURCES[name]).filter(Boolean);
if (specs.length !== names.length) {
  console.error(`Unknown --source=${sourceArg}. This step implements: ${Object.keys(SOURCES).join(', ')}, soi-mbari`);
  process.exit(1);
}

function queryFor(host) {
  return `
SELECT ?item ?itemLabel ?lat ?lon ?site WHERE {
  ?item wdt:P856 ?site .
  FILTER(CONTAINS(STR(?site), "${host}"))
  ?item p:P625 ?stmt .
  ?stmt ps:P625 ?coord .
  FILTER NOT EXISTS { ?stmt wikibase:rank wikibase:DeprecatedRank . }
  BIND(geof:latitude(?coord) AS ?lat)
  BIND(geof:longitude(?coord) AS ?lon)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
LIMIT 12
`;
}

function qidOf(uri) {
  const m = String(uri || '').match(/Q\d+$/);
  return m ? m[0] : '';
}

async function fetchBindings(spec) {
  const res = await fetch(SPARQL, {
    method: 'POST',
    headers: {
      'User-Agent': 'nig-sails/0.1 (nigelrmccoy-oss; https://github.com/nigelrmccoy-oss/nig-sails)',
      Accept: 'application/sparql-results+json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: `query=${encodeURIComponent(queryFor(spec.host))}`,
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`${spec.host} HTTP ${res.status}`);
  const json = await res.json();
  return json?.results?.bindings || [];
}

try {
  const prev = JSON.parse(readFileSync(OUT, 'utf8'));
  if (!Array.isArray(prev) || prev.length < 6) throw new Error('fixture missing');
  const ids = new Set(prev.map((r) => r.id));
  const extra = [];
  const failures = [];
  for (const spec of specs) {
    let bindings = [];
    try {
      bindings = await fetchBindings(spec);
    } catch (err) {
      failures.push(`${spec.host}: ${err instanceof Error ? err.message : err}`);
      console.error(failures[failures.length - 1]);
      continue;
    }
    for (const b of bindings) {
      const q = qidOf(b.item?.value);
      const lat = Number(b.lat?.value);
      const lon = Number(b.lon?.value);
      const site = b.site?.value || '';
      const name = b.itemLabel?.value || '';
      if (!q || !name || name === q || !site.startsWith('https://')) continue;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const id = `wd-${q}`;
      if (ids.has(id)) continue;
      ids.add(id);
      extra.push({
        id,
        name,
        org: spec.org,
        lat,
        lon,
        year: '',
        notes: `Coordinate published on Wikidata for an item whose official website is ${spec.host}.`,
        sourceName: spec.sourceName,
        sourceUrl: site,
        licence: spec.licence,
      });
    }
  }
  if (extra.length === 0) {
    if (failures.length === specs.length) throw new Error(failures.join('; '));
    console.log(JSON.stringify({ added: 0, failures, note: 'no new rows; file not rewritten' }));
    process.exit(0);
  }
  const tmp = new URL('../data/research-sites.json.tmp', import.meta.url);
  writeFileSync(tmp, `${JSON.stringify(prev.concat(extra), null, 2)}\n`);
  renameSync(tmp, OUT);
  console.log(JSON.stringify({ added: extra.length, total: prev.length + extra.length }));
} catch (err) {
  console.error('Research bake failed; data/research-sites.json left unchanged.', err instanceof Error ? err.message : err);
  process.exit(1);
}
