import assert from 'node:assert/strict';
import {
  computeRouteLegs,
  latLonToWorldPx,
  worldPxToLatLon,
} from '../src/ui/navPlotter.ts';
import { WORLD_HARBOURS } from '../src/sim/autopilot.ts';
import {
  KEYBOARD_BINDINGS,
  NAVAL_GUIDE_SECTIONS,
} from '../src/ui/navalGuide.ts';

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

console.log('Running Nav Chart Plotter tests...');

check('latLonToWorldPx / worldPxToLatLon round-trip accuracy across hemispheres and zoom levels', () => {
  const testPoints: [number, number][] = [
    [0, 0],
    [44.635, -63.562],   // Halifax (NW)
    [50.885, -1.395],    // Southampton (NW)
    [35.47, 139.775],    // Tokyo Bay (NE)
    [-33.848, 151.245],  // Sydney (SE)
    [-54.801, -68.303],  // Ushuaia (SW)
    [64.165, -21.925],   // Reykjavik (high N)
    [-60.0, 179.5],      // Near antimeridian (SE)
  ];
  const zooms = [2, 5, 9, 12, 15];

  for (const z of zooms) {
    for (const [lat, lon] of testPoints) {
      const px = latLonToWorldPx(lat, lon, z);
      assert.ok(Number.isFinite(px.x) && Number.isFinite(px.y), `non-finite px at z=${z}`);
      const back = worldPxToLatLon(px.x, px.y, z);
      assert.ok(
        Math.abs(back.lat - lat) < 1e-6,
        `lat mismatch at z=${z}: expected ${lat}, got ${back.lat}`,
      );
      assert.ok(
        Math.abs(back.lon - lon) < 1e-6,
        `lon mismatch at z=${z}: expected ${lon}, got ${back.lon}`,
      );
    }
  }
});

check('latLonToWorldPx clamps extreme polar latitudes safely', () => {
  const north = latLonToWorldPx(89.9, 10, 6);
  const south = latLonToWorldPx(-89.9, -10, 6);
  assert.ok(Number.isFinite(north.y) && north.y >= 0);
  assert.ok(Number.isFinite(south.y) && south.y <= 256 * Math.pow(2, 6));
});

check('computeRouteLegs computes multi-leg distance, bearing, depth, and ETA accurately', () => {
  // Start in Halifax approaches, head east ~60 nm along 44.6°N, then south ~60 nm
  const shipLat = 44.6;
  const shipLon = -63.5;
  const wp1 = { lat: 44.6, lon: -62.1, name: 'Offshore East' };
  const wp2 = { lat: 43.6, lon: -62.1, name: 'South Turn' };

  const summary = computeRouteLegs(shipLat, shipLon, [wp1, wp2], 15);
  assert.equal(summary.legs.length, 2);

  // Leg 1: due east (~090°), ~59.8 nm at 44.6°N
  const leg1 = summary.legs[0];
  assert.equal(leg1.name, 'Offshore East');
  assert.ok(leg1.bearingDeg > 88 && leg1.bearingDeg < 92, `leg1 bearing=${leg1.bearingDeg}`);
  assert.ok(leg1.distanceNm > 55 && leg1.distanceNm < 65, `leg1 dist=${leg1.distanceNm}`);
  assert.ok(Number.isFinite(leg1.depthM) && leg1.depthM >= 0);
  assert.ok(leg1.legEtaHours !== null && Math.abs(leg1.legEtaHours - leg1.distanceNm / 15) < 1e-6);

  // Leg 2: due south (~180°), ~60.0 nm (1° latitude)
  const leg2 = summary.legs[1];
  assert.equal(leg2.name, 'South Turn');
  assert.ok(leg2.bearingDeg > 179 && leg2.bearingDeg < 181, `leg2 bearing=${leg2.bearingDeg}`);
  assert.ok(Math.abs(leg2.distanceNm - 60) < 0.5, `leg2 dist=${leg2.distanceNm}`);

  // Totals match sum of legs
  assert.ok(Math.abs(summary.totalDistanceNm - (leg1.distanceNm + leg2.distanceNm)) < 1e-6);
  assert.ok(summary.totalEtaHours !== null);
  assert.ok(Math.abs(summary.totalEtaHours - summary.totalDistanceNm / 15) < 1e-6);
});

check('computeRouteLegs handles empty route and zero speed cleanly', () => {
  const empty = computeRouteLegs(44.6, -63.5, [], 12);
  assert.equal(empty.legs.length, 0);
  assert.equal(empty.totalDistanceNm, 0);
  assert.equal(empty.totalEtaHours, 0);

  const halifax = WORLD_HARBOURS[0];
  const zeroSpd = computeRouteLegs(44.0, -63.5, [{ lat: halifax.lat, lon: halifax.lon, name: halifax.name }], 0);
  assert.equal(zeroSpd.legs.length, 1);
  assert.equal(zeroSpd.legs[0].legEtaHours, null);
  assert.equal(zeroSpd.totalEtaHours, null);
});

check('NAVAL_GUIDE_SECTIONS and KEYBOARD_BINDINGS include Nav Chart Plotter (N) and destination/track walkthrough', () => {
  const controlsSection = NAVAL_GUIDE_SECTIONS.find((s) => s.id === 'controls');
  assert.ok(controlsSection, 'controls section must exist');
  const summaryLower = controlsSection.summary.toLowerCase();
  assert.ok(
    summaryLower.includes('nav chart plotter') && summaryLower.includes('(n)'),
    `controls summary should mention Nav Chart Plotter (N), got: ${controlsSection.summary}`,
  );
  assert.ok(
    summaryLower.includes('destination') || summaryLower.includes('track'),
    `controls summary should mention destination/track planning, got: ${controlsSection.summary}`,
  );

  const nBinding = KEYBOARD_BINDINGS.find((b) => b.keys === 'N');
  assert.ok(nBinding, 'KEYBOARD_BINDINGS should include N key for Nav Chart Plotter');
  assert.ok(nBinding.action.toLowerCase().includes('plotter'));
});

if (failed > 0) {
  console.error(`\n${failed} test(s) failed, ${passed} passed.`);
  process.exit(1);
}
console.log(`\nAll ${passed} Nav Chart Plotter tests passed.`);

