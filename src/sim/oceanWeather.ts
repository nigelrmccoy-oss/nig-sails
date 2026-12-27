/**
 * Live Marine Weather (Open-Meteo Marine + Forecast) & 7 Authentic Historic Storm Scenarios
 * for nig-sails.
 */

export type PrecipitationType = 'none' | 'drizzle' | 'rain' | 'heavy-rain' | 'snow' | 'blizzard';

export type WeatherSource = 'live-open-meteo' | 'historic-scenario' | 'climatology-fallback';

export type MarineWeather = {
  windSpeedKt: number;
  windGustKt: number;
  windFromDeg: number;
  waveHeightM: number;
  wavePeriodS: number;
  waveFromDeg: number;
  swellHeightM: number;
  swellPeriodS: number;
  pressureHpa: number;
  airTempC: number;
  seaTempC: number;
  visibilityNm: number;
  precipitation: PrecipitationType;
  cloudCover: number;
  isNight: boolean;
  beaufort: number;
  beaufortLabel: string;
  seaState: number;
  seaStateLabel: string;
  source: WeatherSource;
};

export type IcebergHazard = {
  lat: number;
  lon: number;
  radiusM: number;
  heightM: number;
  name: string;
};

export type StormScenario = {
  id: string;
  name: string;
  date: string;
  region: string;
  recommendedVesselId: string;
  spawnLat: number;
  spawnLon: number;
  spawnHeadingDeg: number;
  weather: MarineWeather;
  gustiness: number;
  visibilityNm: number;
  precipitation: PrecipitationType;
  airTempC: number;
  seaTempC: number;
  icebergs?: IcebergHazard[];
  historicalBrief: string;
};

/** WMO Beaufort Wind Force Scale (0–12) from sustained wind speed in knots. */
export function beaufortFromKnots(kt: number): { force: number; label: string } {
  const v = Math.max(0, kt);
  if (v < 1) return { force: 0, label: 'Calm' };
  if (v < 4) return { force: 1, label: 'Light air' };
  if (v < 7) return { force: 2, label: 'Light breeze' };
  if (v < 11) return { force: 3, label: 'Gentle breeze' };
  if (v < 17) return { force: 4, label: 'Moderate breeze' };
  if (v < 22) return { force: 5, label: 'Fresh breeze' };
  if (v < 28) return { force: 6, label: 'Strong breeze' };
  if (v < 34) return { force: 7, label: 'Near gale' };
  if (v < 41) return { force: 8, label: 'Gale' };
  if (v < 48) return { force: 9, label: 'Strong gale' };
  if (v < 56) return { force: 10, label: 'Storm' };
  if (v < 64) return { force: 11, label: 'Violent storm' };
  return { force: 12, label: 'Hurricane force' };
}

/** Douglas Sea Scale (0–9) from significant wave height in meters. */
export function seaStateFromWaveM(m: number): { state: number; label: string } {
  const h = Math.max(0, m);
  if (h < 0.05) return { state: 0, label: 'Calm (glassy)' };
  if (h < 0.15) return { state: 1, label: 'Calm (rippled)' };
  if (h < 0.5) return { state: 2, label: 'Smooth' };
  if (h < 1.25) return { state: 3, label: 'Slight' };
  if (h < 2.5) return { state: 4, label: 'Moderate' };
  if (h < 4.0) return { state: 5, label: 'Rough' };
  if (h < 6.0) return { state: 6, label: 'Very rough' };
  if (h < 9.0) return { state: 7, label: 'High' };
  if (h < 14.0) return { state: 8, label: 'Very high' };
  return { state: 9, label: 'Phenomenal' };
}

function makeWeather(
  base: Omit<MarineWeather, 'beaufort' | 'beaufortLabel' | 'seaState' | 'seaStateLabel'>
): MarineWeather {
  const bft = beaufortFromKnots(base.windSpeedKt);
  const ss = seaStateFromWaveM(base.waveHeightM);
  return {
    ...base,
    beaufort: bft.force,
    beaufortLabel: bft.label,
    seaState: ss.state,
    seaStateLabel: ss.label,
  };
}

/** 18 authentic icebergs & growlers plotted across Titanic's April 14, 1912 shipping lane. */
const TITANIC_ICE_FIELD: IcebergHazard[] = [
  { lat: 41.7325, lon: -49.9469, radiusM: 58, heightM: 31, name: 'Fatal Berg (23:40 Collision)' },
  { lat: 41.741, lon: -49.922, radiusM: 42, heightM: 22, name: 'Tabular Berg Alpha' },
  { lat: 41.718, lon: -49.935, radiusM: 36, heightM: 18, name: 'Pinnacle Berg Bravo' },
  { lat: 41.755, lon: -49.962, radiusM: 65, heightM: 34, name: 'North Wall Berg Charlie' },
  { lat: 41.706, lon: -49.978, radiusM: 48, heightM: 24, name: 'South Lane Berg Delta' },
  { lat: 41.738, lon: -49.991, radiusM: 30, heightM: 14, name: 'Wedge Berg Echo' },
  { lat: 41.762, lon: -49.908, radiusM: 24, heightM: 9, name: 'Bergy Bit Foxtrot' },
  { lat: 41.724, lon: -49.885, radiusM: 18, heightM: 6, name: 'Growler Golf' },
  { lat: 41.749, lon: -49.874, radiusM: 52, heightM: 27, name: 'Mesaba Warning Berg Hotel' },
  { lat: 41.711, lon: -49.910, radiusM: 22, heightM: 8, name: 'Bergy Bit India' },
  { lat: 41.729, lon: -50.015, radiusM: 70, heightM: 36, name: 'Californian Pack Berg Juliet' },
  { lat: 41.769, lon: -49.942, radiusM: 39, heightM: 19, name: 'Dome Berg Kilo' },
  { lat: 41.698, lon: -49.948, radiusM: 44, heightM: 21, name: 'Spire Berg Lima' },
  { lat: 41.744, lon: -50.032, radiusM: 26, heightM: 11, name: 'Bergy Bit Mike' },
  { lat: 41.719, lon: -50.005, radiusM: 15, heightM: 5, name: 'Growler November' },
  { lat: 41.758, lon: -49.988, radiusM: 33, heightM: 16, name: 'Drydock Berg Oscar' },
  { lat: 41.703, lon: -49.892, radiusM: 20, heightM: 7, name: 'Growler Papa' },
  { lat: 41.735, lon: -49.860, radiusM: 16, heightM: 5, name: 'Growler Quebec' },
];

export const HISTORIC_SCENARIOS: readonly StormScenario[] = [
  {
    id: 'calm-trials',
    name: 'Calm Harbour Trials',
    date: 'Present Day',
    region: 'Halifax Harbour, Nova Scotia',
    recommendedVesselId: 'harbour-tug',
    spawnLat: 44.64,
    spawnLon: -63.57,
    spawnHeadingDeg: 145,
    weather: makeWeather({
      windSpeedKt: 7,
      windGustKt: 10,
      windFromDeg: 245,
      waveHeightM: 0.4,
      wavePeriodS: 4.5,
      waveFromDeg: 230,
      swellHeightM: 0.3,
      swellPeriodS: 7.0,
      pressureHpa: 1018,
      airTempC: 16,
      seaTempC: 12,
      visibilityNm: 12,
      precipitation: 'none',
      cloudCover: 0.25,
      isNight: false,
      source: 'historic-scenario',
    }),
    gustiness: 0.12,
    visibilityNm: 12,
    precipitation: 'none',
    airTempC: 16,
    seaTempC: 12,
    historicalBrief:
      'Ideal sea-trial conditions in Halifax Harbour: light WSW breeze (Beaufort 2), 0.4 m chop, crisp 12 nm visibility, and deep buoyed channels for mastering helm, telegraph, and autopilot.',
  },
  {
    id: 'fitzgerald-1975',
    name: 'Gale of November 1975 (SS Edmund Fitzgerald)',
    date: 'November 10, 1975',
    region: 'Lake Superior / Whitefish Bay',
    recommendedVesselId: 'edmund-fitzgerald',
    spawnLat: 46.99,
    spawnLon: -85.11,
    spawnHeadingDeg: 142,
    weather: makeWeather({
      windSpeedKt: 65,
      windGustKt: 78,
      windFromDeg: 315,
      waveHeightM: 8.5,
      wavePeriodS: 7.8,
      waveFromDeg: 310,
      swellHeightM: 6.5,
      swellPeriodS: 8.2,
      pressureHpa: 978,
      airTempC: 1,
      seaTempC: 6,
      visibilityNm: 0.8,
      precipitation: 'snow',
      cloudCover: 0.98,
      isNight: true,
      source: 'historic-scenario',
    }),
    gustiness: 0.45,
    visibilityNm: 0.8,
    precipitation: 'snow',
    airTempC: 1,
    seaTempC: 6,
    historicalBrief:
      'A 978 hPa November bomb cyclone swept across eastern Lake Superior on Nov 10, 1975, driving hurricane-force NW gusts to 78 kt and steep, short-period 8.5 m freshwater seas with blinding snow squalls as SS Edmund Fitzgerald ran for the lee of Whitefish Bay.',
  },
  {
    id: 'titanic-1912',
    name: 'RMS Titanic Maiden Voyage — Ice Field',
    date: 'April 14, 1912 23:40',
    region: 'Grand Banks, North Atlantic',
    recommendedVesselId: 'rms-titanic',
    spawnLat: 41.73,
    spawnLon: -49.90,
    spawnHeadingDeg: 278,
    weather: makeWeather({
      windSpeedKt: 3,
      windGustKt: 4,
      windFromDeg: 330,
      waveHeightM: 0.1,
      wavePeriodS: 6.0,
      waveFromDeg: 320,
      swellHeightM: 0.1,
      swellPeriodS: 8.0,
      pressureHpa: 1022,
      airTempC: 0,
      seaTempC: -2,
      visibilityNm: 4.5,
      precipitation: 'none',
      cloudCover: 0.05,
      isNight: true,
      source: 'historic-scenario',
    }),
    gustiness: 0.05,
    visibilityNm: 4.5,
    precipitation: 'none',
    airTempC: 0,
    seaTempC: -2,
    icebergs: TITANIC_ICE_FIELD,
    historicalBrief:
      'A bitterly cold, moonless, flat-calm night (Beaufort 1) with -2 °C Labrador Current water and zero swell to break against ice. Eighteen icebergs and growlers lie directly across the westbound mail-steamer track.',
  },
  {
    id: 'perfect-storm-1991',
    name: "The Perfect Storm (Halloween Nor'easter)",
    date: 'October 30, 1991',
    region: 'Sable Island / North Atlantic',
    recommendedVesselId: 'hmcs-halifax',
    spawnLat: 43.2,
    spawnLon: -60.0,
    spawnHeadingDeg: 65,
    weather: makeWeather({
      windSpeedKt: 68,
      windGustKt: 82,
      windFromDeg: 45,
      waveHeightM: 13.5,
      wavePeriodS: 13.0,
      waveFromDeg: 50,
      swellHeightM: 11.0,
      swellPeriodS: 14.5,
      pressureHpa: 972,
      airTempC: 9,
      seaTempC: 11,
      visibilityNm: 1.0,
      precipitation: 'heavy-rain',
      cloudCover: 1.0,
      isNight: false,
      source: 'historic-scenario',
    }),
    gustiness: 0.48,
    visibilityNm: 1.0,
    precipitation: 'heavy-rain',
    airTempC: 9,
    seaTempC: 11,
    historicalBrief:
      'An extratropical cyclone absorbed Hurricane Grace south of Nova Scotia in late October 1991, generating 972 hPa pressure, 68 kt NE gales, and towering 13.5 m seas over the Scotian Shelf.',
  },
  {
    id: 'typhoon-cobra-1944',
    name: "Typhoon Cobra (Halsey's Typhoon)",
    date: 'December 18, 1944',
    region: 'Philippine Sea',
    recommendedVesselId: 'arleigh-burke',
    spawnLat: 14.8,
    spawnLon: 128.5,
    spawnHeadingDeg: 320,
    weather: makeWeather({
      windSpeedKt: 82,
      windGustKt: 95,
      windFromDeg: 95,
      waveHeightM: 17.0,
      wavePeriodS: 14.0,
      waveFromDeg: 100,
      swellHeightM: 14.0,
      swellPeriodS: 15.5,
      pressureHpa: 968,
      airTempC: 25,
      seaTempC: 27,
      visibilityNm: 0.5,
      precipitation: 'heavy-rain',
      cloudCover: 1.0,
      isNight: false,
      source: 'historic-scenario',
    }),
    gustiness: 0.55,
    visibilityNm: 0.5,
    precipitation: 'heavy-rain',
    airTempC: 25,
    seaTempC: 27,
    historicalBrief:
      'Task Force 38 steamed into a compact, ferocious Pacific typhoon east of Luzon on Dec 18, 1944. Gusts hit 95 kt with 17 m cross-seas, creating extreme destroyer roll hazards that capsized three ships.',
  },
  {
    id: 'white-hurricane-1913',
    name: 'Great Storm of 1913 (White Hurricane)',
    date: 'November 9, 1913',
    region: 'Lake Huron',
    recommendedVesselId: 'edmund-fitzgerald',
    spawnLat: 44.6,
    spawnLon: -82.6,
    spawnHeadingDeg: 175,
    weather: makeWeather({
      windSpeedKt: 70,
      windGustKt: 84,
      windFromDeg: 340,
      waveHeightM: 10.5,
      wavePeriodS: 8.5,
      waveFromDeg: 340,
      swellHeightM: 8.0,
      swellPeriodS: 9.0,
      pressureHpa: 970,
      airTempC: -3,
      seaTempC: 5,
      visibilityNm: 0.4,
      precipitation: 'blizzard',
      cloudCover: 1.0,
      isNight: false,
      source: 'historic-scenario',
    }),
    gustiness: 0.50,
    visibilityNm: 0.4,
    precipitation: 'blizzard',
    airTempC: -3,
    seaTempC: 5,
    historicalBrief:
      'The deadliest freshwater storm in Great Lakes history struck Lake Huron on Nov 9, 1913: a 970 hPa blizzard with 70 kt NNW winds, 10.5 m waves, whiteout 0.4 nm visibility, and heavy superstructure icing.',
  },
  {
    id: 'qm2-north-atlantic',
    name: 'North Atlantic Winter Gale (QM2 Crossing)',
    date: 'January Transatlantic Passage',
    region: 'Mid-North Atlantic',
    recommendedVesselId: 'queen-mary-2',
    spawnLat: 49.5,
    spawnLon: -32.0,
    spawnHeadingDeg: 265,
    weather: makeWeather({
      windSpeedKt: 62,
      windGustKt: 74,
      windFromDeg: 270,
      waveHeightM: 12.5,
      wavePeriodS: 14.5,
      waveFromDeg: 275,
      swellHeightM: 10.5,
      swellPeriodS: 16.0,
      pressureHpa: 966,
      airTempC: 5,
      seaTempC: 9,
      visibilityNm: 2.0,
      precipitation: 'rain',
      cloudCover: 0.92,
      isNight: false,
      source: 'historic-scenario',
    }),
    gustiness: 0.38,
    visibilityNm: 2.0,
    precipitation: 'rain',
    airTempC: 5,
    seaTempC: 9,
    historicalBrief:
      'Classic winter North Atlantic depression (966 hPa) along the westbound liner track: 62 kt westerlies and massive 12.5 m long-period ocean swells built for Queen Mary 2.',
  },
];

export function getScenarioById(id: string): StormScenario | undefined {
  return HISTORIC_SCENARIOS.find((s) => s.id === id);
}

/** Smoothly modulate a historic scenario's weather over time and position. */
export function sampleScenarioWeather(
  scenario: StormScenario,
  lat: number,
  lon: number,
  elapsedSec: number
): MarineWeather {
  const base = scenario.weather;
  const g = Math.max(0, Math.min(1, scenario.gustiness));
  const phase1 = Math.sin(elapsedSec * 0.08 + lat * 2.1 + lon * 1.7);
  const phase2 = Math.cos(elapsedSec * 0.031 - lat * 1.3 + lon * 2.9);
  const gustWave = 0.5 + 0.5 * Math.sin(elapsedSec * 0.23 + lon * 5.0);

  const windDelta = base.windSpeedKt * g * 0.22 * (phase1 * 0.65 + phase2 * 0.35);
  const windSpeedKt = Math.max(0, Math.round((base.windSpeedKt + windDelta) * 10) / 10);
  const windGustKt = Math.max(
    windSpeedKt,
    Math.round((base.windGustKt + base.windSpeedKt * g * 0.18 * gustWave) * 10) / 10
  );
  const windFromDeg = ((base.windFromDeg + phase2 * 12 * g) % 360 + 360) % 360;
  const waveHeightM = Math.max(
    0.05,
    Math.round((base.waveHeightM * (1 + g * 0.15 * phase1)) * 100) / 100
  );
  const pressureHpa = Math.round((base.pressureHpa + phase2 * 1.4) * 10) / 10;
  const visFactor = 1 - g * 0.25 * gustWave;
  const visibilityNm = Math.max(0.2, Math.round(base.visibilityNm * visFactor * 10) / 10);

  return makeWeather({
    ...base,
    windSpeedKt,
    windGustKt,
    windFromDeg: Math.round(windFromDeg),
    waveHeightM,
    pressureHpa,
    visibilityNm,
    source: 'historic-scenario',
  });
}

type CacheEntry = { expiresAt: number; weather: MarineWeather };
const liveWeatherCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60_000;

function climatologyFallback(lat: number, lon: number): MarineWeather {
  const absLat = Math.abs(lat);
  // Trade winds ~15 kt, mid-latitude westerlies ~18 kt, doldrums ~8 kt
  const windSpeedKt = absLat < 10 ? 8 : absLat < 30 ? 15 : absLat < 60 ? 19 : 14;
  const windFromDeg = absLat < 30 ? (lat >= 0 ? 60 : 120) : 265;
  const waveHeightM = Math.round((0.4 + windSpeedKt * 0.08) * 10) / 10;
  const seaTempC = Math.round(Math.max(-1.5, 28 - absLat * 0.42) * 10) / 10;
  const airTempC = Math.round((seaTempC - 1.0 + Math.sin(lon * 0.05) * 1.5) * 10) / 10;

  return makeWeather({
    windSpeedKt,
    windGustKt: Math.round(windSpeedKt * 1.25),
    windFromDeg,
    waveHeightM,
    wavePeriodS: 7.5,
    waveFromDeg: windFromDeg,
    swellHeightM: Math.round(waveHeightM * 0.7 * 10) / 10,
    swellPeriodS: 9.5,
    pressureHpa: 1014,
    airTempC,
    seaTempC,
    visibilityNm: 10,
    precipitation: 'none',
    cloudCover: 0.4,
    isNight: false,
    source: 'climatology-fallback',
  });
}

function precipFromWmoCode(code: number | undefined, precipMm: number): PrecipitationType {
  if (typeof code === 'number') {
    if (code >= 71 && code <= 77) return precipMm > 2.5 ? 'blizzard' : 'snow';
    if (code >= 85 && code <= 86) return 'snow';
    if (code >= 51 && code <= 57) return 'drizzle';
    if (code >= 65 || code >= 82 || code >= 95) return 'heavy-rain';
    if (code >= 61 || code >= 80) return 'rain';
  }
  if (precipMm > 5) return 'heavy-rain';
  if (precipMm > 0.5) return 'rain';
  if (precipMm > 0.05) return 'drizzle';
  return 'none';
}

/**
 * Fetch live marine & atmospheric weather from Open-Meteo Marine + Forecast APIs,
 * with 60-second / 0.25°-grid cache, timeout guard, and climatological fallback.
 */
export async function fetchLiveMarineWeather(
  lat: number,
  lon: number,
  opts?: { timeoutMs?: number; fetcher?: typeof fetch; nowMs?: number }
): Promise<MarineWeather> {
  const qLat = Math.round(lat * 4) / 4;
  const qLon = Math.round(lon * 4) / 4;
  const key = `${qLat.toFixed(2)},${qLon.toFixed(2)}`;
  const now = opts?.nowMs ?? Date.now();

  const cached = liveWeatherCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.weather;
  }

  const doFetch = opts?.fetcher ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!doFetch) {
    const fb = climatologyFallback(lat, lon);
    liveWeatherCache.set(key, { expiresAt: now + CACHE_TTL_MS, weather: fb });
    return fb;
  }

  const timeoutMs = opts?.timeoutMs ?? 4500;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : undefined;

  const marineUrl =
    `https://marine-api.open-meteo.com/v1/marine?latitude=${qLat}&longitude=${qLon}` +
    `&current=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_period`;
  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${qLat}&longitude=${qLon}` +
    `&current=temperature_2m,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,precipitation,weather_code,is_day&wind_speed_unit=kn`;

  try {
    const [mRes, fRes] = await Promise.all([
      doFetch(marineUrl, { signal: controller?.signal }).catch(() => null),
      doFetch(forecastUrl, { signal: controller?.signal }).catch(() => null),
    ]);

    const mJson = mRes && mRes.ok ? ((await mRes.json()) as { current?: Record<string, number> }) : null;
    const fJson = fRes && fRes.ok ? ((await fRes.json()) as { current?: Record<string, number> }) : null;

    if (!mJson?.current && !fJson?.current) {
      throw new Error('No Open-Meteo data');
    }

    const fb = climatologyFallback(lat, lon);
    const mc = mJson?.current ?? {};
    const fc = fJson?.current ?? {};

    const windSpeedKt = typeof fc.wind_speed_10m === 'number' ? fc.wind_speed_10m : fb.windSpeedKt;
    const windGustKt = typeof fc.wind_gusts_10m === 'number' ? Math.max(windSpeedKt, fc.wind_gusts_10m) : Math.round(windSpeedKt * 1.25);
    const windFromDeg = typeof fc.wind_direction_10m === 'number' ? fc.wind_direction_10m : fb.windFromDeg;
    const waveHeightM = typeof mc.wave_height === 'number' ? mc.wave_height : Math.max(0.2, windSpeedKt * 0.08);
    const wavePeriodS = typeof mc.wave_period === 'number' ? mc.wave_period : 7.0;
    const waveFromDeg = typeof mc.wave_direction === 'number' ? mc.wave_direction : windFromDeg;
    const swellHeightM = typeof mc.swell_wave_height === 'number' ? mc.swell_wave_height : waveHeightM * 0.65;
    const swellPeriodS = typeof mc.swell_wave_period === 'number' ? mc.swell_wave_period : 9.0;
    const pressureHpa = typeof fc.pressure_msl === 'number' ? fc.pressure_msl : 1013;
    const airTempC = typeof fc.temperature_2m === 'number' ? fc.temperature_2m : fb.airTempC;
    const cloudCover = typeof fc.cloud_cover === 'number' ? Math.max(0, Math.min(1, fc.cloud_cover / 100)) : 0.4;
    const precipMm = typeof fc.precipitation === 'number' ? fc.precipitation : 0;
    const precipitation = precipFromWmoCode(fc.weather_code, precipMm);
    const visibilityNm =
      precipitation === 'blizzard' ? 0.5
        : precipitation === 'heavy-rain' ? 1.5
        : precipitation === 'snow' || precipitation === 'rain' ? 3.5
        : precipitation === 'drizzle' ? 6.0
        : 12.0;
    const isNight = typeof fc.is_day === 'number' ? fc.is_day === 0 : false;

    const weather = makeWeather({
      windSpeedKt: Math.round(windSpeedKt * 10) / 10,
      windGustKt: Math.round(windGustKt * 10) / 10,
      windFromDeg: Math.round(windFromDeg),
      waveHeightM: Math.round(waveHeightM * 100) / 100,
      wavePeriodS: Math.round(wavePeriodS * 10) / 10,
      waveFromDeg: Math.round(waveFromDeg),
      swellHeightM: Math.round(swellHeightM * 100) / 100,
      swellPeriodS: Math.round(swellPeriodS * 10) / 10,
      pressureHpa: Math.round(pressureHpa * 10) / 10,
      airTempC: Math.round(airTempC * 10) / 10,
      seaTempC: fb.seaTempC,
      visibilityNm,
      precipitation,
      cloudCover,
      isNight,
      source: 'live-open-meteo',
    });

    liveWeatherCache.set(key, { expiresAt: now + CACHE_TTL_MS, weather });
    return weather;
  } catch {
    const fb = climatologyFallback(lat, lon);
    liveWeatherCache.set(key, { expiresAt: now + CACHE_TTL_MS, weather: fb });
    return fb;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function clearLiveWeatherCache(): void {
  liveWeatherCache.clear();
}
