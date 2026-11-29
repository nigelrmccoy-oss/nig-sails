#!/usr/bin/env node
/**
 * World Bank / IMF Global Shipping Traffic Density metadata.
 * Default: dry run, writes nothing.
 * --go records licence, year, and the official zip URL. It does not download
 * the raster (shipdensity_global.zip is about 535 MB) and does not commit it.
 * CC BY 4.0 allows redistribution; the file is omitted because it is huge.
 * There is no XYZ tile template on the catalog page (zip of grids only).
 * A failed --go leaves data/density-meta.json unchanged.
 */
import { writeFileSync, renameSync } from 'node:fs';

const SOURCE = 'https://datacatalog.worldbank.org/search/dataset/0037580/Global-Shipping-Traffic-Density';
const IMF = 'https://www.imf.org/en/Topics/climate-change/ocean-and-climate';
const ZIP = 'https://datacatalogfiles.worldbank.org/ddh-published/0037580/5/DR0045406/shipdensity_global.zip';
const OUT = new URL('../data/density-meta.json', import.meta.url);
const go = process.argv.includes('--go');

console.log(JSON.stringify({
  script: 'bake-density.mjs',
  source: SOURCE,
  out: OUT.pathname,
  go,
  status: go ? 'running' : 'dry-run',
}, null, 2));
if (!go) process.exit(0);

const UA = 'nig-sails/0.1 (nigelrmccoy-oss; research)';

try {
  const res = await fetch(ZIP, { method: 'HEAD', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HEAD ${res.status}`);
  const bytes = Number(res.headers.get('content-length') || 0);
  if (!Number.isFinite(bytes) || bytes < 1_000_000) throw new Error(`unexpected content-length ${bytes}`);
  const meta = {
    status: 'metadata',
    licence: 'Creative Commons Attribution 4.0',
    licenceUrl: 'https://datacatalog.worldbank.org/public-licenses?fragment=cc',
    source: SOURCE,
    imf: IMF,
    year: '2019 dataset published on the catalog; file last-modified checked at bake time',
    recommendedLayer: 'shipdensity_global.zip (all traffic). Sibling zips: commercial, fishing, passenger, oil/gas, leisure.',
    downloadUrl: ZIP,
    bytes,
    tileTemplate: null,
    localPath: 'data/private/shipdensity_global.zip',
    notes: 'CC BY 4.0, so a local copy is allowed, but the global zip is hundreds of megabytes and is not committed. No XYZ/COG tile template is published on the catalog page. Cache a local copy under the 16 GB LRU later; do not put the raster in git. Corridor lines in data/shipping-lanes.json stay ESTIMATE.',
  };
  const tmp = new URL('../data/density-meta.json.tmp', import.meta.url);
  writeFileSync(tmp, `${JSON.stringify(meta, null, 2)}\n`);
  renameSync(tmp, OUT);
  console.log(JSON.stringify({ wrote: true, bytes }));
} catch (err) {
  console.error('Density bake failed; data/density-meta.json left unchanged.', err instanceof Error ? err.message : err);
  process.exit(1);
}
