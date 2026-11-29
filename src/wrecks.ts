import type { InfoCard } from './cards.ts';
import wrecksJson from '../data/wrecks.json' with { type: 'json' };
import awoisJson from '../data/wrecks-awois.json' with { type: 'json' };
import { fc, type Feature, type FeatureCollection } from './geo.ts';

export type WreckRec = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  depthM: number | null;
  date: string;
  notes: string;
  sourceName: string;
  sourceUrl: string;
  licence: string;
  estimate?: boolean;
};

function usable(w: WreckRec): boolean {
  return !!w
    && !!w.id
    && !!w.sourceUrl
    && w.sourceUrl.startsWith('https://')
    && Number.isFinite(w.lat)
    && Number.isFinite(w.lon)
    && Math.abs(w.lat) <= 90
    && Math.abs(w.lon) <= 180;
}

function normName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Curated wrecks first, then NOAA ENC rows. Same name nearby is kept twice and marked CONFLICT. */
export function allWrecks(): WreckRec[] {
  const curated = (wrecksJson as WreckRec[]).filter(usable);
  const extra: WreckRec[] = [];
  for (const raw of awoisJson as WreckRec[]) {
    if (!usable(raw)) continue;
    const id = raw.id.startsWith('awois-') ? raw.id : `awois-${raw.id}`;
    const near = curated.find((c) =>
      normName(c.name) === normName(raw.name)
      && Math.abs(c.lat - raw.lat) < 0.05
      && Math.abs(c.lon - raw.lon) < 0.05);
    const notes = near
      ? `${raw.notes} CONFLICT: curated record ${near.id} has the same name nearby. Positions were not averaged.`
      : raw.notes;
    extra.push({ ...raw, id, notes });
  }
  return curated.concat(extra);
}

export function wrecksCollection(): FeatureCollection {
  return fc(allWrecks().map((w) => ({
    type: 'Feature',
    id: w.id,
    properties: { ...w, kind: 'wreck' },
    geometry: { type: 'Point', coordinates: [w.lon, w.lat] },
  } as Feature)));
}

export function wreckCard(w: WreckRec): InfoCard {
  return {
    id: w.id,
    kind: 'wreck',
    name: w.name,
    date: w.date,
    depthM: w.depthM,
    summary: w.notes,
    lat: w.lat,
    lon: w.lon,
    sourceName: w.sourceName,
    sourceUrl: w.sourceUrl,
    licence: w.licence,
    estimate: !!w.estimate,
  };
}

export function wreckCardById(id: string): InfoCard | undefined {
  const w = allWrecks().find((x) => x.id === id);
  return w ? wreckCard(w) : undefined;
}
