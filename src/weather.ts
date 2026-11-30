import type { InfoCard } from './cards.ts';
import buoysJson from '../data/buoys.json' with { type: 'json' };
import { ENDPOINTS } from './endpoints.ts';
import { fc, type Feature, type FeatureCollection } from './geo.ts';
import { cacheKey, mayPersist } from './map/MapCache.ts';

export type BuoyRec = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  notes: string;
  sourceName: string;
  sourceUrl: string;
  licence: string;
};

export function allBuoys(): BuoyRec[] {
  return buoysJson as BuoyRec[];
}

export function buoysCollection(): FeatureCollection {
  return fc(allBuoys().map((b) => ({
    type: 'Feature',
    id: b.id,
    properties: { ...b, kind: 'buoy' },
    geometry: { type: 'Point', coordinates: [b.lon, b.lat] },
  } as Feature)));
}

export function buoyCard(b: BuoyRec): InfoCard {
  return {
    id: b.id, kind: 'buoy', name: b.name, summary: b.notes, lat: b.lat, lon: b.lon,
    sourceName: b.sourceName, sourceUrl: b.sourceUrl, licence: b.licence,
    extra: { Feed: `${ENDPOINTS.ndbcRealtime}${b.id}.txt` },
  };
}

export function buoyCardById(id: string): InfoCard | undefined {
  const b = allBuoys().find((x) => x.id === id);
  return b ? buoyCard(b) : undefined;
}

const NDBC_MISSING = /^(MM|9999(?:\.0+)?|999(?:\.0+)?|99(?:\.0+)?)$/;

/** Parse an NDBC realtime2 text table. Returns the latest row, skipping missing values. */
export function parseNdbcRealtime(text: string): Record<string, string> | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('##'));
  const headerIdx = lines.findIndex((l) => /\b(WSPD|WVHT|WTMP|PRES)\b/.test(l));
  if (headerIdx < 0) return null;
  const headers = lines[headerIdx].replace(/^#/, '').trim().split(/\s+/);
  const data = lines.slice(headerIdx + 1).filter((l) => /^\d/.test(l));
  const last = data[data.length - 1];
  if (!last) return null;
  const cols = last.trim().split(/\s+/);
  const out: Record<string, string> = {};
  headers.forEach((h, i) => {
    const v = cols[i];
    if (!v || NDBC_MISSING.test(v)) return;
    out[h] = v;
  });
  return Object.keys(out).length ? out : null;
}

/** A few latest fields for a buoy card. Units follow the NDBC realtime2 header. */
export function ndbcCardExtras(row: Record<string, string>): Record<string, string> {
  const extra: Record<string, string> = {};
  if (row.WSPD) extra.Wind = `${row.WSPD} m/s${row.WDIR ? ` from ${row.WDIR}°` : ''}`;
  if (row.GST) extra.Gust = `${row.GST} m/s`;
  if (row.WVHT) extra['Wave height'] = `${row.WVHT} m`;
  if (row.DPD) extra['Dominant period'] = `${row.DPD} s`;
  if (row.PRES) extra.Pressure = `${row.PRES} hPa`;
  if (row.ATMP) extra['Air temp'] = `${row.ATMP} °C`;
  if (row.WTMP) extra['Water temp'] = `${row.WTMP} °C`;
  return extra;
}

export function openMeteoMarineUrl(lat: number, lon: number): string {
  const q = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: 'wave_height,wave_direction,wave_period,ocean_current_velocity,ocean_current_direction',
    wind_speed_unit: 'kn',
  });
  return `${ENDPOINTS.openMeteoMarine}?${q.toString()}`;
}

export type MarineNow = {
  waveHeightM?: number;
  wavePeriodS?: number;
  waveDirectionDeg?: number;
  currentVelocityMs?: number;
  currentDirectionDeg?: number;
};

const marineMem = new Map<string, { t: number; data: MarineNow }>();

function numOrUndef(v: unknown): number | undefined {
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/** Open-Meteo Marine, no key. Cached in memory for 30 minutes when the URL may be persisted. Failures are not cached. */
export async function fetchMarine(lat: number, lon: number): Promise<MarineNow> {
  const url = openMeteoMarineUrl(lat, lon);
  const key = cacheKey('other', url);
  if (mayPersist(url)) {
    const hit = marineMem.get(key);
    if (hit && Date.now() - hit.t < 30 * 60 * 1000) return hit.data;
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const json = await res.json() as { current?: Record<string, unknown> };
  const c = json.current || {};
  const data: MarineNow = {
    waveHeightM: numOrUndef(c.wave_height),
    wavePeriodS: numOrUndef(c.wave_period),
    waveDirectionDeg: numOrUndef(c.wave_direction),
    currentVelocityMs: numOrUndef(c.ocean_current_velocity),
    currentDirectionDeg: numOrUndef(c.ocean_current_direction),
  };
  if (mayPersist(url)) marineMem.set(key, { t: Date.now(), data });
  return data;
}
