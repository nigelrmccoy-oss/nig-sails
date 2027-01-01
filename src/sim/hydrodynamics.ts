/**
 * 6-DOF-lite marine & submarine hydrodynamics simulation.
 * Integrates spherical Earth navigation, quadratic drag, displacement inertia,
 * rudder & thruster steering, shallow-water squat/grounding, wind leeway,
 * ocean current drift, wave motion, submarine depth/ballast, and hazard checks.
 */

import { sailThrustFraction } from './sailWind.ts';
import type { VesselSpec } from './vessels.ts';
import type { EOT, PropulsionState } from './propulsion.ts';
import { createPropulsionState, stepPropulsion } from './propulsion.ts';

export type SubState =
  | 'SURFACED'
  | 'PERISCOPE'
  | 'SUBMERGED'
  | 'TEST_DEPTH_WARN'
  | 'CRUSH_ALARM';

export interface Hazard {
  lat: number;
  lon: number;
  radiusM: number;
  name: string;
}

export interface EnvironmentSample {
  /** Positive water depth in meters (e.g. 4000 deep ocean, 12 harbour) */
  waterDepthM: number;
  /** True wind speed in knots */
  windSpeedKt: number;
  /** Meteorological wind direction (degrees true, blowing FROM) */
  windFromDeg: number;
  /** Ocean current speed in knots */
  currentSpeedKt: number;
  /** Oceanographic current set (degrees true, flowing TOWARD) */
  currentToDeg: number;
  /** Significant wave height Hs in meters */
  waveHeightM: number;
  /** Dominant wave period in seconds (optional; derived from Hs if omitted) */
  wavePeriodS?: number;
  /** Direction waves travel FROM in degrees true (defaults to windFromDeg) */
  waveFromDeg?: number;
  /** Nearby surface/subsurface hazards such as icebergs or reefs */
  hazards?: Hazard[];
}

export interface HelmInput {
  telegraph: EOT;
  /** Commanded rudder angle in degrees (+ starboard, - port) */
  rudderDeg: number;
  /** Bow thruster command (-1..1, + pushes bow to starboard) */
  bowThruster?: number;
  /** Stern thruster command (-1..1, + pushes stern to starboard) */
  sternThruster?: number;
  /** Commanded submarine depth in meters (0 = surfaced) */
  targetDepthM?: number;
  /** Nuclear reactor SCRAM toggle */
  scram?: boolean;
  /** Anchor / station-keep engagement */
  anchored?: boolean;
}

export interface VesselState {
  vesselId: string;
  lat: number;
  lon: number;
  /** True heading in degrees [0, 360) */
  headingDeg: number;
  /** Course over ground in degrees [0, 360) */
  cogDeg: number;
  /** Speed through water in knots (+ ahead, - astern) */
  stwKt: number;
  /** Speed over ground in knots (>= 0) */
  sogKt: number;
  /** Rate of turn in deg/min (+ starboard, - port) */
  rotDegPerMin: number;
  /** Commanded rudder angle in degrees */
  rudderDeg: number;
  /** Actual rudder angle after steering-gear slew rate */
  actualRudderDeg: number;
  /** Roll angle in degrees (+ starboard heel) */
  rollDeg: number;
  /** Pitch angle in degrees (+ bow up) */
  pitchDeg: number;
  /** Vertical heave displacement in meters */
  heaveM: number;
  /** Internal wave oscillator phase in radians */
  wavePhaseRad: number;
  /** Submarine submergence depth in meters (0 = surfaced) */
  depthM: number;
  /** Target submarine depth in meters */
  targetDepthM: number;
  /** Submarine dive plane angle in degrees (+ dive, - rise) */
  divePlaneDeg: number;
  /** Main ballast tank fill percentage (0 = surfaced, 100 = trimmed submerged) */
  ballastPct: number;
  /** Submarine depth regime */
  subState: SubState;
  /** Under-keel clearance in meters */
  ukcM: number;
  /** Shallow-water hydrodynamic squat in meters */
  squatM: number;
  grounded: boolean;
  groundingAlarm: string | null;
  hazardWarning: string | null;
  collision: string | null;
  propulsion: PropulsionState;
  simTimeS: number;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const EARTH_RADIUS_M = 6371000;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrap360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

function wrapLon(lon: number): number {
  let l = ((lon + 180) % 360 + 360) % 360 - 180;
  if (l === -180 && lon > 0) l = 180;
  return l;
}

function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

function steeringSlewRateDegPerSec(vessel: VesselSpec): number {
  if (vessel.id === 'rms-titanic') return 2.2;
  if (vessel.vesselClass === 'tugboat' || vessel.vesselClass === 'small-boat') return 14.0;
  if (vessel.vesselClass === 'warship' || vessel.vesselClass === 'submarine') return 6.5;
  if (vessel.displacementT >= 50000) return 2.8;
  return 4.0;
}

function computeSubState(vessel: VesselSpec, depthM: number): SubState {
  if (!vessel.isSubmarine) return 'SURFACED';
  const crush = vessel.crushDepthM ?? 450;
  const test = vessel.testDepthM ?? 240;
  const periscope = vessel.periscopeDepthM ?? 18;
  if (depthM >= crush) return 'CRUSH_ALARM';
  if (depthM >= test) return 'TEST_DEPTH_WARN';
  if (depthM > periscope + 4) return 'SUBMERGED';
  if (depthM >= 4) return 'PERISCOPE';
  return 'SURFACED';
}

export function createVesselState(
  vessel: VesselSpec,
  lat: number,
  lon: number,
  headingDeg = 0,
): VesselState {
  const hdg = wrap360(headingDeg);
  return {
    vesselId: vessel.id,
    lat: clamp(lat, -85, 85),
    lon: wrapLon(lon),
    headingDeg: hdg,
    cogDeg: hdg,
    stwKt: 0,
    sogKt: 0,
    rotDegPerMin: 0,
    rudderDeg: 0,
    actualRudderDeg: 0,
    rollDeg: 0,
    pitchDeg: 0,
    heaveM: 0,
    wavePhaseRad: 0,
    depthM: 0,
    targetDepthM: 0,
    divePlaneDeg: 0,
    ballastPct: 0,
    subState: 'SURFACED',
    ukcM: 100,
    squatM: 0,
    grounded: false,
    groundingAlarm: null,
    hazardWarning: null,
    collision: null,
    propulsion: createPropulsionState(vessel),
    simTimeS: 0,
  };
}

function stepSingle(
  state: VesselState,
  vessel: VesselSpec,
  input: HelmInput,
  env: EnvironmentSample,
  dt: number,
): VesselState {
  // 1. Propulsion plant
  const effectiveTelegraph: EOT = input.anchored ? 'STOP' : input.telegraph;
  const propulsion = stepPropulsion(state.propulsion, vessel, effectiveTelegraph, dt, {
    scram: input.scram,
    speedKt: Math.abs(state.stwKt),
  });

  // 2. Submarine depth & ballast dynamics
  let depthM = state.depthM;
  let targetDepthM = vessel.isSubmarine
    ? Math.max(0, input.targetDepthM ?? state.targetDepthM)
    : 0;
  let divePlaneDeg = 0;
  let ballastPct = state.ballastPct;
  let seabedGrounded = false;
  let seabedAlarm: string | null = null;

  if (vessel.isSubmarine) {
    const targetBallast = targetDepthM > 1 ? 100 : 0;
    const ballastRate = targetBallast > ballastPct ? 12 : 16; // %/s (blow slightly faster)
    const bDelta = targetBallast - ballastPct;
    ballastPct = clamp(
      ballastPct + Math.sign(bDelta) * Math.min(Math.abs(bDelta), ballastRate * dt),
      0,
      100,
    );

    const depthErr = targetDepthM - depthM;
    divePlaneDeg = clamp(depthErr * 0.9, -25, 25);

    // Combine hydrostatic ballast trim + hydrodynamic dive-plane lift
    const speedFactor = clamp(Math.abs(state.stwKt) / 10, 0.25, 2.2);
    const maxVerticalMps = 2.8 * speedFactor;
    const desiredVerticalMps = clamp(depthErr * 0.22, -maxVerticalMps, maxVerticalMps);
    const ballastReady = targetDepthM > 1 ? clamp(ballastPct / 40, 0.35, 1) : 1;
    depthM = Math.max(0, depthM + desiredVerticalMps * ballastReady * dt);

    // Seabed clearance check
    const maxAllowedDepth = Math.max(0, env.waterDepthM - vessel.draftM);
    if (depthM >= maxAllowedDepth && env.waterDepthM > 0) {
      depthM = maxAllowedDepth;
      if (targetDepthM + vessel.draftM >= env.waterDepthM) {
        seabedGrounded = true;
        seabedAlarm = `SEABED CONTACT — water depth ${env.waterDepthM.toFixed(1)} m (clearance 0 m); order shallower depth`;
      }
    }
  } else {
    depthM = 0;
    targetDepthM = 0;
    ballastPct = 0;
  }

  const subState = computeSubState(vessel, depthM);

  // 3. Longitudinal speed, drag, inertia, shallow-water squat & grounding
  const isSubmerged = vessel.isSubmarine && depthM >= (vessel.periscopeDepthM ?? 18) * 0.75;
  const vMaxKt =
    isSubmerged && vessel.submergedMaxSpeedKt ? vessel.submergedMaxSpeedKt : vessel.maxSpeedKt;

  // Inertia time constant scales with displacement^(1/3):
  // ~6 s for a 12 t launch, ~54 s for a destroyer, ~95 s for a liner/carrier
  const inertiaTauS = clamp(2.6 * Math.cbrt(vessel.displacementT), 6, 95);

  // Quadratic drag calibrated so steady-state stwKt = vMaxKt at thrustFrac = 1.0
  const maxAccelKtPerS = vMaxKt / inertiaTauS;
  const windSailFrac = vessel.modelId === 'sailboat' ? sailThrustFraction(env.windSpeedKt, env.windFromDeg, state.headingDeg) : 0;
  const thrustAccel = (propulsion.deliveredThrustFrac + windSailFrac) * maxAccelKtPerS;

  // Shallow water increases hydrodynamic resistance & squat (Barrass approximation)
  const depthRatio = env.waterDepthM / Math.max(0.5, vessel.draftM);
  const shallowDragFactor = !isSubmerged && depthRatio < 3 ? 1 + 0.45 * (3 - depthRatio) / 3 : 1;
  const dragAccel =
    shallowDragFactor * maxAccelKtPerS * (state.stwKt * Math.abs(state.stwKt)) / (vMaxKt * vMaxKt);

  // Tiny linear damping only at near-zero speed so vessel settles cleanly to 0 without reducing maxSpeedKt
  const lowSpeedDamp = Math.abs(state.stwKt) < 0.3 ? 0.06 * state.stwKt : 0;

  let stwKt = state.stwKt + (thrustAccel - dragAccel - lowSpeedDamp) * dt;

  // Anchor damping in anchorable depth
  const anchorHolding = Boolean(input.anchored && !vessel.isSubmarine && env.waterDepthM <= 120);
  if (anchorHolding) {
    stwKt *= Math.exp(-dt / 4);
    if (Math.abs(stwKt) < 0.02) stwKt = 0;
  }

  // Squat & grounding check
  const squatM =
    !vessel.isSubmarine && depthRatio < 3.5
      ? clamp(0.008 * state.stwKt * state.stwKt * (3.5 - depthRatio) / 3.5, 0, vessel.draftM * 0.25)
      : 0;

  const effectiveDraftM = vessel.draftM + squatM;
  const ukcM = vessel.isSubmarine
    ? env.waterDepthM - (depthM + vessel.draftM)
    : env.waterDepthM - effectiveDraftM;

  let grounded = seabedGrounded;
  let groundingAlarm: string | null = seabedAlarm;

  if (!vessel.isSubmarine && ukcM <= 0) {
    grounded = true;
    groundingAlarm = `GROUNDED — water depth ${env.waterDepthM.toFixed(1)} m <= draft ${effectiveDraftM.toFixed(1)} m; engage ASTERN to back off`;
    // Stop ahead motion gently; permit backing off astern!
    if (stwKt > 0) {
      stwKt = Math.max(0, stwKt - Math.max(1.5, stwKt * 1.2) * dt);
      if (stwKt < 0.05) stwKt = 0;
    }
    if (propulsion.deliveredThrustFrac > 0) {
      stwKt = Math.min(0, stwKt);
    }
  }

  // 4. Rudder slew & turning dynamics (water flow + prop-wash + bow/stern thrusters)
  const commandedRudder = clamp(input.rudderDeg, -vessel.rudderMaxDeg, vessel.rudderMaxDeg);
  const slewRate = steeringSlewRateDegPerSec(vessel);
  const rudderDelta = commandedRudder - state.actualRudderDeg;
  const actualRudderDeg =
    state.actualRudderDeg +
    Math.sign(rudderDelta) * Math.min(Math.abs(rudderDelta), slewRate * dt);

  const rudderNorm = actualRudderDeg / Math.max(1, vessel.rudderMaxDeg);
  const flowRatio = clamp(Math.abs(stwKt) / Math.max(3, vMaxKt * 0.65), 0, 1.15);
  // Prop-wash gives steerage when kicking ahead; Titanic center turbine locked out astern reduces astern wash
  const propWash =
    propulsion.deliveredThrustFrac > 0
      ? 0.35 * propulsion.deliveredThrustFrac
      : vessel.centerTurbineNonReversing
        ? 0.04 * Math.abs(propulsion.deliveredThrustFrac)
        : 0.14 * Math.abs(propulsion.deliveredThrustFrac);

  // Moving astern reverses rudder sign slightly
  const flowSign = stwKt >= -0.25 ? 1 : -0.55;
  const rudderAuthority = clamp(flowRatio + propWash, 0, 1.25) * flowSign;

  // Bow & stern thrusters effective below 8 kt
  const thrusterSpeedEff = clamp(1 - Math.abs(stwKt) / 8, 0, 1);
  const bowCmd = clamp(input.bowThruster ?? 0, -1, 1);
  const sternCmd = clamp(input.sternThruster ?? 0, -1, 1);
  // Realistic low-speed pivot rate (~0.3 deg/s on QM2 with 420 kN, ~4 deg/s on ASD tug)
  const bowRotDegPerSec =
    bowCmd * (vessel.bowThrusterKn / Math.max(15, Math.sqrt(vessel.displacementT))) * thrusterSpeedEff * 0.38;
  const sternRotDegPerSec =
    -sternCmd * (vessel.sternThrusterKn / Math.max(15, Math.sqrt(vessel.displacementT))) * thrusterSpeedEff * 0.38;

  const targetRotDegPerSec =
    (grounded && Math.abs(stwKt) < 0.2) || anchorHolding
      ? 0
      : rudderNorm * vessel.turnRateDegPerSec * rudderAuthority + bowRotDegPerSec + sternRotDegPerSec;

  // Smooth rotational inertia
  const rotTauS = clamp(0.18 * inertiaTauS, 0.8, 12);
  const prevRotDegPerSec = state.rotDegPerMin / 60;
  const rotDegPerSec = prevRotDegPerSec + (targetRotDegPerSec - prevRotDegPerSec) * (1 - Math.exp(-dt / rotTauS));
  const headingDeg = wrap360(state.headingDeg + rotDegPerSec * dt);
  const rotDegPerMin = rotDegPerSec * 60;

  // 5. Wind leeway & ocean current drift -> SOG / COG & spherical Earth integration
  const hdgRad = headingDeg * DEG2RAD;
  let vN_kt = stwKt * Math.cos(hdgRad);
  let vE_kt = stwKt * Math.sin(hdgRad);

  if (!anchorHolding && !(grounded && Math.abs(stwKt) < 0.05)) {
    // Wind pushes toward (windFromDeg + 180)
    const windToRad = wrap360(env.windFromDeg + 180) * DEG2RAD;
    const subWindFactor = vessel.isSubmarine ? Math.exp(-depthM / 4) : 1;
    const windage =
      vessel.vesselClass === 'small-boat'
        ? 0.045
        : vessel.vesselClass === 'aircraft-carrier' || vessel.vesselClass === 'cunard'
          ? 0.032
          : 0.022;
    const leewayKt = env.windSpeedKt * windage * subWindFactor;
    vN_kt += leewayKt * Math.cos(windToRad);
    vE_kt += leewayKt * Math.sin(windToRad);

    // Ocean current (attenuated slightly at great submarine depth)
    const currentToRad = wrap360(env.currentToDeg) * DEG2RAD;
    const subCurrentFactor = vessel.isSubmarine ? clamp(1 - depthM / 600, 0.4, 1) : 1;
    vN_kt += env.currentSpeedKt * subCurrentFactor * Math.cos(currentToRad);
    vE_kt += env.currentSpeedKt * subCurrentFactor * Math.sin(currentToRad);
  }

  const sogKt = Math.hypot(vN_kt, vE_kt);
  const cogDeg = sogKt > 0.05 ? wrap360(Math.atan2(vE_kt, vN_kt) * RAD2DEG) : headingDeg;

  // Spherical Earth position update (1 nm = 1/60 deg latitude)
  const dLat = (vN_kt * dt) / (3600 * 60);
  const nextLat = clamp(state.lat + dLat, -85, 85);
  const cosLat = Math.max(0.08, Math.cos(((state.lat + nextLat) * 0.5) * DEG2RAD));
  const dLon = (vE_kt * dt) / (3600 * 60 * cosLat);
  const nextLon = wrapLon(state.lon + dLon);

  // 6. Wave-driven roll, pitch, heave (damped exponentially when submarine dives below wave zone)
  const wavePeriodS = Math.max(3, env.wavePeriodS ?? 4.5 + 1.8 * Math.sqrt(Math.max(0, env.waveHeightM)));
  const wavePhaseRad = (state.wavePhaseRad + (2 * Math.PI * dt) / wavePeriodS) % (2 * Math.PI);
  const subWaveAtten = vessel.isSubmarine ? Math.exp(-depthM / 12) : 1;
  const sizeDamping = clamp(18 / Math.cbrt(vessel.displacementT), 0.18, 1.4);

  const waveFromRad = wrap360(env.waveFromDeg ?? env.windFromDeg) * DEG2RAD;
  const relWaveRad = waveFromRad - hdgRad;
  const beamSeaFactor = Math.abs(Math.sin(relWaveRad));
  const headSeaFactor = Math.abs(Math.cos(relWaveRad));

  const heelFromTurnDeg = clamp(-rotDegPerSec * Math.abs(stwKt) * 0.06, -10, 10);
  const waveRollAmp = env.waveHeightM * 3.8 * sizeDamping * (0.35 + 0.65 * beamSeaFactor) * subWaveAtten;
  const wavePitchAmp = env.waveHeightM * 1.9 * sizeDamping * (0.3 + 0.7 * headSeaFactor) * subWaveAtten;
  const heaveAmp = env.waveHeightM * 0.42 * clamp(sizeDamping, 0.25, 1.0) * subWaveAtten;

  const rollDeg = clamp(waveRollAmp * Math.sin(wavePhaseRad) + heelFromTurnDeg, -38, 38);
  const pitchDeg = clamp(
    wavePitchAmp * Math.cos(wavePhaseRad) - (vessel.isSubmarine ? divePlaneDeg * 0.45 : 0),
    -25,
    25,
  );
  const heaveM = heaveAmp * Math.sin(wavePhaseRad + Math.PI / 4);

  // 7. Hazard / iceberg proximity & collision check
  let hazardWarning: string | null = null;
  let collision: string | null = null;
  if (env.hazards && env.hazards.length > 0) {
    let closestWarnDist = Infinity;
    for (const h of env.hazards) {
      const distM = distanceMeters(nextLat, nextLon, h.lat, h.lon);
      const hitDistM = h.radiusM + vessel.beamM * 0.5;
      const warnDistM = h.radiusM + Math.max(500, vessel.lengthM * 3);
      if (distM <= hitDistM) {
        collision = `COLLISION with ${h.name} (distance ${Math.round(distM)} m)`;
        stwKt *= 0.2;
      } else if (distM <= warnDistM && distM < closestWarnDist) {
        closestWarnDist = distM;
        hazardWarning = `HAZARD PROXIMITY: ${h.name} at ${Math.round(distM)} m`;
      }
    }
  }

  return {
    vesselId: vessel.id,
    lat: nextLat,
    lon: nextLon,
    headingDeg,
    cogDeg,
    stwKt,
    sogKt,
    rotDegPerMin,
    rudderDeg: commandedRudder,
    actualRudderDeg,
    rollDeg,
    pitchDeg,
    heaveM,
    wavePhaseRad,
    depthM,
    targetDepthM,
    divePlaneDeg,
    ballastPct,
    subState,
    ukcM,
    squatM,
    grounded,
    groundingAlarm,
    hazardWarning,
    collision,
    propulsion,
    simTimeS: state.simTimeS + dt,
  };
}

export function stepVessel(
  state: VesselState,
  vessel: VesselSpec,
  input: HelmInput,
  env: EnvironmentSample,
  dt: number,
): VesselState {
  if (dt <= 0) return state;
  // Sub-step large time deltas so steering & integration stay stable
  const maxStep = 0.5;
  if (dt <= maxStep) {
    return stepSingle(state, vessel, input, env, dt);
  }
  const steps = Math.ceil(dt / maxStep);
  const subDt = dt / steps;
  let cur = state;
  for (let i = 0; i < steps; i++) {
    cur = stepSingle(cur, vessel, input, env, subDt);
  }
  return cur;
}
