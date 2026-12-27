import assert from 'node:assert/strict';
import {
  DEFAULT_DEADZONE,
  GAMEPAD_BINDINGS,
  applyDeadzone,
  createGamepadHelm,
  detectButtonEdges,
  mapGamepadAxes,
  pollGamepad,
  type GamepadLike,
} from '../src/ui/gamepadHelm.ts';
import {
  RADAR_RANGES,
  TELEGRAPH_ORDERS,
  VESSEL_CLASS_ORDER,
  formatEta,
  formatHeading,
  metresToFathoms,
  projectRadarBlip,
  telegraphLabel,
} from '../src/ui/helmHud.ts';
import {
  FLEET_GUIDE_CARDS,
  KEYBOARD_BINDINGS,
  NAVAL_GLOSSARY,
  NAVAL_GUIDE_SECTIONS,
  STORM_SURVIVAL_GUIDES,
} from '../src/ui/navalGuide.ts';

let passed = 0;
let failed = 0;

function check(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log('ok', name);
  } catch (err) {
    failed++;
    console.error('FAIL', name, err);
  }
}

function makePad(
  axes: number[] = [0, 0, 0, 0],
  pressedIndices: number[] = [],
  triggerValues: { lt?: number; rt?: number } = {},
  mapping = 'standard',
): GamepadLike {
  const buttons = Array.from({ length: 16 }, (_, i) => {
    const pressed = pressedIndices.includes(i);
    let value = pressed ? 1 : 0;
    if (i === 6 && triggerValues.lt !== undefined) value = triggerValues.lt;
    if (i === 7 && triggerValues.rt !== undefined) value = triggerValues.rt;
    return { pressed: pressed || value > 0.5, value };
  });
  return {
    id: 'Xbox Wireless Controller (STANDARD GAMEPAD)',
    index: 0,
    connected: true,
    mapping,
    axes,
    buttons,
  };
}

check('gamepad applyDeadzone suppresses noise and scales smoothly to +/-1', () => {
  assert.equal(DEFAULT_DEADZONE, 0.12);
  assert.equal(applyDeadzone(0.0), 0);
  assert.equal(applyDeadzone(0.11), 0);
  assert.equal(applyDeadzone(-0.12), 0);
  assert.equal(applyDeadzone(1.0), 1);
  assert.equal(applyDeadzone(-1.0), -1);
  assert.equal(applyDeadzone(1.5), 1);
  assert.equal(applyDeadzone(-2.0), -1);
  const mid = applyDeadzone(0.56);
  assert.ok(mid > 0.15 && mid < 0.5, `expected curved mid value, got ${mid}`);
  assert.equal(applyDeadzone(Number.NaN), 0);
});

check('gamepad detectButtonEdges finds rising, held, and falling edges', () => {
  const prev = [false, true, false, true];
  const curr = [true, true, false, false];
  const edges = detectButtonEdges(curr, prev);
  assert.deepEqual(edges.pressed, [0]);
  assert.deepEqual(edges.held, [0, 1]);
  assert.deepEqual(edges.released, [3]);
  assert.deepEqual(edges.nextPrevious, [true, true, false, false]);
});

check('gamepad mapGamepadAxes handles standard and non-standard axis layouts', () => {
  const std = mapGamepadAxes([0.5, -1, 1, -0.5], 'standard');
  assert.ok(std.leftX > 0 && std.leftX < 0.5);
  assert.equal(std.leftY, -1);
  assert.equal(std.rightX, 1);
  assert.ok(std.rightY < 0);

  const nonStd = mapGamepadAxes([-1, 0, 0, 0.9, -0.9, 0], '');
  assert.equal(nonStd.leftX, -1);
  assert.ok(nonStd.rightX > 0.7);
  assert.ok(nonStd.rightY < -0.7);
});

check('gamepad pollGamepad maps sticks, telegraph detent, and buttons for surface ship', () => {
  const helm = createGamepadHelm();

  // Left stick full starboard + push up for telegraph ahead + press A (HDG hold) + Right stick yaw
  const r1 = pollGamepad(helm, 0.016, {
    isSubmarine: false,
    autopilotHeadingHold: false,
    gamepad: makePad([1, -0.8, 1, 0], [0]),
  });
  assert.equal(r1.connected, true);
  assert.equal(r1.rudderDeg, 35);
  assert.equal(r1.cameraYawDegPerSec, 75);
  assert.deepEqual(r1.actions, [
    { type: 'telegraph-step', delta: 1 },
    { type: 'toggle-heading-hold' },
  ]);

  // Holding stick up & A on next frame should NOT re-fire edge actions immediately
  const r2 = pollGamepad(helm, 0.016, {
    isSubmarine: false,
    autopilotHeadingHold: true,
    gamepad: makePad([0.5, -0.8, 0, 0], [0]),
  });
  assert.equal(r2.rudderDeg, 0); // suppressed in HDG hold
  assert.ok(r2.headingNudgeDegPerSec > 0);
  assert.deepEqual(r2.actions, []);

  // Releasing stick & pressing B (all stop), X (camera), Y (anchor), Start (help), Select (radar)
  const r3 = pollGamepad(helm, 0.016, {
    isSubmarine: false,
    gamepad: makePad([0, 0, 0, 0], [1, 2, 3, 8, 9]),
  });
  assert.deepEqual(r3.actions, [
    { type: 'all-stop' },
    { type: 'cycle-camera' },
    { type: 'toggle-anchor' },
    { type: 'cycle-radar-range' },
    { type: 'toggle-help' },
  ]);
});

check('gamepad pollGamepad handles D-pad trim, thrusters, and submarine dive/periscope', () => {
  const helm = createGamepadHelm();

  // D-pad left without RB = -5°, D-pad up = telegraph +1, LB held = port thruster
  const r1 = pollGamepad(helm, 0.016, {
    isSubmarine: false,
    gamepad: makePad([0, 0, 0, 0], [4, 12, 14]),
  });
  assert.equal(r1.thrusterNorm, -1);
  assert.deepEqual(r1.actions, [
    { type: 'telegraph-step', delta: 1 },
    { type: 'heading-trim', deltaDeg: -5 },
  ]);

  // D-pad right WITH RB held = +1° fine trim
  const r2 = pollGamepad(helm, 0.016, {
    isSubmarine: false,
    gamepad: makePad([0, 0, 0, 0], [5, 15]),
  });
  assert.equal(r2.thrusterNorm, 1);
  assert.deepEqual(r2.actions, [{ type: 'heading-trim', deltaDeg: 1 }]);

  // Submarine: LB + LT dives deeper (+1), Y toggles periscope instead of anchor
  const r3 = pollGamepad(helm, 0.016, {
    isSubmarine: true,
    gamepad: makePad([0, 0, 0, 0], [3, 4], { lt: 1, rt: 0 }),
  });
  assert.equal(r3.diveRateNorm, 1);
  assert.equal(r3.thrusterNorm, 0);
  assert.deepEqual(r3.actions, [{ type: 'toggle-periscope' }]);
});

check('helmHud formatHeading, metresToFathoms, telegraphLabel, and formatEta', () => {
  assert.equal(formatHeading(0), '000°');
  assert.equal(formatHeading(360), '000°');
  assert.equal(formatHeading(-10), '350°');
  assert.equal(formatHeading(45.4), '045°');
  assert.equal(formatHeading(359.6), '000°');

  assert.equal(metresToFathoms(0), 0);
  assert.ok(Math.abs(metresToFathoms(18.288) - 10) < 1e-6);

  assert.equal(TELEGRAPH_ORDERS.length, 10);
  assert.equal(telegraphLabel('FLANK').index, 5);
  assert.equal(telegraphLabel('STOP').index, 0);
  assert.equal(telegraphLabel('FULL_ASTERN').index, -4);

  assert.equal(formatEta(undefined), '—');
  assert.equal(formatEta(-1), '—');
  assert.equal(formatEta(0.5), '30m');
  assert.equal(formatEta(3.5), '3h 30m');
  assert.equal(formatEta(30), '1d 06h');
  assert.deepEqual(RADAR_RANGES, [2, 6, 12, 24]);
  assert.equal(VESSEL_CLASS_ORDER.length, 8);
});

check('helmHud projectRadarBlip projects polar bearings accurately', () => {
  const north = projectRadarBlip(0, 6, 6, 50, 60, 0);
  assert.equal(north.inRange, true);
  assert.ok(Math.abs(north.x - 60) < 1e-6 && Math.abs(north.y - 10) < 1e-6);

  const east = projectRadarBlip(90, 3, 6, 50, 60, 0);
  assert.equal(east.inRange, true);
  assert.ok(Math.abs(east.x - 85) < 1e-6 && Math.abs(east.y - 60) < 1e-6);

  // Head-up mode: bearing 090° when ship heading is 090° sits dead ahead (top)
  const headUp = projectRadarBlip(90, 6, 6, 50, 60, 90);
  assert.ok(Math.abs(headUp.x - 60) < 1e-6 && Math.abs(headUp.y - 10) < 1e-6);

  const out = projectRadarBlip(180, 15, 6, 50, 60, 0);
  assert.equal(out.inRange, false);
});

check('navalGuide covers all 5 tabs, 8 vessel classes, 7 storms, controller map, and 30+ glossary terms', () => {
  assert.deepEqual(
    NAVAL_GUIDE_SECTIONS.map((s) => s.id),
    ['controls', 'fleet', 'glossary', 'charts', 'storms'],
  );
  assert.equal(FLEET_GUIDE_CARDS.length, 8);
  assert.equal(STORM_SURVIVAL_GUIDES.length, 7);
  assert.ok(GAMEPAD_BINDINGS.length >= 10);
  assert.ok(KEYBOARD_BINDINGS.length >= 8);
  assert.ok(NAVAL_GLOSSARY.length >= 30, `expected >=30 glossary terms, got ${NAVAL_GLOSSARY.length}`);

  const terms = new Set(NAVAL_GLOSSARY.map((g) => g.term.toLowerCase()));
  assert.ok([...terms].some((t) => t.includes('ukc')));
  assert.ok([...terms].some((t) => t.includes('beaufort')));
  assert.ok([...terms].some((t) => t.includes('colregs')));
  assert.ok([...terms].some((t) => t.includes('periscope')));
  assert.ok([...terms].some((t) => t.includes('squat')));
  assert.ok([...terms].some((t) => t.includes('telegraph')));
});

if (failed > 0) {
  console.error(`\n${failed} test(s) failed, ${passed} passed.`);
  process.exit(1);
}
console.log(`\nAll ${passed} UI & gamepad tests passed.`);

