import assert from 'node:assert/strict';
import { VESSELS, VESSEL_CLASSES, getVessel, findVessel } from '../src/sim/vessels.ts';
import {
  EOT_ORDER,
  EOT_TARGET_FRAC,
  createPropulsionState,
  stepPropulsion,
} from '../src/sim/propulsion.ts';
import type { EnvironmentSample } from '../src/sim/hydrodynamics.ts';
import { createVesselState, stepVessel } from '../src/sim/hydrodynamics.ts';
import {
  WORLD_HARBOURS,
  angleDiffDeg,
  haversineNm,
  initialBearingDeg,
  crossTrackErrorNm,
  createAutopilotState,
  stepAutopilot,
} from '../src/sim/autopilot.ts';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`ok - ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL - ${name}`, err);
  }
}

const CALM_DEEP: EnvironmentSample = {
  waterDepthM: 3000,
  windSpeedKt: 0,
  windFromDeg: 0,
  currentSpeedKt: 0,
  currentToDeg: 0,
  waveHeightM: 0,
};

// 1. Fleet catalog tests
test('fleet contains 12+ vessels across all 8 required classes', () => {
  assert.ok(VESSELS.length >= 12, `Expected >= 12 vessels, got ${VESSELS.length}`);
  assert.equal(VESSEL_CLASSES.length, 8);
  const coveredClasses = new Set(VESSELS.map((v) => v.vesselClass));
  for (const cls of VESSEL_CLASSES) {
    assert.ok(coveredClasses.has(cls.id), `Missing vessel class: ${cls.id}`);
  }
  const requiredIds = [
    'harbour-launch',
    'coastal-sloop',
    'asd-tug',
    'edmund-fitzgerald',
    'paul-tregurtha',
    'rms-titanic',
    'queen-mary-2',
    'rms-lusitania',
    'arleigh-burke',
    'hmcs-halifax',
    'uss-ford',
    'virginia-ssn',
    'ohio-ssbn',
  ];
  for (const id of requiredIds) {
    const v = getVessel(id);
    assert.equal(v.id, id);
    assert.ok(v.lengthM > 0 && v.beamM > 0 && v.draftM > 0 && v.displacementT > 0);
    assert.ok(v.maxSpeedKt > 0);
  }
  assert.equal(findVessel('nonexistent-boat'), undefined);
  assert.throws(() => getVessel('nonexistent-boat'));
});

test('nuclear vessels have infinite fuel & submarine specs have depth limits', () => {
  for (const id of ['uss-ford', 'virginia-ssn', 'ohio-ssbn']) {
    const v = getVessel(id);
    assert.equal(v.propulsionType, 'nuclear-pwr');
    assert.equal(v.fuelCapacityT, Infinity);
    assert.equal(v.burnRateAtFullTPerHr, 0);
    assert.ok((v.reactorMaxMwt ?? 0) > 100);
  }
  for (const id of ['virginia-ssn', 'ohio-ssbn']) {
    const v = getVessel(id);
    assert.equal(v.isSubmarine, true);
    assert.ok((v.periscopeDepthM ?? 0) >= 15);
    assert.ok((v.testDepthM ?? 0) >= 200);
    assert.ok((v.crushDepthM ?? 0) > (v.testDepthM ?? 0));
    assert.ok((v.submergedMaxSpeedKt ?? 0) > v.maxSpeedKt);
  }
});

// 2. Propulsion tests
test('propulsion spool-up speed order: gas-turbine > diesel > steam-oil > steam-coal', () => {
  const gt = getVessel('arleigh-burke');
  const diesel = getVessel('harbour-launch');
  const oilSteam = getVessel('edmund-fitzgerald');
  const coalSteam = getVessel('rms-titanic');

  const after10s = (v: typeof gt) => {
    let p = createPropulsionState(v);
    for (let i = 0; i < 10; i++) {
      p = stepPropulsion(p, v, 'FLANK', 1);
    }
    return p.deliveredThrustFrac;
  };

  const tGt = after10s(gt);
  const tDiesel = after10s(diesel);
  const tOil = after10s(oilSteam);
  const tCoal = after10s(coalSteam);

  assert.ok(tGt > tDiesel, `Expected GT (${tGt}) > Diesel (${tDiesel})`);
  assert.ok(tDiesel > tOil, `Expected Diesel (${tDiesel}) > Oil steam (${tOil})`);
  assert.ok(tOil > tCoal, `Expected Oil steam (${tOil}) > Coal steam (${tCoal})`);
});

test('Titanic center Parsons turbine cannot reverse astern', () => {
  const titanic = getVessel('rms-titanic');
  assert.equal(titanic.centerTurbineNonReversing, true);
  assert.equal(titanic.shaftCount, 3);

  let p = createPropulsionState(titanic);
  for (let i = 0; i < 120; i++) {
    p = stepPropulsion(p, titanic, 'FULL_ASTERN', 1);
  }
  assert.equal(p.activeShafts, 2, 'Center turbine must be locked out astern (2/3 shafts)');
  assert.ok(p.deliveredThrustFrac < -0.35 && p.deliveredThrustFrac >= -titanic.asternFactor - 1e-6);
  assert.ok(p.shaftRpm < 0);
  assert.ok(p.statusLine.toLowerCase().includes('center lp turbine locked out astern'));

  // Going ahead restores all 3 shafts
  for (let i = 0; i < 180; i++) {
    p = stepPropulsion(p, titanic, 'FULL_AHEAD', 1);
  }
  assert.equal(p.activeShafts, 3);
  assert.ok(p.deliveredThrustFrac > 0.7);
});

test('nuclear PWR thermal output, coolant temp, infinite range, and SCRAM trip', () => {
  const ford = getVessel('uss-ford');
  let p = createPropulsionState(ford);
  for (let i = 0; i < 60; i++) {
    p = stepPropulsion(p, ford, 'FLANK', 1, { speedKt: 30 });
  }
  assert.ok(p.deliveredThrustFrac > 0.95);
  assert.ok(p.reactorMwt > 650 && p.reactorMwt <= 705);
  assert.ok(p.coolantTempC >= 300 && p.coolantTempC <= 335);
  assert.equal(p.fuelRemainingT, Infinity);
  assert.equal(p.rangeNm, Infinity);
  assert.equal(p.scram, false);

  // Trigger SCRAM
  for (let i = 0; i < 30; i++) {
    p = stepPropulsion(p, ford, 'FLANK', 1, { scram: true, speedKt: 20 });
  }
  assert.equal(p.scram, true);
  assert.ok(p.deliveredThrustFrac < 0.05, `SCRAM should cut thrust, got ${p.deliveredThrustFrac}`);
  assert.ok(p.reactorMwt < 50, `SCRAM should drop reactor to decay heat, got ${p.reactorMwt}`);
  assert.ok(p.statusLine.includes('REACTOR SCRAMMED'));
});

test('non-nuclear vessel burns fuel and stops when fuel runs out', () => {
  const launch = getVessel('harbour-launch');
  let p = createPropulsionState(launch);
  p = { ...p, fuelRemainingT: 0.0005 };
  for (let i = 0; i < 60; i++) {
    p = stepPropulsion(p, launch, 'FLANK', 1, { speedKt: 15 });
  }
  assert.equal(p.fuelRemainingT, 0);
  assert.ok(p.deliveredThrustFrac < 0.05);
  assert.ok(p.statusLine.includes('OUT OF FUEL'));
});

test('EOT order covers all 10 telegraph settings monotonically', () => {
  assert.equal(EOT_ORDER.length, 10);
  for (let i = 1; i < EOT_ORDER.length; i++) {
    assert.ok(EOT_TARGET_FRAC[EOT_ORDER[i]] > EOT_TARGET_FRAC[EOT_ORDER[i - 1]]);
  }
});

// 3. Hydrodynamics tests
test('vessel accelerates toward maxSpeedKt at FLANK and coasts down at STOP', () => {
  const burke = getVessel('arleigh-burke');
  let s = createVesselState(burke, 36.9, -76.0, 90);
  for (let i = 0; i < 240; i++) {
    s = stepVessel(s, burke, { telegraph: 'FLANK', rudderDeg: 0 }, CALM_DEEP, 1);
  }
  assert.ok(s.stwKt > burke.maxSpeedKt * 0.9, `Expected near maxSpeedKt, got ${s.stwKt}`);
  assert.ok(s.lon > -76.0, 'Heading East should increase longitude');

  const peakKt = s.stwKt;
  for (let i = 0; i < 120; i++) {
    s = stepVessel(s, burke, { telegraph: 'STOP', rudderDeg: 0 }, CALM_DEEP, 1);
  }
  assert.ok(s.stwKt < peakKt * 0.5, `Expected deceleration after STOP, got ${s.stwKt}`);
});

test('starboard rudder turns right and ASD tug turns much faster than Titanic', () => {
  const tug = getVessel('asd-tug');
  const titanic = getVessel('rms-titanic');

  let sTug = createVesselState(tug, 44.6, -63.5, 0);
  let sTit = createVesselState(titanic, 44.6, -63.5, 0);

  // Get both moving ahead first
  for (let i = 0; i < 40; i++) {
    sTug = stepVessel(sTug, tug, { telegraph: 'HALF_AHEAD', rudderDeg: 0 }, CALM_DEEP, 1);
    sTit = stepVessel(sTit, titanic, { telegraph: 'HALF_AHEAD', rudderDeg: 0 }, CALM_DEEP, 1);
  }
  // Apply starboard rudder for 15 seconds
  for (let i = 0; i < 15; i++) {
    sTug = stepVessel(sTug, tug, { telegraph: 'HALF_AHEAD', rudderDeg: 35 }, CALM_DEEP, 1);
    sTit = stepVessel(sTit, titanic, { telegraph: 'HALF_AHEAD', rudderDeg: 35 }, CALM_DEEP, 1);
  }
  assert.ok(sTug.rotDegPerMin > 0 && sTit.rotDegPerMin > 0);
  assert.ok(sTug.rotDegPerMin > sTit.rotDegPerMin * 4, 'ASD tug should pivot far faster than Titanic');
});

test('low-speed bow thruster pivots vessel even at 0 kt', () => {
  const qm2 = getVessel('queen-mary-2');
  let s = createVesselState(qm2, 50.88, -1.4, 0);
  for (let i = 0; i < 20; i++) {
    s = stepVessel(s, qm2, { telegraph: 'STOP', rudderDeg: 0, bowThruster: 1 }, CALM_DEEP, 1);
  }
  assert.ok(s.headingDeg > 1 && s.headingDeg < 180, `Expected starboard pivot, got ${s.headingDeg}`);
});

test('wind leeway and ocean current drift shift SOG and COG', () => {
  const launch = getVessel('harbour-launch');
  const env: EnvironmentSample = {
    waterDepthM: 500,
    windSpeedKt: 30,
    windFromDeg: 270, // blowing from West -> pushes East
    currentSpeedKt: 3.0,
    currentToDeg: 90, // flows East
    waveHeightM: 2.0,
  };
  let s = createVesselState(launch, 44.6, -63.5, 0); // heading due North
  for (let i = 0; i < 30; i++) {
    s = stepVessel(s, launch, { telegraph: 'SLOW_AHEAD', rudderDeg: 0 }, env, 1);
  }
  assert.ok(s.cogDeg > 10 && s.cogDeg < 85, `Expected easterly drift COG, got ${s.cogDeg}`);
  assert.ok(s.lon > -63.5, 'Vessel should drift East');
});

test('shallow water grounding stops ahead motion and allows backing off astern', () => {
  const fitz = getVessel('edmund-fitzgerald'); // draft 8.3 m
  const shoal: EnvironmentSample = { ...CALM_DEEP, waterDepthM: 6.0 };
  let s = createVesselState(fitz, 46.5, -84.6, 0);
  s = { ...s, stwKt: 8 };

  for (let i = 0; i < 20; i++) {
    s = stepVessel(s, fitz, { telegraph: 'HALF_AHEAD', rudderDeg: 0 }, shoal, 1);
  }
  assert.equal(s.grounded, true);
  assert.ok(s.groundingAlarm !== null);
  assert.equal(s.stwKt, 0, 'Grounded vessel must not move ahead');

  // Back off astern
  for (let i = 0; i < 40; i++) {
    s = stepVessel(s, fitz, { telegraph: 'FULL_ASTERN', rudderDeg: 0 }, shoal, 1);
  }
  assert.ok(s.stwKt < -0.5, `Grounded vessel should be able to back off astern, got ${s.stwKt}`);
});

test('submarine diving, wave damping, submerged speed, test depth & crush alarm', () => {
  const sub = getVessel('virginia-ssn');
  const roughSea: EnvironmentSample = {
    waterDepthM: 2000,
    windSpeedKt: 35,
    windFromDeg: 90,
    currentSpeedKt: 0,
    currentToDeg: 0,
    waveHeightM: 6.0,
  };

  let s = createVesselState(sub, 36.5, -72.0, 0);
  assert.equal(s.subState, 'SURFACED');

  // Sample surfaced roll amplitude in 6 m beam seas
  let maxSurfRoll = 0;
  for (let i = 0; i < 20; i++) {
    s = stepVessel(s, sub, { telegraph: 'HALF_AHEAD', rudderDeg: 0, targetDepthM: 0 }, roughSea, 0.5);
    maxSurfRoll = Math.max(maxSurfRoll, Math.abs(s.rollDeg));
  }
  assert.ok(maxSurfRoll > 3, `Expected noticeable surface roll, got ${maxSurfRoll}`);

  // Dive to periscope depth (18 m)
  for (let i = 0; i < 40; i++) {
    s = stepVessel(s, sub, { telegraph: 'HALF_AHEAD', rudderDeg: 0, targetDepthM: 18 }, roughSea, 1);
  }
  assert.equal(s.subState, 'PERISCOPE');

  // Dive deep (120 m) — submerged speed > surfaced maxSpeedKt (25 kt) and waves damped
  let maxSubRoll = 0;
  for (let i = 0; i < 180; i++) {
    s = stepVessel(s, sub, { telegraph: 'FLANK', rudderDeg: 0, targetDepthM: 120 }, roughSea, 1);
    if (s.depthM > 80) {
      maxSubRoll = Math.max(maxSubRoll, Math.abs(s.rollDeg));
    }
  }
  assert.equal(s.subState, 'SUBMERGED');
  assert.ok(s.stwKt > sub.maxSpeedKt + 2, `Submerged speed (${s.stwKt}) should exceed surfaced max (${sub.maxSpeedKt})`);
  assert.ok(maxSubRoll < maxSurfRoll * 0.1, `Submerged wave roll (${maxSubRoll}) must be heavily damped vs surface (${maxSurfRoll})`);

  // Dive past test depth (240 m)
  for (let i = 0; i < 120; i++) {
    s = stepVessel(s, sub, { telegraph: 'HALF_AHEAD', rudderDeg: 0, targetDepthM: 280 }, roughSea, 1);
  }
  assert.equal(s.subState, 'TEST_DEPTH_WARN');

  // Dive past crush depth (480 m)
  for (let i = 0; i < 160; i++) {
    s = stepVessel(s, sub, { telegraph: 'HALF_AHEAD', rudderDeg: 0, targetDepthM: 500 }, roughSea, 1);
  }
  assert.equal(s.subState, 'CRUSH_ALARM');
});

test('iceberg hazard proximity warning and collision detection', () => {
  const titanic = getVessel('rms-titanic');
  const iceberg = { lat: 41.7325, lon: -49.9469, radiusM: 80, name: 'North Atlantic Iceberg' };
  const env: EnvironmentSample = { ...CALM_DEEP, hazards: [iceberg] };

  // ~400 m south of iceberg -> proximity warning
  let sWarn = createVesselState(titanic, 41.7289, -49.9469, 0);
  sWarn = stepVessel(sWarn, titanic, { telegraph: 'STOP', rudderDeg: 0 }, env, 1);
  assert.ok(sWarn.hazardWarning?.includes('North Atlantic Iceberg'));
  assert.equal(sWarn.collision, null);

  // Directly on iceberg -> collision
  let sHit = createVesselState(titanic, 41.7325, -49.9469, 0);
  sHit = stepVessel(sHit, titanic, { telegraph: 'STOP', rudderDeg: 0 }, env, 1);
  assert.ok(sHit.collision?.includes('North Atlantic Iceberg'));
});

// 4. Great-circle navigation & World Harbours tests
test('WORLD_HARBOURS has 20 real ports with valid coordinates and depths', () => {
  assert.equal(WORLD_HARBOURS.length, 20);
  const ids = new Set(WORLD_HARBOURS.map((h) => h.id));
  assert.equal(ids.size, 20);
  for (const h of WORLD_HARBOURS) {
    assert.ok(h.lat >= -85 && h.lat <= 85);
    assert.ok(h.lon >= -180 && h.lon <= 180);
    assert.ok(h.depthM >= 10);
  }
});

test('great-circle haversineNm, initialBearingDeg, and crossTrackErrorNm', () => {
  const oneDegLatNm = haversineNm(40, -70, 41, -70);
  assert.ok(Math.abs(oneDegLatNm - 60) < 0.2, `1 deg lat should be ~60 nm, got ${oneDegLatNm}`);

  const southampton = WORLD_HARBOURS.find((h) => h.id === 'southampton')!;
  const ny = WORLD_HARBOURS.find((h) => h.id === 'new-york')!;
  const atlanticNm = haversineNm(southampton.lat, southampton.lon, ny.lat, ny.lon);
  assert.ok(atlanticNm > 2800 && atlanticNm < 3300, `Southampton-NY ~3000 nm, got ${atlanticNm}`);
  assert.ok(Math.abs(atlanticNm - haversineNm(ny.lat, ny.lon, southampton.lat, southampton.lon)) < 1e-6);

  assert.ok(Math.abs(initialBearingDeg(0, 0, 1, 0) - 0) < 0.01);
  assert.ok(Math.abs(initialBearingDeg(0, 0, 0, 1) - 90) < 0.01);
  assert.ok(Math.abs(initialBearingDeg(1, 0, 0, 0) - 180) < 0.01);
  assert.ok(Math.abs(initialBearingDeg(0, 1, 0, 0) - 270) < 0.01);

  // Cross-track error: on equator going East from (0,0) to (0,2)
  assert.ok(Math.abs(crossTrackErrorNm(0, 1, 0, 0, 0, 2)) < 1e-6);
  // 0.1 deg South of Eastbound track = starboard (+ ~6 nm)
  const xteSouth = crossTrackErrorNm(-0.1, 1, 0, 0, 0, 2);
  assert.ok(xteSouth > 5.5 && xteSouth < 6.5, `Expected ~+6 nm XTE, got ${xteSouth}`);
});

// 5. Autopilot tests
test('autopilot Heading Hold & Speed Hold converge vessel onto target course & speed', () => {
  const frigate = getVessel('hmcs-halifax');
  let s = createVesselState(frigate, 44.5, -63.4, 30);
  let ap = createAutopilotState({
    hdgHold: true,
    targetHeadingDeg: 135,
    spdHold: true,
    targetSpeedKt: 18,
  });

  for (let i = 0; i < 120; i++) {
    const cmd = stepAutopilot(ap, s, frigate, 1);
    ap = cmd.nextState;
    s = stepVessel(
      s,
      frigate,
      { telegraph: cmd.telegraphCmd ?? 'HALF_AHEAD', rudderDeg: cmd.rudderCmd },
      CALM_DEEP,
      1,
    );
  }
  assert.ok(Math.abs(angleDiffDeg(135, s.headingDeg)) < 2.0, `Heading did not converge: ${s.headingDeg}`);
  assert.ok(Math.abs(s.stwKt - 18) < 2.5, `Speed did not converge near 18 kt: ${s.stwKt}`);
});

test('autopilot Route Track steers toward waypoint and auto-advances within 0.5 nm', () => {
  const launch = getVessel('harbour-launch');
  let s = createVesselState(launch, 44.60, -63.50, 0);
  let ap = createAutopilotState({
    routeActive: true,
    spdHold: true,
    targetSpeedKt: 15,
    prevWaypoint: { lat: 44.60, lon: -63.50 },
    route: [
      { lat: 44.615, lon: -63.50, name: 'WP1 (0.9 nm N)' },
      { lat: 44.615, lon: -63.45, name: 'WP2 (East leg)' },
    ],
  });

  let advancedToWp2 = false;
  for (let i = 0; i < 240; i++) {
    const cmd = stepAutopilot(ap, s, launch, 1);
    ap = cmd.nextState;
    if (ap.activeWaypointIndex === 1) {
      advancedToWp2 = true;
    }
    s = stepVessel(
      s,
      launch,
      { telegraph: cmd.telegraphCmd ?? 'FULL_AHEAD', rudderDeg: cmd.rudderCmd },
      CALM_DEEP,
      1,
    );
  }
  assert.equal(advancedToWp2, true, 'Autopilot should auto-advance from WP1 to WP2 within 0.5 nm');
  assert.ok(s.lon > -63.49, 'Vessel should have turned East toward WP2');
});

test('autopilot Submarine Depth Hold & Anchor mode', () => {
  const sub = getVessel('ohio-ssbn');
  const s = createVesselState(sub, 21.0, -158.0, 270);
  const apDepth = createAutopilotState({ depthHold: true, targetDepthM: 150 });
  const cmdDepth = stepAutopilot(apDepth, s, sub, 1);
  assert.equal(cmdDepth.targetDepthCmd, 150);

  const apAnchor = createAutopilotState({ anchored: true, hdgHold: true, targetHeadingDeg: 90 });
  const cmdAnchor = stepAutopilot(apAnchor, s, sub, 1);
  assert.equal(cmdAnchor.rudderCmd, 0);
  assert.equal(cmdAnchor.telegraphCmd, 'STOP');
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
