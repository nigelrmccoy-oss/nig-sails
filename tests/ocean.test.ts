import assert from 'node:assert/strict';
import {
  clearLiveBathymetryCache,
  depthAlarmState,
  fetchLiveBathymetryDepthM,
  openSeaMapSeamarkLayer,
  sampleDepthM,
  underKeelClearance,
} from '../src/sim/bathymetryDepth.ts';
import {
  beaufortFromKnots,
  clearLiveWeatherCache,
  fetchLiveMarineWeather,
  getScenarioById,
  HISTORIC_SCENARIOS,
  sampleScenarioWeather,
  seaStateFromWaveM,
} from '../src/sim/oceanWeather.ts';
import {
  atmosphereParamsForWeather,
  kelvinWakeGeometry,
  patchOpacityForAltitude,
  waterColorForDepth,
  whitecapFactor,
} from '../src/sim/waterVisuals.ts';
import {
  buildShipPartsSpec,
  classifyVesselVisual,
  colregsNavLights,
  computeCameraTarget,
} from '../src/sim/shipRenderer.ts';

let passed = 0;
let failed = 0;
const tasks: Promise<void>[] = [];

function check(name: string, fn: () => void | Promise<void>): void {
  const p = Promise.resolve()
    .then(fn)
    .then(() => {
      passed++;
      console.log(`  PASS  ${name}`);
    })
    .catch((err) => {
      failed++;
      console.error(`  FAIL  ${name}: ${err instanceof Error ? err.message : String(err)}`);
    });
  tasks.push(p);
}

// --- Bathymetry: Great Lakes ---
check('Great Lakes: Lake Superior deep > 100 m & Fitzgerald site ~162 m', () => {
  const supDeep = sampleDepthM(47.7, -86.9);
  assert.equal(supDeep.source, 'great-lakes');
  assert.equal(supDeep.isLand, false);
  assert.ok(supDeep.depthM > 250 && supDeep.depthM <= 406, `Expected deep Superior >250m, got ${supDeep.depthM}`);

  const fitz = sampleDepthM(46.99, -85.11);
  assert.equal(fitz.source, 'great-lakes');
  assert.ok(fitz.depthM > 140 && fitz.depthM < 185, `Expected Fitzgerald site ~162m, got ${fitz.depthM}`);

  const whitefish = sampleDepthM(46.75, -84.95);
  assert.ok(whitefish.depthM >= 20 && whitefish.depthM <= 90, `Expected Whitefish Bay 20–90m, got ${whitefish.depthM}`);
});

check('Great Lakes: Lake Erie is shallow (< 65 m), Huron/Michigan/Ontario realistic', () => {
  const erieWest = sampleDepthM(41.8, -82.8);
  assert.equal(erieWest.source, 'great-lakes');
  assert.ok(erieWest.depthM >= 6 && erieWest.depthM <= 25, `Expected shallow western Erie, got ${erieWest.depthM}`);

  const erieEast = sampleDepthM(42.55, -79.85);
  assert.ok(erieEast.depthM <= 64, `Expected eastern Erie <=64m, got ${erieEast.depthM}`);

  const huron = sampleDepthM(44.6, -82.6);
  assert.ok(huron.depthM >= 30 && huron.depthM <= 229, `Expected Huron 30–229m, got ${huron.depthM}`);

  const mich = sampleDepthM(44.5, -86.6);
  assert.ok(mich.depthM >= 100 && mich.depthM <= 281, `Expected Michigan 100–281m, got ${mich.depthM}`);

  const ont = sampleDepthM(43.55, -76.9);
  assert.ok(ont.depthM >= 100 && ont.depthM <= 244, `Expected Ontario 100–244m, got ${ont.depthM}`);
});

// --- Bathymetry: Ocean Basins & Deep Trenches ---
check('Ocean features: Titanic wreck site (~3,800 m) & Grand Banks shelf (45–120 m)', () => {
  const titanic = sampleDepthM(41.73, -49.95);
  assert.equal(titanic.isLand, false);
  assert.ok(titanic.depthM >= 3500 && titanic.depthM <= 4100, `Expected Titanic ~3800m, got ${titanic.depthM}`);

  const grandBanks = sampleDepthM(45.5, -51.5);
  assert.ok(grandBanks.depthM >= 45 && grandBanks.depthM <= 120, `Expected Grand Banks 45–120m, got ${grandBanks.depthM}`);
});

check('Ocean trenches: Mariana Trench (> 9,000 m), Puerto Rico Trench (> 7,000 m), Mid-Atlantic Ridge', () => {
  const mariana = sampleDepthM(11.37, 142.59);
  assert.ok(mariana.depthM > 9000, `Expected Mariana Trench >9000m, got ${mariana.depthM}`);

  const pr = sampleDepthM(19.7, -66.5);
  assert.ok(pr.depthM > 7000, `Expected Puerto Rico Trench >7000m, got ${pr.depthM}`);

  const ridge = sampleDepthM(35.0, -34.5);
  assert.equal(ridge.region, 'Mid-Atlantic Ridge');
  assert.ok(ridge.depthM >= 2100 && ridge.depthM <= 2950, `Expected MAR 2100–2950m, got ${ridge.depthM}`);
});

// --- Bathymetry: Major Harbour Channels ---
check('Harbour channels: Halifax, NY Ambrose, Southampton, Norfolk, Pearl, Gibraltar, Suez, Panama, Singapore, Duluth, Soo', () => {
  const checks: [string, number, number, number, number][] = [
    ['Halifax', 44.64, -63.57, 15, 25],
    ['NY Ambrose', 40.58, -74.03, 14, 16],
    ['Southampton', 50.84, -1.35, 13, 18],
    ['Norfolk', 36.96, -76.33, 15, 17],
    ['Pearl Harbor', 21.33, -157.97, 13, 16],
    ['Gibraltar', 35.97, -5.55, 300, 900],
    ['Suez', 31.28, 32.32, 22, 26],
    ['Panama', 9.38, -79.92, 15, 20],
    ['Singapore', 1.22, 103.85, 22, 60],
    ['Duluth-Superior', 46.78, -92.09, 9, 12],
    ['Soo Locks', 46.50, -84.35, 9, 11],
    ['English Channel', 50.1, -1.5, 35, 100],
  ];
  for (const [label, lat, lon, lo, hi] of checks) {
    const s = sampleDepthM(lat, lon);
    assert.equal(s.source, 'harbour-chart', `${label} should be harbour-chart`);
    assert.ok(s.depthM >= lo && s.depthM <= hi, `${label} depth ${s.depthM}m outside [${lo}, ${hi}]`);
  }
});

check('Land detection & OpenSeaMap seamark descriptor', () => {
  const inland = sampleDepthM(40.0, -100.0);
  assert.equal(inland.isLand, true);
  assert.equal(inland.depthM, 0);

  const seamark = openSeaMapSeamarkLayer();
  assert.equal(seamark.url, 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png');
});

// --- UKC & Alarms ---
check('Under-Keel Clearance & depth alarm states (surface + submarine)', () => {
  assert.equal(underKeelClearance(20, 10, 0), 10);
  assert.equal(underKeelClearance(200, 10, 150), 40);
  assert.equal(underKeelClearance(12, 12.5, 0), -0.5);

  assert.equal(depthAlarmState(10, 20).level, 'safe');
  assert.equal(depthAlarmState(3.5, 14).level, 'caution');
  assert.equal(depthAlarmState(1.2, 11).level, 'shallow');
  assert.equal(depthAlarmState(-0.2, 10).level, 'grounding');
  assert.equal(depthAlarmState(5, 0).level, 'grounding');
});

check('fetchLiveBathymetryDepthM uses mock response, caches, and falls back gracefully', async () => {
  clearLiveBathymetryCache();
  let calls = 0;
  const mockFetcher = (async () => {
    calls++;
    return new Response(JSON.stringify({ results: [{ elevation: -4123.4 }] }), { status: 200 });
  }) as unknown as typeof fetch;

  const r1 = await fetchLiveBathymetryDepthM(30.0, -40.0, { fetcher: mockFetcher });
  assert.equal(r1.source, 'live-gebco');
  assert.equal(r1.depthM, 4123.4);
  const r2 = await fetchLiveBathymetryDepthM(30.0, -40.0, { fetcher: mockFetcher });
  assert.equal(calls, 1, 'Expected cached second call');
  assert.equal(r2.depthM, 4123.4);

  const failFetcher = (async () => {
    throw new Error('offline');
  }) as unknown as typeof fetch;
  const fb = await fetchLiveBathymetryDepthM(25.0, -45.0, { fetcher: failFetcher });
  assert.equal(fb.source, 'basin-model');
  assert.ok(fb.depthM > 2000);
});

// --- Weather: Beaufort, Sea State, Scenarios, Live Fetch ---
check('Beaufort scale (0–12) & Douglas Sea State (0–9)', () => {
  assert.equal(beaufortFromKnots(0.2).force, 0);
  assert.equal(beaufortFromKnots(3).force, 1);
  assert.equal(beaufortFromKnots(6).force, 2);
  assert.equal(beaufortFromKnots(35).force, 8);
  assert.equal(beaufortFromKnots(65).force, 12);

  assert.equal(seaStateFromWaveM(0.0).state, 0);
  assert.equal(seaStateFromWaveM(0.1).state, 1);
  assert.equal(seaStateFromWaveM(0.4).state, 2);
  assert.equal(seaStateFromWaveM(8.5).state, 7);
  assert.equal(seaStateFromWaveM(13.5).state, 8);
  assert.equal(seaStateFromWaveM(17.0).state, 9);
});

check('All 7 historic storm scenarios present & authentic', () => {
  assert.equal(HISTORIC_SCENARIOS.length, 7);
  const expectedIds = [
    'calm-trials',
    'fitzgerald-1975',
    'titanic-1912',
    'perfect-storm-1991',
    'typhoon-cobra-1944',
    'white-hurricane-1913',
    'qm2-north-atlantic',
  ];
  for (const id of expectedIds) {
    const sc = getScenarioById(id);
    assert.ok(sc, `Missing scenario ${id}`);
    assert.ok(sc.historicalBrief.length > 30);
  }

  const titanic = getScenarioById('titanic-1912')!;
  assert.equal(titanic.weather.beaufort, 1);
  assert.equal(titanic.seaTempC, -2);
  assert.equal(titanic.weather.isNight, true);
  assert.equal(titanic.icebergs?.length, 18, 'Titanic 1912 must have 18 icebergs & growlers');

  const fitz = getScenarioById('fitzgerald-1975')!;
  assert.equal(fitz.weather.pressureHpa, 978);
  assert.equal(fitz.weather.waveHeightM, 8.5);
  assert.ok(fitz.weather.windGustKt >= 75);

  const cobra = getScenarioById('typhoon-cobra-1944')!;
  assert.equal(cobra.weather.waveHeightM, 17.0);
  assert.equal(cobra.weather.seaState, 9);
});

check('sampleScenarioWeather modulates storm gusts over time', () => {
  const fitz = getScenarioById('fitzgerald-1975')!;
  const w0 = sampleScenarioWeather(fitz, 46.99, -85.11, 0);
  const w1 = sampleScenarioWeather(fitz, 46.99, -85.11, 25);
  assert.equal(w0.source, 'historic-scenario');
  assert.notEqual(w0.windSpeedKt, w1.windSpeedKt);
  assert.ok(w1.windGustKt >= w1.windSpeedKt);
});

check('fetchLiveMarineWeather parses Open-Meteo JSON, caches, and falls back offline', async () => {
  clearLiveWeatherCache();
  let calls = 0;
  const mockFetcher = (async (input: RequestInfo | URL) => {
    calls++;
    const u = String(input);
    if (u.includes('marine-api')) {
      return new Response(
        JSON.stringify({ current: { wave_height: 2.4, wave_direction: 250, wave_period: 9.2, swell_wave_height: 1.8, swell_wave_period: 11.0 } }),
        { status: 200 }
      );
    }
    return new Response(
      JSON.stringify({ current: { temperature_2m: 14.5, pressure_msl: 1009, wind_speed_10m: 22, wind_direction_10m: 260, wind_gusts_10m: 29, cloud_cover: 75, precipitation: 1.2, weather_code: 61, is_day: 1 } }),
      { status: 200 }
    );
  }) as unknown as typeof fetch;

  const live = await fetchLiveMarineWeather(44.64, -63.57, { fetcher: mockFetcher, nowMs: 1000 });
  assert.equal(live.source, 'live-open-meteo');
  assert.equal(live.windSpeedKt, 22);
  assert.equal(live.waveHeightM, 2.4);
  assert.equal(live.precipitation, 'rain');
  assert.equal(calls, 2);

  // Cached within 60s on same 0.25° cell
  await fetchLiveMarineWeather(44.65, -63.56, { fetcher: mockFetcher, nowMs: 10_000 });
  assert.equal(calls, 2);

  // Offline fallback
  const failFetcher = (async () => {
    throw new Error('offline');
  }) as unknown as typeof fetch;
  const fb = await fetchLiveMarineWeather(10.0, -30.0, { fetcher: failFetcher, nowMs: 1000 });
  assert.equal(fb.source, 'climatology-fallback');
  assert.ok(fb.windSpeedKt > 0 && fb.waveHeightM > 0);
});

// --- Water Visuals Pure Helpers ---
check('WaterVisuals helpers: depth color, whitecaps, altitude fade, Kelvin wake, atmosphere', () => {
  const shallow = waterColorForDepth(10);
  const deep = waterColorForDepth(4000);
  assert.ok(shallow.g > deep.g, 'Shallow water should be greener/turquoise than deep abyss');

  assert.equal(whitecapFactor(1), 0);
  assert.ok(whitecapFactor(10) > 0.8);

  assert.ok(patchOpacityForAltitude(500) > 0.8);
  assert.ok(patchOpacityForAltitude(55_000) > 0 && patchOpacityForAltitude(55_000) < 0.8);
  assert.equal(patchOpacityForAltitude(90_000), 0);

  const stopped = kelvinWakeGeometry(44.64, -63.57, 90, 0.2, 12, 60);
  assert.equal(stopped.portArm.length, 0);

  const moving = kelvinWakeGeometry(44.64, -63.57, 90, 18, 28, 269);
  assert.ok(moving.portArm.length >= 8 && moving.stbdArm.length >= 8 && moving.sternFoam.length >= 5);

  const titanicAtmo = atmosphereParamsForWeather(getScenarioById('titanic-1912')!.weather);
  assert.equal(titanicAtmo.enableLighting, true);
  assert.ok(titanicAtmo.brightnessShift < -0.5);
});

// --- Ship Renderer Pure Helpers ---
check('ShipRenderer helpers: vessel classification, 3D parts silhouettes, COLREGs lights, camera modes', () => {
  assert.equal(classifyVesselVisual('rms-titanic'), 'titanic');
  assert.equal(classifyVesselVisual('queen-mary-2'), 'qm2');
  assert.equal(classifyVesselVisual('uss-gerald-r-ford'), 'carrier');
  assert.equal(classifyVesselVisual('virginia-ssn'), 'submarine');
  assert.equal(classifyVesselVisual('edmund-fitzgerald'), 'laker');
  assert.equal(classifyVesselVisual('harbour-tug'), 'tug');
  assert.equal(classifyVesselVisual('arleigh-burke'), 'destroyer');

  const titanicParts = buildShipPartsSpec('titanic', 269, 28);
  const funnels = titanicParts.filter((p) => p.role === 'funnel' && !p.id.includes('top'));
  assert.equal(funnels.length, 4, 'Titanic must have 4 funnels');

  const carrierParts = buildShipPartsSpec('carrier', 337, 78);
  assert.ok(carrierParts.some((p) => p.id === 'flight-deck'));
  assert.ok(carrierParts.some((p) => p.id === 'island'));

  const subParts = buildShipPartsSpec('submarine', 115, 10.4);
  assert.ok(subParts.some((p) => p.role === 'periscope'));

  const lights = colregsNavLights(269, 28, 12);
  assert.equal(lights.length, 4);
  assert.equal(lights.find((l) => l.id === 'port')?.colorHex, '#ff2a2a');
  assert.equal(lights.find((l) => l.id === 'starboard')?.colorHex, '#22ff55');

  const sampleState = {
    vesselId: 'rms-titanic',
    lat: 41.73,
    lon: -49.9,
    headingDeg: 270,
    pitchDeg: 0,
    rollDeg: 0,
    heaveM: 0,
    subDepthM: 0,
    lengthM: 269,
    beamM: 28,
  };
  const follow = computeCameraTarget(sampleState, 'follow', { yawDeg: 35, pitchDeg: -5, zoomScale: 1.5 });
  assert.equal(follow.headingDeg, 305);
  assert.ok(follow.rangeM > 600);

  const bridge = computeCameraTarget(sampleState, 'bridge', { yawDeg: 0, pitchDeg: 0, zoomScale: 1 });
  assert.equal(bridge.rangeM, 0);

  const chart = computeCameraTarget(sampleState, 'chart', { yawDeg: 0, pitchDeg: 0, zoomScale: 1 });
  assert.equal(chart.pitchDeg, -88);
});

await Promise.all(tasks);
console.log(`\nOcean & Weather tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
