/** Current / weather overlay stubs. Open-Meteo Marine has no key. */
import { fetchMarine, openMeteoMarineUrl, type MarineNow } from './weather.ts';
import { ENDPOINTS } from './endpoints.ts';

export type CurrentSample = {
  lat: number;
  lon: number;
  speedMs?: number;
  dirDeg?: number;
  source: string;
  estimate?: boolean;
};

export function currentSources(): { name: string; url: string }[] {
  return [
    { name: 'Open-Meteo Marine API', url: ENDPOINTS.openMeteoMarine },
    { name: 'OSCAR currents (NASA PO.DAAC)', url: ENDPOINTS.oscarCurrents },
    { name: 'HYCOM', url: ENDPOINTS.hycom },
    { name: 'WaveWatch III', url: ENDPOINTS.wavewatch },
  ];
}

export function sampleUrl(lat: number, lon: number): string {
  return openMeteoMarineUrl(lat, lon);
}

/** Live Open-Meteo sample. No ESTIMATE flag: the numbers came from the API. */
export function sampleFromMarine(lat: number, lon: number, marine: MarineNow): CurrentSample | null {
  if (marine.currentVelocityMs == null && marine.currentDirectionDeg == null) return null;
  return {
    lat,
    lon,
    speedMs: marine.currentVelocityMs,
    dirDeg: marine.currentDirectionDeg,
    source: 'Open-Meteo Marine',
    estimate: false,
  };
}

export { fetchMarine };

/** Five points around a camera fix. Cap so we do not hammer Open-Meteo. */
export function viewSamplePoints(lat: number, lon: number): { lat: number; lon: number }[] {
  const step = 3;
  return [
    { lat, lon },
    { lat: lat + step, lon },
    { lat: lat - step, lon },
    { lat, lon: lon + step },
    { lat, lon: lon - step },
  ].filter((p) => Math.abs(p.lat) <= 80 && Math.abs(p.lon) <= 180);
}

/** Static arrow, not a particle system. Direction is degrees clockwise from north (where the water goes). */
export function arrowSegment(s: CurrentSample): [number, number][] | null {
  if (s.dirDeg == null || !Number.isFinite(s.dirDeg)) return null;
  const rad = (s.dirDeg * Math.PI) / 180;
  const km = 60;
  const dLat = (km / 111) * Math.cos(rad);
  const cosLat = Math.cos((s.lat * Math.PI) / 180) || 1;
  const dLon = (km / (111 * cosLat)) * Math.sin(rad);
  return [[s.lon, s.lat], [s.lon + dLon, s.lat + dLat]];
}

/** Placeholder arrows at well-known current regions (ESTIMATE until live fetch). */
export function demoCurrentArrows(): CurrentSample[] {
  return [
    { lat: 26, lon: -79.8, speedMs: 1.5, dirDeg: 15, source: 'Gulf Stream (ESTIMATE demo arrow)', estimate: true },
    { lat: 35, lon: 140, speedMs: 1.2, dirDeg: 45, source: 'Kuroshio (ESTIMATE demo arrow)', estimate: true },
    { lat: -35, lon: 22, speedMs: 0.8, dirDeg: 70, source: 'Agulhas (ESTIMATE demo arrow)', estimate: true },
  ];
}
