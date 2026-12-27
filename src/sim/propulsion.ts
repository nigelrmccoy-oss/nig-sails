/**
 * Authentic Engine Order Telegraph (EOT) and marine propulsion plant simulation.
 * Supports coal-fired steam (including Titanic's non-reversing center turbine),
 * oil-fired steam, diesel, diesel-electric, gas turbine, and nuclear PWR plants.
 */

import type { PropulsionType, VesselSpec } from './vessels.ts';

export type EOT =
  | 'FULL_ASTERN'
  | 'HALF_ASTERN'
  | 'SLOW_ASTERN'
  | 'DEAD_SLOW_ASTERN'
  | 'STOP'
  | 'DEAD_SLOW_AHEAD'
  | 'SLOW_AHEAD'
  | 'HALF_AHEAD'
  | 'FULL_AHEAD'
  | 'FLANK';

export const EOT_ORDER: readonly EOT[] = [
  'FULL_ASTERN',
  'HALF_ASTERN',
  'SLOW_ASTERN',
  'DEAD_SLOW_ASTERN',
  'STOP',
  'DEAD_SLOW_AHEAD',
  'SLOW_AHEAD',
  'HALF_AHEAD',
  'FULL_AHEAD',
  'FLANK',
] as const;

export const EOT_TARGET_FRAC: Record<EOT, number> = {
  FULL_ASTERN: -1.0,
  HALF_ASTERN: -0.6,
  SLOW_ASTERN: -0.35,
  DEAD_SLOW_ASTERN: -0.15,
  STOP: 0.0,
  DEAD_SLOW_AHEAD: 0.15,
  SLOW_AHEAD: 0.35,
  HALF_AHEAD: 0.6,
  FULL_AHEAD: 0.88,
  FLANK: 1.0,
};

export const EOT_LABELS: Record<EOT, string> = {
  FULL_ASTERN: 'Full Astern',
  HALF_ASTERN: 'Half Astern',
  SLOW_ASTERN: 'Slow Astern',
  DEAD_SLOW_ASTERN: 'Dead Slow Astern',
  STOP: 'Stop',
  DEAD_SLOW_AHEAD: 'Dead Slow Ahead',
  SLOW_AHEAD: 'Slow Ahead',
  HALF_AHEAD: 'Half Ahead',
  FULL_AHEAD: 'Full Ahead',
  FLANK: 'Flank',
};

export interface PropulsionState {
  telegraph: EOT;
  /** Signed delivered thrust fraction (-1..1) */
  deliveredThrustFrac: number;
  /** Signed shaft RPM (+ ahead, - astern) */
  shaftRpm: number;
  /** Number of shafts currently delivering thrust */
  activeShafts: number;
  /** Boiler or steam-generator pressure in bar (0 for non-steam plants) */
  boilerBar: number;
  /** Nuclear thermal output in MWt (0 for non-nuclear plants) */
  reactorMwt: number;
  /** Primary coolant (nuclear) or engine/exhaust temp in °C */
  coolantTempC: number;
  /** Nuclear reactor SCRAM trip state */
  scram: boolean;
  /** Remaining fuel in metric tonnes (Infinity for nuclear) */
  fuelRemainingT: number;
  /** Current fuel burn in metric tonnes/hour (0 for nuclear) */
  fuelBurnTPerHr: number;
  /** Estimated remaining range in nautical miles (Infinity for nuclear) */
  rangeNm: number;
  /** Human-readable plant telemetry status line */
  statusLine: string;
}

export interface PropulsionStepOptions {
  scram?: boolean;
  /** Current vessel speed through water in knots (used for range estimate) */
  speedKt?: number;
}

/** First-order spool-up time constant (seconds) by propulsion plant type */
const SPOOL_TAU_S: Record<PropulsionType, number> = {
  'steam-coal': 48,
  'steam-oil': 24,
  'diesel-electric': 9,
  diesel: 7,
  'gas-turbine': 4.5,
  'nuclear-pwr': 12,
};

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function approach(current: number, target: number, tauS: number, dt: number): number {
  if (tauS <= 0 || dt <= 0) return target;
  const alpha = 1 - Math.exp(-dt / tauS);
  return current + (target - current) * alpha;
}

function buildStatusLine(
  vessel: VesselSpec,
  thrustFrac: number,
  activeShafts: number,
  boilerBar: number,
  reactorMwt: number,
  coolantTempC: number,
  scram: boolean,
  outOfFuel: boolean,
): string {
  const pct = Math.round(Math.abs(thrustFrac) * 100);
  const dir = thrustFrac > 0.01 ? 'AHD' : thrustFrac < -0.01 ? 'ASTN' : 'STOP';

  if (vessel.propulsionType === 'nuclear-pwr') {
    if (scram) {
      return `REACTOR SCRAMMED | Decay ${reactorMwt.toFixed(1)} MWt | T_avg ${Math.round(coolantTempC)}°C | SG ${boilerBar.toFixed(1)} bar`;
    }
    return `PWR ${Math.round(reactorMwt)}/${vessel.reactorMaxMwt ?? 210} MWt | T_avg ${Math.round(coolantTempC)}°C | SG ${boilerBar.toFixed(1)} bar | ${dir} ${pct}%`;
  }

  if (outOfFuel) {
    return `OUT OF FUEL — PLANT DEAD | ${vessel.propulsionType.toUpperCase()}`;
  }

  if (vessel.propulsionType === 'steam-coal') {
    if (vessel.centerTurbineNonReversing && thrustFrac < -0.01) {
      return `Steam ${boilerBar.toFixed(1)} bar | Center LP turbine locked out astern (${activeShafts}/${vessel.shaftCount} shafts) | ${dir} ${pct}%`;
    }
    return `Coal Steam ${boilerBar.toFixed(1)} bar | ${activeShafts}/${vessel.shaftCount} shafts | ${dir} ${pct}%`;
  }

  if (vessel.propulsionType === 'steam-oil') {
    return `Oil Steam ${boilerBar.toFixed(1)} bar | ${activeShafts}/${vessel.shaftCount} shafts | ${dir} ${pct}%`;
  }

  if (vessel.propulsionType === 'gas-turbine') {
    return `COGAG/CODOG GT | EGT ${Math.round(coolantTempC)}°C | ${activeShafts}/${vessel.shaftCount} shafts | ${dir} ${pct}%`;
  }

  if (vessel.propulsionType === 'diesel-electric') {
    return `Diesel-Electric Pods | Bus ${pct}% | Cool ${Math.round(coolantTempC)}°C | ${dir}`;
  }

  return `Marine Diesel | Cool ${Math.round(coolantTempC)}°C | ${activeShafts}/${vessel.shaftCount} shafts | ${dir} ${pct}%`;
}

export function createPropulsionState(vessel: VesselSpec): PropulsionState {
  const isNuclear = vessel.propulsionType === 'nuclear-pwr';
  const isSteam = vessel.propulsionType === 'steam-coal' || vessel.propulsionType === 'steam-oil';
  const maxBar = vessel.boilerMaxBar ?? (isNuclear ? 62 : isSteam ? 20 : 0);
  const idleBar = isNuclear ? maxBar * 0.88 : isSteam ? maxBar * 0.72 : 0;
  const idleReactorMwt = isNuclear ? (vessel.reactorMaxMwt ?? 210) * 0.12 : 0;
  const idleTemp = isNuclear
    ? 288
    : vessel.propulsionType === 'gas-turbine'
      ? 310
      : isSteam
        ? 195
        : 76;

  return {
    telegraph: 'STOP',
    deliveredThrustFrac: 0,
    shaftRpm: 0,
    activeShafts: vessel.shaftCount,
    boilerBar: idleBar,
    reactorMwt: idleReactorMwt,
    coolantTempC: idleTemp,
    scram: false,
    fuelRemainingT: vessel.fuelCapacityT,
    fuelBurnTPerHr: 0,
    rangeNm: isNuclear ? Infinity : Infinity,
    statusLine: buildStatusLine(
      vessel,
      0,
      vessel.shaftCount,
      idleBar,
      idleReactorMwt,
      idleTemp,
      false,
      false,
    ),
  };
}

export function stepPropulsion(
  state: PropulsionState,
  vessel: VesselSpec,
  telegraph: EOT,
  dt: number,
  options: PropulsionStepOptions = {},
): PropulsionState {
  const safeDt = Math.max(0, dt);
  const isNuclear = vessel.propulsionType === 'nuclear-pwr';
  const isSteam = vessel.propulsionType === 'steam-coal' || vessel.propulsionType === 'steam-oil';
  const scram = isNuclear ? (options.scram ?? state.scram) : false;

  const outOfFuel = !isNuclear && state.fuelRemainingT <= 0;

  let rawTarget = EOT_TARGET_FRAC[telegraph];
  if (rawTarget < 0) {
    rawTarget *= vessel.asternFactor;
  }

  // Authentic Titanic center-turbine non-reversing rule
  let activeShafts = vessel.shaftCount;
  if (vessel.centerTurbineNonReversing && rawTarget < -0.001) {
    activeShafts = Math.max(1, vessel.shaftCount - 1);
    const maxAsternWithWingShafts = Math.min(vessel.asternFactor, activeShafts / vessel.shaftCount);
    rawTarget = Math.max(rawTarget, -maxAsternWithWingShafts);
  }

  if (scram || outOfFuel) {
    rawTarget = 0;
  }

  // Reversing heavy steam plants takes extra time (valves & inertia)
  let tauS = SPOOL_TAU_S[vessel.propulsionType];
  if (isSteam && state.deliveredThrustFrac * rawTarget < 0) {
    tauS *= 1.35;
  }
  if (scram) {
    tauS = 6;
  }

  // Boiler pressure dynamics for steam & nuclear secondary loop
  const maxBar = vessel.boilerMaxBar ?? (isNuclear ? 62 : isSteam ? 20 : 0);
  const loadDemand = Math.abs(rawTarget);
  let boilerBar = state.boilerBar;
  let reactorMwt = state.reactorMwt;
  let coolantTempC = state.coolantTempC;

  if (isNuclear) {
    const maxMwt = vessel.reactorMaxMwt ?? 210;
    const targetMwt = scram ? maxMwt * 0.025 : maxMwt * (0.12 + 0.88 * loadDemand);
    reactorMwt = approach(state.reactorMwt, targetMwt, scram ? 3.5 : 10, safeDt);
    const targetBar = scram ? maxBar * 0.45 : maxBar * (0.86 + 0.14 * loadDemand);
    boilerBar = approach(state.boilerBar, targetBar, 14, safeDt);
    const targetTemp = scram ? 245 : 286 + 38 * (reactorMwt / maxMwt);
    coolantTempC = approach(state.coolantTempC, targetTemp, 16, safeDt);
  } else if (isSteam) {
    const targetBar = outOfFuel ? 0 : maxBar * (0.68 + 0.32 * loadDemand);
    const boilerTau = vessel.propulsionType === 'steam-coal' ? 55 : 26;
    boilerBar = approach(state.boilerBar, targetBar, boilerTau, safeDt);
    const targetTemp = outOfFuel ? 60 : 185 + 115 * (boilerBar / Math.max(1, maxBar));
    coolantTempC = approach(state.coolantTempC, targetTemp, 30, safeDt);
  } else if (vessel.propulsionType === 'gas-turbine') {
    const targetTemp = outOfFuel ? 40 : 300 + 360 * loadDemand;
    coolantTempC = approach(state.coolantTempC, targetTemp, 6, safeDt);
    boilerBar = 0;
  } else {
    const targetTemp = outOfFuel ? 40 : 74 + 22 * loadDemand;
    coolantTempC = approach(state.coolantTempC, targetTemp, 18, safeDt);
    boilerBar = 0;
  }

  // Steam pressure gates peak thrust on steam plants
  const steamAvailability = isSteam && maxBar > 0 ? clamp(boilerBar / (maxBar * 0.82), 0.25, 1.0) : 1.0;
  const gatedTarget = rawTarget * steamAvailability;

  const deliveredThrustFrac = clamp(
    approach(state.deliveredThrustFrac, gatedTarget, tauS, safeDt),
    -1,
    1,
  );

  // If actually still moving astern on Titanic, report locked-out center shaft
  if (vessel.centerTurbineNonReversing && deliveredThrustFrac < -0.01) {
    activeShafts = Math.max(1, vessel.shaftCount - 1);
  } else if (deliveredThrustFrac >= -0.01 && rawTarget >= -0.001) {
    activeShafts = vessel.shaftCount;
  }

  const shaftRpm = deliveredThrustFrac * vessel.maxRpm;

  // Fuel burn (cubic-ish marine propulsion curve + 5% hotel load)
  let fuelBurnTPerHr = 0;
  let fuelRemainingT = state.fuelRemainingT;
  if (!isNuclear && !outOfFuel) {
    const powerLoad = Math.abs(deliveredThrustFrac);
    fuelBurnTPerHr = vessel.burnRateAtFullTPerHr * (0.05 + 0.95 * Math.pow(powerLoad, 1.8));
    fuelRemainingT = Math.max(0, state.fuelRemainingT - (fuelBurnTPerHr * safeDt) / 3600);
  }

  const effectiveSpeedKt = Math.max(0, options.speedKt ?? Math.abs(deliveredThrustFrac) * vessel.maxSpeedKt);
  const rangeNm = isNuclear
    ? Infinity
    : fuelRemainingT <= 0
      ? 0
      : fuelBurnTPerHr > 1e-6 && effectiveSpeedKt > 0.25
        ? (fuelRemainingT / fuelBurnTPerHr) * effectiveSpeedKt
        : Infinity;

  const statusLine = buildStatusLine(
    vessel,
    deliveredThrustFrac,
    activeShafts,
    boilerBar,
    reactorMwt,
    coolantTempC,
    scram,
    !isNuclear && fuelRemainingT <= 0,
  );

  return {
    telegraph,
    deliveredThrustFrac,
    shaftRpm,
    activeShafts,
    boilerBar,
    reactorMwt,
    coolantTempC,
    scram,
    fuelRemainingT,
    fuelBurnTPerHr,
    rangeNm,
    statusLine,
  };
}
