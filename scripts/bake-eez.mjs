#!/usr/bin/env node
/**
 * Marine Regions EEZ.
 * Default: dry run, writes nothing.
 * --go confirms the public WMS layer `eez` and does not download the global
 * polygon extract (it is large). The globe uses the WMS instead.
 * data/eez.geojson is left as the existing FeatureCollection stub.
 * A failed check does not truncate that file.
 */
const SOURCE = 'https://www.marineregions.org/';
const WMS = 'https://geo.vliz.be/geoserver/MarineRegions/wms?service=WMS&request=GetCapabilities';
const OUT = new URL('../data/eez.geojson', import.meta.url);
const go = process.argv.includes('--go');

console.log(JSON.stringify({
  script: 'bake-eez.mjs',
  source: SOURCE,
  wms: 'https://geo.vliz.be/geoserver/MarineRegions/wms',
  layer: 'eez',
  out: OUT.pathname,
  go,
  status: go ? 'running' : 'dry-run',
}, null, 2));
if (!go) process.exit(0);

try {
  const res = await fetch(WMS, {
    headers: { 'User-Agent': 'nig-sails/0.1 (nigelrmccoy-oss; research)' },
    signal: AbortSignal.timeout(40_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  if (!xml.includes('<Name>eez</Name>')) throw new Error('layer eez not in GetCapabilities');
  console.log(JSON.stringify({
    confirmed: 'eez',
    wrote: false,
    note: 'WMS only. Global EEZ polygons are not committed. Not legal advice.',
  }));
} catch (err) {
  console.error('EEZ check failed; data/eez.geojson left unchanged.', err instanceof Error ? err.message : err);
  process.exit(1);
}
