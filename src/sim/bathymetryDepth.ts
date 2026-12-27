/**
 * Global & harbour bathymetry depth engine for nig-sails.
 * Provides fast deterministic depth sampling for the Great Lakes, 20+ major
 * harbour channels, continental shelves, ocean basins, and deep trenches,
 * plus optional async live bathymetry refinement and UKC alarm helpers.
 */

export type DepthSource = 'harbour-chart' | 'great-lakes' | 'basin-model' | 'live-gebco';

export type SeabedType = 'mud' | 'sand' | 'rock' | 'abyssal-ooze' | 'channel';

export type DepthSample = {
  depthM: number;
  region: string;
  source: DepthSource;
  seabedType: SeabedType;
  isLand: boolean;
};

export type DepthAlarmLevel = 'safe' | 'caution' | 'shallow' | 'grounding';

export type DepthAlarmState = {
  level: DepthAlarmLevel;
  ukcM: number;
  waterDepthM: number;
  message: string;
};

export type SeamarkLayerDescriptor = {
  id: string;
  url: string;
  credit: string;
  minimumLevel: number;
  maximumLevel: number;
};

type HarbourZone = {
  name: string;
  lat: number;
  lon: number;
  radiusDeg: number;
  minDepthM: number;
  maxDepthM: number;
  seabedType: SeabedType;
};

const HARBOUR_ZONES: readonly HarbourZone[] = [
  { name: 'Halifax Harbour', lat: 44.64, lon: -63.57, radiusDeg: 0.16, minDepthM: 15, maxDepthM: 25, seabedType: 'channel' },
  { name: 'New York Upper Bay & Ambrose Channel', lat: 40.58, lon: -74.03, radiusDeg: 0.22, minDepthM: 14, maxDepthM: 16, seabedType: 'channel' },
  { name: 'Southampton Water & Solent', lat: 50.84, lon: -1.35, radiusDeg: 0.22, minDepthM: 13, maxDepthM: 18, seabedType: 'channel' },
  { name: 'Cherbourg Roads', lat: 49.66, lon: -1.62, radiusDeg: 0.15, minDepthM: 14, maxDepthM: 20, seabedType: 'sand' },
  { name: 'Norfolk / Hampton Roads', lat: 36.96, lon: -76.33, radiusDeg: 0.20, minDepthM: 15, maxDepthM: 17, seabedType: 'channel' },
  { name: 'Pearl Harbor Approaches', lat: 21.33, lon: -157.97, radiusDeg: 0.12, minDepthM: 13, maxDepthM: 16, seabedType: 'channel' },
  { name: 'Strait of Gibraltar', lat: 35.97, lon: -5.55, radiusDeg: 0.45, minDepthM: 300, maxDepthM: 900, seabedType: 'rock' },
  { name: 'Suez Canal North Approaches', lat: 31.28, lon: 32.32, radiusDeg: 0.20, minDepthM: 22, maxDepthM: 26, seabedType: 'channel' },
  { name: 'Suez Canal South Approaches', lat: 29.92, lon: 32.55, radiusDeg: 0.20, minDepthM: 22, maxDepthM: 26, seabedType: 'channel' },
  { name: 'Panama Canal Atlantic Approaches', lat: 9.38, lon: -79.92, radiusDeg: 0.18, minDepthM: 15, maxDepthM: 20, seabedType: 'channel' },
  { name: 'Panama Canal Pacific Approaches', lat: 8.91, lon: -79.55, radiusDeg: 0.18, minDepthM: 15, maxDepthM: 20, seabedType: 'channel' },
  { name: 'Singapore Strait', lat: 1.22, lon: 103.85, radiusDeg: 0.35, minDepthM: 22, maxDepthM: 60, seabedType: 'channel' },
  { name: 'Tokyo Bay', lat: 35.42, lon: 139.82, radiusDeg: 0.28, minDepthM: 18, maxDepthM: 45, seabedType: 'mud' },
  { name: 'Sydney Harbour (Port Jackson)', lat: -33.84, lon: 151.25, radiusDeg: 0.14, minDepthM: 15, maxDepthM: 28, seabedType: 'sand' },
  { name: "St. John's NL Narrows", lat: 47.565, lon: -52.69, radiusDeg: 0.10, minDepthM: 12, maxDepthM: 18, seabedType: 'rock' },
  { name: 'Vancouver Burrard Inlet', lat: 49.30, lon: -123.13, radiusDeg: 0.18, minDepthM: 15, maxDepthM: 35, seabedType: 'mud' },
  { name: 'Duluth-Superior Channel', lat: 46.78, lon: -92.09, radiusDeg: 0.14, minDepthM: 9, maxDepthM: 12, seabedType: 'channel' },
  { name: 'Soo Locks / St. Marys Approaches', lat: 46.50, lon: -84.35, radiusDeg: 0.16, minDepthM: 9, maxDepthM: 11, seabedType: 'channel' },
  { name: 'Rotterdam / Europort Approaches', lat: 51.98, lon: 4.02, radiusDeg: 0.20, minDepthM: 20, maxDepthM: 24, seabedType: 'channel' },
  { name: 'Hong Kong Victoria Harbour', lat: 22.29, lon: 114.17, radiusDeg: 0.16, minDepthM: 15, maxDepthM: 24, seabedType: 'mud' },
  { name: 'San Francisco Bay / Golden Gate', lat: 37.81, lon: -122.48, radiusDeg: 0.18, minDepthM: 16, maxDepthM: 35, seabedType: 'sand' },
  { name: 'Brest Roads', lat: 48.35, lon: -4.52, radiusDeg: 0.16, minDepthM: 16, maxDepthM: 28, seabedType: 'rock' },
  { name: 'Kiel Fjord Approaches', lat: 54.37, lon: 10.20, radiusDeg: 0.16, minDepthM: 14, maxDepthM: 20, seabedType: 'sand' },
];

/** Deterministic smooth seabed micro-relief in [-1, 1]. */
function seabedNoise(lat: number, lon: number): number {
  const a = Math.sin(lat * 17.31 + lon * 11.73) * 0.5;
  const b = Math.cos(lat * 31.17 - lon * 23.41) * 0.3;
  const c = Math.sin((lat + lon) * 53.9) * 0.2;
  return a + b + c;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function normLon(lon: number): number {
  let l = ((lon + 180) % 360 + 360) % 360 - 180;
  if (l === -180 && lon > 0) l = 180;
  return l;
}

function degDist(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const cosLat = Math.cos(((lat1 + lat2) * 0.5 * Math.PI) / 180);
  const dLat = lat1 - lat2;
  const dLon = (lon1 - lon2) * Math.max(0.2, cosLat);
  return Math.hypot(dLat, dLon);
}

/** Sample Great Lakes bathymetry if point falls within one of the 5 lakes. */
function sampleGreatLakes(lat: number, lon: number): DepthSample | null {
  // Whitefish Bay (SE Lake Superior)
  if (lat >= 46.48 && lat <= 46.92 && lon >= -85.15 && lon <= -84.60) {
    const t = clamp((lat - 46.48) / (46.92 - 46.48), 0, 1);
    const depth = 22 + t * 65 + seabedNoise(lat, lon) * 6;
    return {
      depthM: Math.round(clamp(depth, 20, 90) * 10) / 10,
      region: 'Lake Superior — Whitefish Bay',
      source: 'great-lakes',
      seabedType: 'sand',
      isLand: false,
    };
  }

  // Lake Superior: 46.45..49.0°N, -92.1..-84.35°W (mean 147 m, max 406 m)
  if (lat >= 46.45 && lat <= 49.0 && lon >= -92.1 && lon <= -84.35) {
    // Fitzgerald site near 46.99°N, -85.11°W sits at ~162 m
    const dFitz = degDist(lat, lon, 46.99, -85.11);
    if (dFitz < 0.25) {
      const depth = 162 + seabedNoise(lat, lon) * 8;
      return {
        depthM: Math.round(depth * 10) / 10,
        region: 'Lake Superior — Whitefish Point Deep',
        source: 'great-lakes',
        seabedType: 'mud',
        isLand: false,
      };
    }
    // Deep eastern trough near 47.7°N, -86.9°W (max 406 m)
    const dDeep = degDist(lat, lon, 47.7, -86.9);
    const dCenter = Math.hypot((lat - 47.75) / 1.15, (lon - -87.8) / 3.6);
    if (dCenter <= 1.05) {
      const edgeFade = clamp(1 - dCenter * 0.78, 0.12, 1);
      const troughBonus = Math.exp(-(dDeep * dDeep) / 0.8) * 185;
      const base = 185 * edgeFade + troughBonus + seabedNoise(lat, lon) * 12;
      return {
        depthM: Math.round(clamp(base, 18, 406) * 10) / 10,
        region: 'Lake Superior',
        source: 'great-lakes',
        seabedType: 'rock',
        isLand: false,
      };
    }
  }

  // Lake Huron: 43.0..46.3°N, -84.5..-79.8°W (mean 59 m, max 229 m)
  if (lat >= 43.0 && lat <= 46.3 && lon >= -84.5 && lon <= -79.8) {
    const dCenter = Math.hypot((lat - 44.7) / 1.6, (lon - -82.3) / 1.8);
    if (dCenter <= 1.05) {
      const dDeep = degDist(lat, lon, 45.2, -82.0);
      const edgeFade = clamp(1 - dCenter * 0.72, 0.15, 1);
      const depth = 82 * edgeFade + Math.exp(-(dDeep * dDeep) / 0.55) * 140 + seabedNoise(lat, lon) * 7;
      return {
        depthM: Math.round(clamp(depth, 12, 229) * 10) / 10,
        region: 'Lake Huron',
        source: 'great-lakes',
        seabedType: 'sand',
        isLand: false,
      };
    }
  }

  // Lake Michigan: 41.6..46.1°N, -88.0..-84.8°W (mean 85 m, max 281 m)
  if (lat >= 41.6 && lat <= 46.1 && lon >= -88.0 && lon <= -84.8) {
    const dCenter = Math.hypot((lat - 43.9) / 2.2, (lon - -86.6) / 1.15);
    if (dCenter <= 1.05) {
      const dDeep = degDist(lat, lon, 44.5, -86.6);
      const edgeFade = clamp(1 - dCenter * 0.75, 0.12, 1);
      const depth = 110 * edgeFade + Math.exp(-(dDeep * dDeep) / 0.6) * 165 + seabedNoise(lat, lon) * 9;
      return {
        depthM: Math.round(clamp(depth, 10, 281) * 10) / 10,
        region: 'Lake Michigan',
        source: 'great-lakes',
        seabedType: 'sand',
        isLand: false,
      };
    }
  }

  // Lake Erie: 41.35..42.95°N, -83.5..-78.85°W (shallow! mean 19 m, max 64 m)
  if (lat >= 41.35 && lat <= 42.95 && lon >= -83.5 && lon <= -78.85) {
    const dCenter = Math.hypot((lat - 42.15) / 0.72, (lon - -81.2) / 2.15);
    if (dCenter <= 1.08) {
      // Western basin ~9 m, central ~20 m, eastern deep ~55–64 m
      const eastFrac = clamp((lon - -83.3) / (-79.0 - -83.3), 0, 1);
      const eastDeep = Math.exp(-Math.pow(degDist(lat, lon, 42.55, -79.85), 2) / 0.18) * 36;
      const base = 9 + eastFrac * 18 + eastDeep + seabedNoise(lat, lon) * 2.2;
      return {
        depthM: Math.round(clamp(base, 6, 64) * 10) / 10,
        region: 'Lake Erie',
        source: 'great-lakes',
        seabedType: 'mud',
        isLand: false,
      };
    }
  }

  // Lake Ontario: 43.15..44.3°N, -79.85..-76.0°W (mean 86 m, max 244 m)
  if (lat >= 43.15 && lat <= 44.3 && lon >= -79.85 && lon <= -76.0) {
    const dCenter = Math.hypot((lat - 43.68) / 0.52, (lon - -77.9) / 1.85);
    if (dCenter <= 1.05) {
      const dDeep = degDist(lat, lon, 43.55, -76.9);
      const edgeFade = clamp(1 - dCenter * 0.75, 0.15, 1);
      const depth = 105 * edgeFade + Math.exp(-(dDeep * dDeep) / 0.3) * 135 + seabedNoise(lat, lon) * 7;
      return {
        depthM: Math.round(clamp(depth, 10, 244) * 10) / 10,
        region: 'Lake Ontario',
        source: 'great-lakes',
        seabedType: 'mud',
        isLand: false,
      };
    }
  }

  return null;
}

type LandBox = { name: string; minLat: number; maxLat: number; minLon: number; maxLon: number };

/** Coarse continental interior boxes for land/shoal detection (outside Great Lakes & harbours). */
const CONTINENT_INTERIORS: readonly LandBox[] = [
  { name: 'North America Interior', minLat: 31, maxLat: 62, minLon: -120, maxLon: -84 },
  { name: 'North America East Inland', minLat: 34, maxLat: 41, minLon: -84, maxLon: -78 },
  { name: 'Canadian Shield', minLat: 49.5, maxLat: 60, minLon: -115, maxLon: -68 },
  { name: 'South America Interior', minLat: -32, maxLat: 6, minLon: -72, maxLon: -42 },
  { name: 'Europe Inland', minLat: 46, maxLat: 53, minLon: 6, maxLon: 38 },
  { name: 'Eurasia Interior', minLat: 36, maxLat: 66, minLon: 40, maxLon: 120 },
  { name: 'Africa Interior', minLat: -26, maxLat: 30, minLon: -8, maxLon: 36 },
  { name: 'Australia Interior', minLat: -31, maxLat: -16, minLon: 118, maxLon: 148 },
  { name: 'Greenland Interior', minLat: 63, maxLat: 80, minLon: -50, maxLon: -26 },
  { name: 'Antarctica', minLat: -90, maxLat: -70, minLon: -180, maxLon: 180 },
];

function checkContinentalInterior(lat: number, lon: number): string | null {
  for (const box of CONTINENT_INTERIORS) {
    if (lat >= box.minLat && lat <= box.maxLat && lon >= box.minLon && lon <= box.maxLon) {
      return box.name;
    }
  }
  return null;
}

/**
 * Sample deterministic global & harbour bathymetry at (lat, lon).
 * Positive depthM = water depth below chart datum in meters.
 */
export function sampleDepthM(lat: number, lon: number): DepthSample {
  const cLat = clamp(lat, -90, 90);
  const cLon = normLon(lon);

  // 1. Major harbour channels & approaches (highest priority)
  for (const h of HARBOUR_ZONES) {
    const d = degDist(cLat, cLon, h.lat, h.lon);
    if (d <= h.radiusDeg) {
      const frac = clamp(d / h.radiusDeg, 0, 1);
      // Center of channel is near maxDepthM, outer edges shoal slightly toward minDepthM
      const span = h.maxDepthM - h.minDepthM;
      const depth = h.maxDepthM - frac * span * 0.75 + seabedNoise(cLat, cLon) * Math.min(2.5, span * 0.15);
      return {
        depthM: Math.round(clamp(depth, h.minDepthM, h.maxDepthM) * 10) / 10,
        region: h.name,
        source: 'harbour-chart',
        seabedType: h.seabedType,
        isLand: false,
      };
    }
  }

  // 2. Great Lakes
  const gl = sampleGreatLakes(cLat, cLon);
  if (gl) return gl;

  // 3. Inland continental landmass check
  const landName = checkContinentalInterior(cLat, cLon);
  if (landName) {
    return {
      depthM: 0,
      region: landName,
      source: 'basin-model',
      seabedType: 'rock',
      isLand: true,
    };
  }

  // 4. Special shelves, marginal seas, and deep ocean trenches
  // English Channel corridor (48.8..51.1°N, -5.5..1.8°E)
  if (cLat >= 48.8 && cLat <= 51.1 && cLon >= -5.5 && cLon <= 1.8) {
    const westFrac = clamp((-cLon + 1.8) / 7.3, 0, 1);
    const depth = 38 + westFrac * 58 + seabedNoise(cLat, cLon) * 6;
    return {
      depthM: Math.round(clamp(depth, 35, 100) * 10) / 10,
      region: 'English Channel',
      source: 'harbour-chart',
      seabedType: 'sand',
      isLand: false,
    };
  }

  // North Sea (51.1..60.5°N, -2.5..8.5°E)
  if (cLat >= 51.1 && cLat <= 60.5 && cLon >= -2.5 && cLon <= 8.5) {
    const northFrac = clamp((cLat - 51.1) / 9.4, 0, 1);
    const depth = 35 + northFrac * 60 + seabedNoise(cLat, cLon) * 8;
    return {
      depthM: Math.round(clamp(depth, 28, 120) * 10) / 10,
      region: 'North Sea',
      source: 'basin-model',
      seabedType: 'sand',
      isLand: false,
    };
  }

  // Titanic Wreck Site & steep Grand Banks continental slope (41.73°N, -49.95°W -> ~3,800 m)
  const dTitanic = degDist(cLat, cLon, 41.73, -49.95);
  if (dTitanic < 0.8) {
    const depth = 3800 + (cLat - 41.73) * -280 + seabedNoise(cLat, cLon) * 45;
    return {
      depthM: Math.round(clamp(depth, 3400, 4150)),
      region: 'North Atlantic — Titanic Wreck Site',
      source: 'basin-model',
      seabedType: 'abyssal-ooze',
      isLand: false,
    };
  }

  // Grand Banks of Newfoundland shallow shelf (43.0..48.2°N, -54.5..-48.8°W -> 45–120 m)
  if (cLat >= 43.0 && cLat <= 48.2 && cLon >= -54.5 && cLon <= -48.8) {
    const edgeDist = Math.min(cLat - 43.0, -48.8 - cLon);
    const shelfDepth = edgeDist < 0.4 ? 110 + (0.4 - edgeDist) * 20 : 62 + seabedNoise(cLat, cLon) * 18;
    return {
      depthM: Math.round(clamp(shelfDepth, 45, 120) * 10) / 10,
      region: 'Grand Banks of Newfoundland',
      source: 'basin-model',
      seabedType: 'sand',
      isLand: false,
    };
  }

  // Mariana Trench (Challenger Deep ~11.37°N, 142.59°E -> ~10,920 m)
  const dMariana = degDist(cLat, cLon, 11.37, 142.59);
  if (dMariana < 3.5) {
    const trenchDepth = 5400 + Math.exp(-(dMariana * dMariana) / 1.4) * 5520 + seabedNoise(cLat, cLon) * 80;
    return {
      depthM: Math.round(clamp(trenchDepth, 5200, 10935)),
      region: 'Mariana Trench',
      source: 'basin-model',
      seabedType: 'abyssal-ooze',
      isLand: false,
    };
  }

  // Puerto Rico Trench (~19.7°N, -66.5°W -> ~8,380 m)
  const dPR = degDist(cLat, cLon, 19.7, -66.5);
  if (dPR < 2.8) {
    const trenchDepth = 4800 + Math.exp(-(dPR * dPR) / 1.2) * 3580 + seabedNoise(cLat, cLon) * 70;
    return {
      depthM: Math.round(clamp(trenchDepth, 4600, 8400)),
      region: 'Puerto Rico Trench',
      source: 'basin-model',
      seabedType: 'abyssal-ooze',
      isLand: false,
    };
  }

  // Tonga Trench (~-23.2°S, -174.7°W -> ~10,800 m)
  const dTonga = degDist(cLat, cLon, -23.2, -174.7);
  if (dTonga < 3.0) {
    const trenchDepth = 5200 + Math.exp(-(dTonga * dTonga) / 1.3) * 5600 + seabedNoise(cLat, cLon) * 80;
    return {
      depthM: Math.round(clamp(trenchDepth, 5000, 10820)),
      region: 'Tonga Trench',
      source: 'basin-model',
      seabedType: 'abyssal-ooze',
      isLand: false,
    };
  }

  // Mediterranean Sea
  if (cLat >= 30.5 && cLat <= 45.5 && cLon >= -5.2 && cLon <= 36.0) {
    const depth = 2150 + seabedNoise(cLat, cLon) * 550;
    return {
      depthM: Math.round(clamp(depth, 450, 3800)),
      region: 'Mediterranean Sea',
      source: 'basin-model',
      seabedType: 'mud',
      isLand: false,
    };
  }

  // Arctic Ocean
  if (cLat >= 68) {
    const depth = 2400 + seabedNoise(cLat, cLon) * 700;
    return {
      depthM: Math.round(clamp(depth, 250, 4200)),
      region: 'Arctic Ocean',
      source: 'basin-model',
      seabedType: 'abyssal-ooze',
      isLand: false,
    };
  }

  // Southern Ocean
  if (cLat <= -55) {
    const depth = 3900 + seabedNoise(cLat, cLon) * 600;
    return {
      depthM: Math.round(clamp(depth, 1200, 5200)),
      region: 'Southern Ocean',
      source: 'basin-model',
      seabedType: 'abyssal-ooze',
      isLand: false,
    };
  }

  // Atlantic Ocean (-75..20°E) with Mid-Atlantic Ridge (~2,200–2,800 m)
  if (cLon >= -80 && cLon <= 20) {
    const ridgeLon = cLat >= 0 ? -30 - Math.sin((cLat * Math.PI) / 90) * 8 : -14;
    const dRidge = Math.abs(cLon - ridgeLon);
    if (dRidge < 5.0 && cLat > -50 && cLat < 60) {
      const ridgeDepth = 2350 + (dRidge / 5.0) * 550 + seabedNoise(cLat, cLon) * 180;
      return {
        depthM: Math.round(clamp(ridgeDepth, 2100, 2950)),
        region: 'Mid-Atlantic Ridge',
        source: 'basin-model',
        seabedType: 'rock',
        isLand: false,
      };
    }
    const base = cLat >= 0 ? 4450 : 4200;
    const depth = base + seabedNoise(cLat, cLon) * 520;
    return {
      depthM: Math.round(clamp(depth, 2600, 5400)),
      region: cLat >= 0 ? 'North Atlantic Abyssal Plain' : 'South Atlantic Basin',
      source: 'basin-model',
      seabedType: 'abyssal-ooze',
      isLand: false,
    };
  }

  // Indian Ocean (20..120°E, lat <= 30)
  if (cLon > 20 && cLon <= 120 && cLat <= 30) {
    const depth = 4150 + seabedNoise(cLat, cLon) * 500;
    return {
      depthM: Math.round(clamp(depth, 1800, 5300)),
      region: 'Indian Ocean Basin',
      source: 'basin-model',
      seabedType: 'abyssal-ooze',
      isLand: false,
    };
  }

  // Pacific Ocean (default open ocean)
  const depth = 4650 + seabedNoise(cLat, cLon) * 620;
  return {
    depthM: Math.round(clamp(depth, 2200, 5800)),
    region: cLat >= 0 ? 'North Pacific Basin' : 'South Pacific Basin',
    source: 'basin-model',
    seabedType: 'abyssal-ooze',
    isLand: false,
  };
}

const liveBathyCache = new Map<string, DepthSample>();

/**
 * Optional async bathymetry refinement using GEBCO/Open-Elevation or a supplied fetcher,
 * with in-memory 0.05° grid cache and graceful fallback to sampleDepthM().
 */
export async function fetchLiveBathymetryDepthM(
  lat: number,
  lon: number,
  opts?: { timeoutMs?: number; fetcher?: typeof fetch }
): Promise<DepthSample> {
  const cLat = clamp(lat, -90, 90);
  const cLon = normLon(lon);
  const key = `${Math.round(cLat * 20) / 20},${Math.round(cLon * 20) / 20}`;
  const cached = liveBathyCache.get(key);
  if (cached) return cached;

  const baseline = sampleDepthM(cLat, cLon);
  // Keep harbour charts and Great Lakes local high-res model authoritative
  if (baseline.source === 'harbour-chart' || baseline.source === 'great-lakes') {
    liveBathyCache.set(key, baseline);
    return baseline;
  }

  const doFetch = opts?.fetcher ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!doFetch) {
    liveBathyCache.set(key, baseline);
    return baseline;
  }

  const timeoutMs = opts?.timeoutMs ?? 3500;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : undefined;

  try {
    const url = `https://api.open-elevation.com/api/v1/lookup?locations=${cLat.toFixed(4)},${cLon.toFixed(4)}`;
    const res = await doFetch(url, { signal: controller?.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { results?: { elevation?: number }[] };
    const elev = json?.results?.[0]?.elevation;
    if (typeof elev === 'number' && Number.isFinite(elev)) {
      const refined: DepthSample = elev >= 0
        ? { depthM: 0, region: baseline.region, source: 'live-gebco', seabedType: 'rock', isLand: true }
        : {
            depthM: Math.round(-elev * 10) / 10,
            region: baseline.region,
            source: 'live-gebco',
            seabedType: -elev > 2000 ? 'abyssal-ooze' : 'sand',
            isLand: false,
          };
      liveBathyCache.set(key, refined);
      return refined;
    }
  } catch {
    // Graceful offline / timeout fallback to deterministic model
  } finally {
    if (timer) clearTimeout(timer);
  }

  liveBathyCache.set(key, baseline);
  return baseline;
}

export function clearLiveBathymetryCache(): void {
  liveBathyCache.clear();
}

/**
 * Compute Under-Keel Clearance (UKC) in meters.
 * For submarines, subDepthM > 0 lowers the keel below the surface by subDepthM.
 */
export function underKeelClearance(waterDepthM: number, draftM: number, subDepthM = 0): number {
  const effectiveKeelDepth = Math.max(0, draftM) + Math.max(0, subDepthM);
  return Math.round((waterDepthM - effectiveKeelDepth) * 100) / 100;
}

/** Classify Under-Keel Clearance into bridge echo-sounder alarm states. */
export function depthAlarmState(ukcM: number, waterDepthM: number): DepthAlarmState {
  if (waterDepthM <= 0 || ukcM <= 0) {
    return {
      level: 'grounding',
      ukcM,
      waterDepthM,
      message: 'GROUNDING — Keel contact with seabed! Stop engines.',
    };
  }
  if (ukcM < 2.0) {
    return {
      level: 'shallow',
      ukcM,
      waterDepthM,
      message: `CRITICAL SHALLOW WATER — UKC ${ukcM.toFixed(1)} m`,
    };
  }
  if (ukcM < 5.0) {
    return {
      level: 'caution',
      ukcM,
      waterDepthM,
      message: `SHOAL CAUTION — Reduced UKC (${ukcM.toFixed(1)} m)`,
    };
  }
  return {
    level: 'safe',
    ukcM,
    waterDepthM,
    message: `Clear water — UKC ${ukcM.toFixed(1)} m`,
  };
}

/** OpenSeaMap seamark XYZ tile layer descriptor for harbour buoyage & beacons. */
export function openSeaMapSeamarkLayer(): SeamarkLayerDescriptor {
  return {
    id: 'openseamap-seamark',
    url: 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png',
    credit: 'OpenSeaMap contributors (CC BY-SA 2.0)',
    minimumLevel: 4,
    maximumLevel: 18,
  };
}
