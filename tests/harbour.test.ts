import assert from 'node:assert/strict';
import { WORLD_HARBOURS } from '../src/sim/autopilot.ts';
import {
  buildHarbourLayout,
  classifyHarbour,
  ialaRegionForCoord,
  nearestHarbourWithinNm,
} from '../src/sim/harbourVisuals.ts';
import {
  buildOceanMaterialSource,
  computeFresnelReflectance,
  depthWaterTintRgb,
  kelvinWakeArms,
} from '../src/sim/waterVisuals.ts';

let passed = 0;
let failed = 0;

function check(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}`);
    console.error('   ', err);
  }
}

console.log('Running Harbour & Realistic Water tests...\n');

// 1. IALA Region mapping
check('ialaRegionForCoord: Americas & Japan are Region B; Europe, Gibraltar & Australia are Region A', () => {
  // Region B (Red Right Returning)
  assert.equal(ialaRegionForCoord(44.635, -63.562), 'B', 'Halifax should be IALA-B');
  assert.equal(ialaRegionForCoord(40.680, -74.040), 'B', 'New York should be IALA-B');
  assert.equal(ialaRegionForCoord(46.779, -92.075), 'B', 'Duluth should be IALA-B');
  assert.equal(ialaRegionForCoord(35.470, 139.775), 'B', 'Tokyo should be IALA-B');

  // Region A (Green Right Returning)
  assert.equal(ialaRegionForCoord(50.885, -1.395), 'A', 'Southampton should be IALA-A');
  assert.equal(ialaRegionForCoord(49.662, -1.622), 'A', 'Cherbourg should be IALA-A');
  assert.equal(ialaRegionForCoord(36.132, -5.378), 'A', 'Gibraltar should be IALA-A');
  assert.equal(ialaRegionForCoord(-33.848, 151.245), 'A', 'Sydney should be IALA-A');
});

// 2. buildHarbourLayout across all 20 WORLD_HARBOURS
check('buildHarbourLayout produces piers, cranes/ore-docks, lighthouse, breakwaters & IALA buoys for all 20 WORLD_HARBOURS', () => {
  assert.equal(WORLD_HARBOURS.length, 20, 'Expected 20 WORLD_HARBOURS');

  for (const harbour of WORLD_HARBOURS) {
    const layout = buildHarbourLayout(harbour);
    assert.equal(layout.harbourId, harbour.id);
    assert.equal(layout.ialaRegion, ialaRegionForCoord(harbour.lat, harbour.lon));

    const kinds = new Set(layout.structures.map((s) => s.kind));
    assert.ok(kinds.has('pier') && kinds.has('quay'), `${harbour.id} missing pier/quay`);
    assert.ok(kinds.has('breakwater'), `${harbour.id} missing breakwater`);
    assert.ok(kinds.has('beacon-light'), `${harbour.id} missing pier-head beacon`);
    assert.ok(
      kinds.has('lighthouse-tower') && kinds.has('lighthouse-lantern'),
      `${harbour.id} missing coastal lighthouse`
    );

    // Port-class specific structures
    const cls = classifyHarbour(harbour);
    if (cls === 'great-lakes') {
      assert.ok(kinds.has('ore-dock'), `${harbour.id} should have iron-ore loading dock`);
      assert.ok(kinds.has('grain-elevator'), `${harbour.id} should have grain elevators`);
      assert.ok(kinds.has('bulk-unloader'), `${harbour.id} should have bulk unloader cranes`);
    } else if (cls === 'naval') {
      assert.ok(kinds.has('drydock'), `${harbour.id} should have naval drydock`);
      assert.ok(kinds.has('naval-crane'), `${harbour.id} should have naval carrier pier cranes`);
    } else {
      assert.ok(kinds.has('gantry-crane'), `${harbour.id} should have STS gantry cranes`);
      assert.ok(kinds.has('container-stack'), `${harbour.id} should have shipping container stacks`);
      assert.ok(kinds.has('terminal-shed'), `${harbour.id} should have terminal shed`);
    }

    // 4-6 pairs of IALA lateral channel buoys (8-12 buoys)
    assert.ok(
      layout.buoys.length >= 8 && layout.buoys.length <= 12 && layout.buoys.length % 2 === 0,
      `${harbour.id} expected 4-6 buoy pairs, got ${layout.buoys.length} buoys`
    );

    const expectedStbdColor = layout.ialaRegion === 'B' ? '#e63946' : '#2ecc71';
    const expectedPortColor = layout.ialaRegion === 'B' ? '#2ecc71' : '#e63946';

    for (const buoy of layout.buoys) {
      assert.equal(buoy.kind, 'channel-buoy');
      if (buoy.buoySide === 'starboard') {
        assert.equal(buoy.colorHex, expectedStbdColor, `${harbour.id} stbd buoy color mismatch`);
        assert.equal(buoy.buoyShape, 'conical', `${harbour.id} stbd buoy should be conical`);
      } else {
        assert.equal(buoy.buoySide, 'port');
        assert.equal(buoy.colorHex, expectedPortColor, `${harbour.id} port buoy color mismatch`);
        assert.equal(buoy.buoyShape, 'can', `${harbour.id} port buoy should be can`);
      }
      assert.ok(Number.isFinite(buoy.lat) && Number.isFinite(buoy.lon));
    }
  }
});

// 3. nearestHarbourWithinNm proximity streaming
check('nearestHarbourWithinNm finds Halifax within 14 nm and returns null in mid-Atlantic', () => {
  const atHalifax = nearestHarbourWithinNm(44.635, -63.562, 14);
  assert.ok(atHalifax !== null, 'Should find Halifax at spawn');
  assert.equal(atHalifax.harbour.id, 'halifax');
  assert.ok(atHalifax.distanceNm < 0.01);

  // ~9 nm offshore south-southeast of Halifax
  const nearHalifax = nearestHarbourWithinNm(44.50, -63.48, 14);
  assert.ok(nearHalifax !== null, 'Should find Halifax within 14 nm');
  assert.equal(nearHalifax.harbour.id, 'halifax');
  assert.ok(nearHalifax.distanceNm > 5 && nearHalifax.distanceNm < 14);

  // Mid-Atlantic open ocean (well over 500 nm from any WORLD_HARBOUR)
  const midAtlantic = nearestHarbourWithinNm(38.0, -35.0, 14);
  assert.equal(midAtlantic, null, 'Mid-Atlantic should return null');
});

// 4. Water visuals optical & wake pure math
check('computeFresnelReflectance satisfies Schlick physical bounds (F0=0.02 -> 1.0 grazing)', () => {
  const normalInc = computeFresnelReflectance(1.0);
  const midAngle = computeFresnelReflectance(0.5);
  const grazing = computeFresnelReflectance(0.0);

  assert.ok(Math.abs(normalInc - 0.02) < 1e-6, `Expected F(0°)=0.02, got ${normalInc}`);
  assert.ok(Math.abs(grazing - 1.0) < 1e-6, `Expected F(90°)=1.0, got ${grazing}`);
  assert.ok(normalInc < midAngle && midAngle < grazing, 'Fresnel reflectance must rise toward grazing angle');
  assert.ok(computeFresnelReflectance(-0.5) === 1.0 && computeFresnelReflectance(1.5) === 0.02);
});

check('depthWaterTintRgb transitions smoothly from turquoise (<18m) -> slate shelf -> abyssal navy (>500m)', () => {
  const shallow = depthWaterTintRgb(5);
  const shelf = depthWaterTintRgb(90);
  const abyss = depthWaterTintRgb(2500);

  for (const c of [shallow, shelf, abyss]) {
    assert.ok(c.r >= 0 && c.r <= 1 && c.g >= 0 && c.g <= 1 && c.b >= 0 && c.b <= 1);
  }
  assert.ok(shallow.g > shelf.g && shelf.g > abyss.g, 'Green/turquoise channel should decrease with depth');
  assert.ok(shallow.b > shelf.b && shelf.b > abyss.b, 'Blue channel should darken toward abyssal navy');
  assert.ok(abyss.b > abyss.g && abyss.g > abyss.r, 'Abyssal water should be deep navy (b > g > r)');
});

check('kelvinWakeArms generates 19.47° V-wake, prop wash centerline, and bow spray above 4 kt', () => {
  const stopped = kelvinWakeArms(44.635, -63.562, 150, 0.3, 18, 120);
  assert.equal(stopped.portArm.length, 0);
  assert.equal(stopped.stbdArm.length, 0);
  assert.equal(stopped.bowSprayPort.length, 0);

  const slow = kelvinWakeArms(44.635, -63.562, 150, 3.0, 18, 120);
  assert.ok(slow.portArm.length >= 8 && slow.stbdArm.length >= 8 && slow.propWashCenter.length >= 6);
  assert.equal(slow.bowSprayPort.length, 0, 'Bow spray should stay off at <= 4 kt');

  const fast = kelvinWakeArms(44.635, -63.562, 150, 22, 28, 269);
  assert.equal(fast.halfAngleDeg, 19.47);
  assert.ok(fast.wakeLengthM >= 200);
  assert.ok(fast.portArm.length >= 10 && fast.stbdArm.length >= 10);
  assert.ok(fast.propWashCenter.length >= 7);
  assert.ok(fast.bowSprayPort.length >= 5 && fast.bowSprayStbd.length >= 5, 'Bow spray should activate above 4 kt');
});

check('buildOceanMaterialSource produces upgraded GLSL shader with Fresnel, GGX, 5-octave waves & Langmuir foam', () => {
  const glsl = buildOceanMaterialSource();
  assert.ok(glsl.includes('gerstnerOctave'), 'Should define Gerstner wave octave function');
  assert.ok(glsl.includes('u_windDir') && glsl.includes('u_waveHeight'), 'Should use wind direction & wave height');
  assert.ok(glsl.includes('fresnel'), 'Should compute Schlick Fresnel reflection');
  assert.ok(glsl.includes('ggxD'), 'Should compute GGX micro-facet sun specular');
  assert.ok(glsl.includes('langmuirFoam'), 'Should compute Langmuir wind-driven foam streaks');
  assert.ok(glsl.includes('edgeFade'), 'Should feather radial patch edges');
});

console.log(`\nHarbour & Water tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
