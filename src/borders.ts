/** Country borders (Natural Earth) and EEZ (Marine Regions) descriptors. */
import bordersJson from '../data/borders.geojson';
import { ENDPOINTS } from './endpoints.ts';
import type { FeatureCollection } from './geo.ts';

export type VectorSource = {
  id: 'borders' | 'eez';
  label: string;
  url: string;
  infoUrl: string;
  licence: string;
  status: 'stub';
};

export function borderSources(): VectorSource[] {
  return [
    {
      id: 'borders',
      label: 'Natural Earth admin 0 countries (110m)',
      url: ENDPOINTS.naturalEarth50,
      infoUrl: 'https://www.naturalearthdata.com/',
      licence: 'public domain (Natural Earth)',
      status: 'stub',
    },
    {
      id: 'eez',
      label: 'Marine Regions EEZ',
      url: ENDPOINTS.marineRegionsWms,
      infoUrl: ENDPOINTS.marineRegions,
      licence: 'Marine Regions / VLIZ — credit required',
      status: 'stub',
    },
  ];
}

/** Baked Natural Earth polygons. Public domain. Empty until bake-borders.mjs --go. */
export function bordersCollection(): FeatureCollection {
  return bordersJson as unknown as FeatureCollection;
}

/**
 * Marine Regions EEZ polygons as WMS. GetCapabilities name `eez`
 * ("Exclusive Economic Zones (200 NM) v12"). Credit VLIZ. Not legal advice.
 * A global EEZ shapefile is not committed.
 */
export function eezWms(): { url: string; layers: string; credit: string } {
  return {
    url: ENDPOINTS.marineRegionsWms,
    layers: 'eez',
    credit: '© VLIZ / Marine Regions — EEZ boundaries, not legal advice',
  };
}
