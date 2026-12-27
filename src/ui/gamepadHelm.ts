export interface GamepadLike {
  readonly id: string;
  readonly index: number;
  readonly connected: boolean;
  readonly mapping: string;
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface GamepadBindingSpec {
  readonly input: string;
  readonly xbox: string;
  readonly playstation: string;
  readonly action: string;
  readonly submarineNote?: string;
}

export const DEFAULT_DEADZONE = 0.12;
export const MAX_RUDDER_DEG = 35;
export const TELEGRAPH_STICK_THRESHOLD = 0.55;
export const TELEGRAPH_STICK_RELEASE = 0.32;
export const TELEGRAPH_REPEAT_S = 0.42;

export const GAMEPAD_BINDINGS: readonly GamepadBindingSpec[] = [
  {
    input: 'Left Stick X',
    xbox: 'LS Left / Right',
    playstation: 'L3 Left / Right',
    action: 'Proportional rudder helm (-35° port to +35° starboard), or fine heading nudge in HDG Hold',
  },
  {
    input: 'Left Stick Y / D-Pad Up-Down',
    xbox: 'LS Up/Down or D-Pad ↑/↓',
    playstation: 'L3 Up/Down or D-Pad ↑/↓',
    action: 'Step Engine Order Telegraph ahead / astern with detent',
  },
  {
    input: 'Triggers',
    xbox: 'LT / RT',
    playstation: 'L2 / R2',
    action: 'Smooth throttle astern / boost',
    submarineNote: 'Hold LB/L1 + LT to dive deeper, LB/L1 + RT to surface',
  },
  {
    input: 'Bumpers',
    xbox: 'LB / RB',
    playstation: 'L1 / R1',
    action: 'Port / Starboard bow & stern thrusters (harbour manoeuvring)',
    submarineNote: 'Hold LB/L1 to shift LT/RT into Dive/Surface planes',
  },
  {
    input: 'D-Pad Left / Right',
    xbox: 'D-Pad ← / →',
    playstation: 'D-Pad ← / →',
    action: 'Trim Autopilot heading ±5° (hold RB/R1 for ±1° fine) or rudder trim',
  },
  {
    input: 'Right Stick',
    xbox: 'RS X / Y',
    playstation: 'R3 X / Y',
    action: 'Smooth camera orbit yaw & pitch around the vessel',
  },
  {
    input: 'South Face Button',
    xbox: 'A',
    playstation: 'Cross (✕)',
    action: 'Toggle Autopilot Heading Hold (locks current heading)',
  },
  {
    input: 'East Face Button',
    xbox: 'B',
    playstation: 'Circle (○)',
    action: 'Emergency All Stop + Rudder Amidships (0°)',
  },
  {
    input: 'West Face Button',
    xbox: 'X',
    playstation: 'Square (□)',
    action: 'Cycle Camera Mode (Follow → Bridge → Chart → Free Globe)',
  },
  {
    input: 'North Face Button',
    xbox: 'Y',
    playstation: 'Triangle (△)',
    action: 'Toggle Anchor / Station-Keep on surface ships',
    submarineNote: 'Toggle Periscope Depth (18 m) / Surface (0 m)',
  },
  {
    input: 'Start / Menu',
    xbox: 'Menu (☰)',
    playstation: 'Options',
    action: 'Toggle Full Naval Help Guide (H)',
  },
  {
    input: 'Select / View',
    xbox: 'View (⧉)',
    playstation: 'Share / Create',
    action: 'Cycle Radar Range (2 / 6 / 12 / 24 nm)',
  },
] as const;

export type GamepadAction =
  | { type: 'telegraph-step'; delta: 1 | -1 }
  | { type: 'heading-trim'; deltaDeg: number }
  | { type: 'toggle-heading-hold' }
  | { type: 'all-stop' }
  | { type: 'cycle-camera' }
  | { type: 'toggle-periscope' }
  | { type: 'toggle-anchor' }
  | { type: 'toggle-help' }
  | { type: 'cycle-radar-range' };

export interface GamepadAxisInput {
  readonly leftX: number;
  readonly leftY: number;
  readonly rightX: number;
  readonly rightY: number;
}

export interface GamepadButtonEdges {
  readonly pressed: readonly number[];
  readonly released: readonly number[];
  readonly held: readonly number[];
  readonly nextPrevious: readonly boolean[];
}

export interface GamepadPollOptions {
  readonly isSubmarine?: boolean;
  readonly autopilotHeadingHold?: boolean;
  readonly deadzone?: number;
  readonly maxRudderDeg?: number;
  readonly gamepad?: GamepadLike | null;
}

export interface GamepadPollResult {
  readonly connected: boolean;
  readonly controllerName: string;
  readonly rudderNorm: number;
  readonly rudderDeg: number;
  readonly headingNudgeDegPerSec: number;
  readonly throttleDelta: number;
  readonly thrusterNorm: number;
  readonly diveRateNorm: number;
  readonly cameraYawDegPerSec: number;
  readonly cameraPitchDegPerSec: number;
  readonly actions: readonly GamepadAction[];
}

export interface GamepadHelm {
  connected: boolean;
  controllerName: string;
  activeIndex: number | null;
  deadzone: number;
  prevButtons: boolean[];
  stickDetentDir: -1 | 0 | 1;
  stickDetentTimer: number;
  destroy(): void;
}

/**
 * Applies symmetric deadzone and smooth response curve to an analog axis (-1..1).
 */
export function applyDeadzone(
  raw: number,
  deadzone: number = DEFAULT_DEADZONE,
  curveExponent: number = 1.6,
): number {
  if (!Number.isFinite(raw)) return 0;
  const clamped = Math.max(-1, Math.min(1, raw));
  const dz = Math.max(0, Math.min(0.9, deadzone));
  const mag = Math.abs(clamped);
  if (mag <= dz) return 0;
  const norm = (mag - dz) / (1 - dz);
  const shaped = Math.pow(norm, curveExponent);
  return clamped < 0 ? -shaped : shaped;
}

/**
 * Maps raw gamepad axes to normalized left/right stick vectors,
 * supporting W3C 'standard' layout and common non-standard fallbacks.
 */
export function mapGamepadAxes(
  axes: readonly number[],
  mapping: string = 'standard',
  deadzone: number = DEFAULT_DEADZONE,
): GamepadAxisInput {
  const rawLeftX = axes[0] ?? 0;
  const rawLeftY = axes[1] ?? 0;
  let rawRightX = axes[2] ?? 0;
  let rawRightY = axes[3] ?? 0;

  if (mapping !== 'standard' && axes.length >= 5) {
    // Common Linux/DirectInput non-standard controllers put triggers on axis 2/5 and right stick on 3/4
    rawRightX = axes[3] ?? axes[2] ?? 0;
    rawRightY = axes[4] ?? axes[3] ?? 0;
  }

  return {
    leftX: applyDeadzone(rawLeftX, deadzone),
    leftY: applyDeadzone(rawLeftY, deadzone),
    rightX: applyDeadzone(rawRightX, deadzone),
    rightY: applyDeadzone(rawRightY, deadzone),
  };
}

/**
 * Compares current and previous boolean button states to emit rising/falling edges.
 */
export function detectButtonEdges(
  current: readonly boolean[],
  previous: readonly boolean[],
): GamepadButtonEdges {
  const len = Math.max(current.length, previous.length);
  const pressed: number[] = [];
  const released: number[] = [];
  const held: number[] = [];
  const nextPrevious: boolean[] = new Array(len);

  for (let i = 0; i < len; i++) {
    const now = Boolean(current[i]);
    const was = Boolean(previous[i]);
    nextPrevious[i] = now;
    if (now && !was) pressed.push(i);
    if (!now && was) released.push(i);
    if (now) held.push(i);
  }

  return { pressed, released, held, nextPrevious };
}

function readBrowserGamepad(preferredIndex: number | null): GamepadLike | null {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return null;
  }
  const pads = navigator.getGamepads();
  if (!pads) return null;
  if (preferredIndex !== null) {
    const pref = pads[preferredIndex];
    if (pref && pref.connected) return pref;
  }
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    if (pad && pad.connected) return pad;
  }
  return null;
}

export function createGamepadHelm(deadzone: number = DEFAULT_DEADZONE): GamepadHelm {
  const state: GamepadHelm = {
    connected: false,
    controllerName: '',
    activeIndex: null,
    deadzone,
    prevButtons: [],
    stickDetentDir: 0,
    stickDetentTimer: 0,
    destroy: () => {},
  };

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    const onConnect = (ev: Event): void => {
      const gp = (ev as GamepadEvent).gamepad;
      if (!gp) return;
      state.connected = true;
      state.controllerName = gp.id || 'Game Controller';
      state.activeIndex = gp.index;
    };
    const onDisconnect = (ev: Event): void => {
      const gp = (ev as GamepadEvent).gamepad;
      if (gp && state.activeIndex === gp.index) {
        state.connected = false;
        state.controllerName = '';
        state.activeIndex = null;
        state.prevButtons = [];
        state.stickDetentDir = 0;
      }
    };
    window.addEventListener('gamepadconnected', onConnect);
    window.addEventListener('gamepaddisconnected', onDisconnect);
    state.destroy = () => {
      window.removeEventListener('gamepadconnected', onConnect);
      window.removeEventListener('gamepaddisconnected', onDisconnect);
    };
  }

  return state;
}

function buttonValue(pad: GamepadLike, index: number): number {
  const btn = pad.buttons[index];
  if (!btn) return 0;
  if (Number.isFinite(btn.value)) return Math.max(0, Math.min(1, btn.value));
  return btn.pressed ? 1 : 0;
}

export function pollGamepad(
  state: GamepadHelm,
  dt: number,
  options: GamepadPollOptions = {},
): GamepadPollResult {
  const pad = options.gamepad !== undefined ? options.gamepad : readBrowserGamepad(state.activeIndex);
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;

  if (!pad || !pad.connected) {
    state.connected = false;
    state.controllerName = '';
    state.stickDetentDir = 0;
    state.stickDetentTimer = 0;
    return {
      connected: false,
      controllerName: '',
      rudderNorm: 0,
      rudderDeg: 0,
      headingNudgeDegPerSec: 0,
      throttleDelta: 0,
      thrusterNorm: 0,
      diveRateNorm: 0,
      cameraYawDegPerSec: 0,
      cameraPitchDegPerSec: 0,
      actions: [],
    };
  }

  state.connected = true;
  state.controllerName = pad.id || 'Game Controller';
  state.activeIndex = pad.index;

  const dz = options.deadzone ?? state.deadzone;
  const maxRudder = options.maxRudderDeg ?? MAX_RUDDER_DEG;
  const isSub = Boolean(options.isSubmarine);
  const hdgHold = Boolean(options.autopilotHeadingHold);

  const sticks = mapGamepadAxes(pad.axes, pad.mapping, dz);
  const currentButtons = pad.buttons.map((b) => Boolean(b && (b.pressed || b.value > 0.5)));
  const edges = detectButtonEdges(currentButtons, state.prevButtons);
  state.prevButtons = [...edges.nextPrevious];

  const pressedSet = new Set(edges.pressed);
  const heldSet = new Set(edges.held);
  const actions: GamepadAction[] = [];

  // Left Stick Y detent for Engine Order Telegraph (push up = negative Y = step ahead)
  const rawLeftY = pad.axes[1] ?? 0;
  if (rawLeftY <= -TELEGRAPH_STICK_THRESHOLD) {
    if (state.stickDetentDir !== 1) {
      actions.push({ type: 'telegraph-step', delta: 1 });
      state.stickDetentDir = 1;
      state.stickDetentTimer = TELEGRAPH_REPEAT_S;
    } else {
      state.stickDetentTimer -= safeDt;
      if (state.stickDetentTimer <= 0) {
        actions.push({ type: 'telegraph-step', delta: 1 });
        state.stickDetentTimer = TELEGRAPH_REPEAT_S;
      }
    }
  } else if (rawLeftY >= TELEGRAPH_STICK_THRESHOLD) {
    if (state.stickDetentDir !== -1) {
      actions.push({ type: 'telegraph-step', delta: -1 });
      state.stickDetentDir = -1;
      state.stickDetentTimer = TELEGRAPH_REPEAT_S;
    } else {
      state.stickDetentTimer -= safeDt;
      if (state.stickDetentTimer <= 0) {
        actions.push({ type: 'telegraph-step', delta: -1 });
        state.stickDetentTimer = TELEGRAPH_REPEAT_S;
      }
    }
  } else if (Math.abs(rawLeftY) <= TELEGRAPH_STICK_RELEASE) {
    state.stickDetentDir = 0;
    state.stickDetentTimer = 0;
  }

  // D-Pad Up (12) / Down (13) -> Telegraph step
  if (pressedSet.has(12)) actions.push({ type: 'telegraph-step', delta: 1 });
  if (pressedSet.has(13)) actions.push({ type: 'telegraph-step', delta: -1 });

  // D-Pad Left (14) / Right (15) -> Heading trim (±5°, or ±1° fine when holding RB/R1)
  const fineStep = heldSet.has(5) ? 1 : 5;
  if (pressedSet.has(14)) actions.push({ type: 'heading-trim', deltaDeg: -fineStep });
  if (pressedSet.has(15)) actions.push({ type: 'heading-trim', deltaDeg: fineStep });

  // Face & system buttons (W3C standard indices)
  if (pressedSet.has(0)) actions.push({ type: 'toggle-heading-hold' });
  if (pressedSet.has(1)) actions.push({ type: 'all-stop' });
  if (pressedSet.has(2)) actions.push({ type: 'cycle-camera' });
  if (pressedSet.has(3)) {
    actions.push(isSub ? { type: 'toggle-periscope' } : { type: 'toggle-anchor' });
  }
  if (pressedSet.has(8)) actions.push({ type: 'cycle-radar-range' });
  if (pressedSet.has(9)) actions.push({ type: 'toggle-help' });

  // Triggers (LT = 6, RT = 7) and Bumpers (LB = 4, RB = 5)
  const lt = applyDeadzone(buttonValue(pad, 6), dz, 1.3);
  const rt = applyDeadzone(buttonValue(pad, 7), dz, 1.3);
  const lbHeld = heldSet.has(4);
  const rbHeld = heldSet.has(5);

  let throttleDelta = 0;
  let diveRateNorm = 0;
  let thrusterNorm = 0;

  if (isSub && lbHeld && (lt > 0 || rt > 0)) {
    // Submarine Dive (LT = +1 deeper) / Surface (RT = -1 shallower) when holding LB/L1
    diveRateNorm = lt - rt;
  } else {
    throttleDelta = rt - lt;
    if (lbHeld && !rbHeld) thrusterNorm = -1;
    else if (rbHeld && !lbHeld) thrusterNorm = 1;
  }

  const rudderNorm = hdgHold ? 0 : sticks.leftX;
  const rudderDeg = rudderNorm * maxRudder;
  const headingNudgeDegPerSec = hdgHold ? sticks.leftX * 18 : 0;

  return {
    connected: true,
    controllerName: state.controllerName,
    rudderNorm,
    rudderDeg,
    headingNudgeDegPerSec,
    throttleDelta,
    thrusterNorm,
    diveRateNorm,
    cameraYawDegPerSec: sticks.rightX * 75,
    cameraPitchDegPerSec: sticks.rightY * 45,
    actions,
  };
}

