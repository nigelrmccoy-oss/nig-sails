/** Open cable layer only. Historic routes are ESTIMATE. No TeleGeography data. */
import type { InfoCard } from './cards.ts';
import cablesJson from '../data/cables.json' with { type: 'json' };
import osmCables from '../data/cables-osm.json' with { type: 'json' };
import emodnetCables from '../data/cables-emodnet.json' with { type: 'json' };
import { fc, type Feature, type FeatureCollection, type LonLat } from './geo.ts';

export type CableRec = {
  id: string;
  name: string;
  year: number;
  endYear?: number | null;
  coords: LonLat[];
  notes: string;
  sourceName: string;
  sourceUrl: string;
  licence: string;
  estimate: boolean;
};

export function allCables(): CableRec[] {
  return cablesJson as CableRec[];
}

function bakedFeatures(doc: { features?: unknown[] }): Feature[] {
  const out: Feature[] = [];
  for (const raw of doc.features || []) {
    const f = raw as Feature;
    if (!f?.geometry || !f.properties) continue;
    out.push(f);
  }
  return out;
}

/** Historic ESTIMATE routes plus OSM and EMODnet features when those files have any. */
export function cablesCollection(year = 2026): FeatureCollection {
  const feats = allCables()
    .filter((c) => c.year <= year && (c.endYear == null || year <= c.endYear))
    .map((c) => ({
      type: 'Feature' as const,
      id: c.id,
      properties: { ...c, kind: 'cable', coords: undefined },
      geometry: { type: 'LineString' as const, coordinates: c.coords },
    }));
  const baked = [
    ...bakedFeatures(osmCables as { features?: unknown[] }),
    ...bakedFeatures(emodnetCables as { features?: unknown[] }),
  ];
  return fc([...(feats as Feature[]), ...baked]);
}

export function cableCard(c: CableRec): InfoCard {
  return {
    id: c.id,
    kind: 'cable',
    name: c.name,
    date: String(c.year),
    summary: c.notes,
    sourceName: c.sourceName,
    sourceUrl: c.sourceUrl,
    licence: c.licence,
    estimate: c.estimate,
  };
}

export function cableCardById(id: string): InfoCard | undefined {
  const c = allCables().find((x) => x.id === id);
  return c ? cableCard(c) : undefined;
}
