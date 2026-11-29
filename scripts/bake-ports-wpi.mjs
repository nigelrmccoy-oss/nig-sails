#!/usr/bin/env node
/**
 * World Port Index bake.
 * Default: print the public source URL and exit 0 without writing data.
 * --go downloads the NGA World Port Index and rewrites data/ports.json.
 *
 * Official page: https://msi.nga.mil/Publications/WPI
 * msi.nga.mil often returns 503. The bytes used here are the same NGA
 * shapefile redistributed as public domain / CC0 on HDX (OCHA ROLAC):
 * https://data.humdata.org/dataset/world-port-index
 *
 * Cap: NGA harbor size "L" (large) only — about 160 ports, not the full
 * 3,600-row index. Raise nothing in git beyond that set. Pass --all-sizes
 * only for a local experiment; it is not the default --go path.
 *
 * On failure the existing data/ports.json is left untouched (never truncated).
 * Never fetches TeleGeography, Street View, or Apple Maps.
 */
import { readFileSync, writeFileSync, renameSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const SOURCE_PAGE = 'https://msi.nga.mil/Publications/WPI';
const DOWNLOAD = 'https://data.humdata.org/dataset/3f976f27-2566-4ea7-b29e-7fc6ebc90aab/resource/060abaf3-8c9f-4df4-b7e3-5335a15c6247/download/world_port_index.zip';
const OUT = new URL('../data/ports.json', import.meta.url);
const go = process.argv.includes('--go');
const allSizes = process.argv.includes('--all-sizes');

console.log(JSON.stringify({
  script: 'bake-ports-wpi.mjs',
  source: SOURCE_PAGE,
  download: DOWNLOAD,
  out: OUT.pathname,
  go,
  cap: allSizes ? 'all' : 'harbor-size-L',
  status: go ? 'running' : 'dry-run',
}, null, 2));

if (!go) process.exit(0);

const UA = 'nig-sails/0.1 (nigelrmccoy-oss; research; +https://github.com/nigelrmccoy-oss/nig-sails)';

function slug(name, country, indexNo) {
  const base = `${name}-${country}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${base || 'port'}-${String(indexNo).replace(/\.0+$/, '')}`;
}

function parseDbf(buf) {
  const nrec = buf.readUInt32LE(4);
  const hlen = buf.readUInt16LE(8);
  const rlen = buf.readUInt16LE(10);
  const fields = [];
  let pos = 32;
  while (pos < hlen - 1 && buf[pos] !== 0x0d) {
    const name = buf.subarray(pos, pos + 11).toString('latin1').replace(/\0.*$/, '');
    const len = buf[pos + 16];
    fields.push({ name, len });
    pos += 32;
  }
  const rows = [];
  for (let i = 0; i < nrec; i++) {
    const rec = buf.subarray(hlen + i * rlen, hlen + (i + 1) * rlen);
    if (rec[0] === 0x2a) continue;
    let off = 1;
    const row = {};
    for (const f of fields) {
      row[f.name] = rec.subarray(off, off + f.len).toString('latin1').trim();
      off += f.len;
    }
    rows.push(row);
  }
  return rows;
}

function parseShpPoints(buf) {
  const pts = [];
  let off = 100;
  while (off + 8 <= buf.length) {
    const contentLen = buf.readInt32BE(off + 4);
    const body = buf.subarray(off + 8, off + 8 + contentLen * 2);
    if (body.length < 20) break;
    const type = body.readInt32LE(0);
    if (type === 1) pts.push({ lon: body.readDoubleLE(4), lat: body.readDoubleLE(12) });
    else pts.push(null);
    off += 8 + contentLen * 2;
  }
  return pts;
}

try {
  const dir = mkdtempSync(join(tmpdir(), 'wpi-'));
  const zip = join(dir, 'wpi.zip');
  execFileSync('curl', ['-fsSL', '--max-time', '120', '-A', UA, '-o', zip, DOWNLOAD], { stdio: 'inherit' });
  execFileSync('unzip', ['-o', '-q', zip, '-d', dir], { stdio: 'inherit' });
  const rows = parseDbf(readFileSync(join(dir, 'WPI.dbf')));
  const pts = parseShpPoints(readFileSync(join(dir, 'WPI.shp')));
  if (rows.length !== pts.length) {
    throw new Error(`DBF/SHP count mismatch ${rows.length} vs ${pts.length}`);
  }
  const ports = [];
  const seen = new Set();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const size = (row.HARBORSIZE || '').trim();
    if (!allSizes && size !== 'L') continue;
    const pt = pts[i];
    if (!pt || !Number.isFinite(pt.lat) || !Number.isFinite(pt.lon)) continue;
    if (Math.abs(pt.lat) > 90 || Math.abs(pt.lon) > 180) continue;
    const name = row.PORT_NAME || `Port ${row.INDEX_NO}`;
    const country = row.COUNTRY || '';
    let id = slug(name, country, row.INDEX_NO);
    while (seen.has(id)) id = `${id}-b`;
    seen.add(id);
    const sizeWord = size === 'L' ? 'large' : size === 'M' ? 'medium' : size === 'S' ? 'small' : size || 'unspecified';
    ports.push({
      id,
      name,
      country,
      lat: Math.round(pt.lat * 1e5) / 1e5,
      lon: Math.round(pt.lon * 1e5) / 1e5,
      notes: `NGA World Port Index harbor size ${sizeWord}. Index ${String(row.INDEX_NO).replace(/\.0+$/, '')}.`,
      sourceName: 'World Port Index (NGA)',
      sourceUrl: SOURCE_PAGE,
      licence: 'US government public data (WPI); HDX lists the shapefile as public domain / CC0',
    });
  }
  if (ports.length < 8) throw new Error(`only ${ports.length} ports parsed`);
  ports.sort((a, b) => a.name.localeCompare(b.name) || a.country.localeCompare(b.country));
  const tmp = new URL('../data/ports.json.tmp', import.meta.url);
  writeFileSync(tmp, `${JSON.stringify(ports, null, 2)}\n`);
  renameSync(tmp, OUT);
  rmSync(dir, { recursive: true, force: true });
  console.log(JSON.stringify({ wrote: ports.length, out: OUT.pathname }));
} catch (err) {
  console.error('WPI bake failed; data/ports.json left unchanged.', err instanceof Error ? err.message : err);
  process.exit(1);
}
