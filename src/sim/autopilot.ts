/**
 * World harbours catalog, great-circle navigation math, and marine autopilot.
 * Supports Heading Hold, Speed Hold, Waypoint/Route tracking with auto-advance,
 * Submarine Depth Hold, and Anchor / Station-Keep.
 */

import type { VesselSpec } from './vessels.ts';
import type { EOT } from './propulsion.ts';
import { EOT_ORDER, EOT_TARGET_FRAC } from './propulsion.ts';
import type { VesselState } from './hydrodynamics.ts';

export interface HarbourPreset {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
  /** Outbound channel heading in degrees true */
  headingDeg: number;
  /** Typical navigable channel depth in meters */
  depthM: number;
  notes: string;
}

export const WORLD_HARBOURS: readonly HarbourPreset[] = [
  { id: 'halifax', name: 'Halifax', region: 'Nova Scotia, Canada', lat: 44.635, lon: -63.562, headingDeg: 150, depthM: 22, notes: 'Deep ice-free Atlantic harbour; homeport of HMCS Halifax.' },
  { id: 'new-york', name: 'New York Upper Bay', region: 'New York, USA', lat: 40.680, lon: -74.040, headingDeg: 185, depthM: 17, notes: 'Ambrose Channel approach past Staten Island and Verrazzano Narrows.' },
  { id: 'southampton', name: 'Southampton', region: 'United Kingdom', lat: 50.885, lon: -1.395, headingDeg: 140, depthM: 15, notes: 'Historic transatlantic liner terminal for RMS Titanic and RMS Queen Mary 2.' },
  { id: 'cherbourg', name: 'Cherbourg', region: 'Normandy, France', lat: 49.662, lon: -1.622, headingDeg: 350, depthM: 16, notes: 'Deep artificial roadstead on the English Channel.' },
  { id: 'duluth-superior', name: 'Duluth-Superior', region: 'Lake Superior, USA', lat: 46.779, lon: -92.075, headingDeg: 62, depthM: 11, notes: 'Western Lake Superior ore & grain port for 1,000-ft lake freighters.' },
  { id: 'whitefish-bay', name: 'Whitefish Bay / Soo Locks', region: 'Lake Superior, USA/Canada', lat: 46.505, lon: -84.620, headingDeg: 325, depthM: 14, notes: 'Approach to St. Marys River and the Soo Locks; sheltered bay of November 1975.' },
  { id: 'norfolk', name: 'Norfolk Naval Base', region: 'Virginia, USA', lat: 36.948, lon: -76.345, headingDeg: 345, depthM: 16.5, notes: 'Hampton Roads — Atlantic Fleet homeport for CVN-78 and DDG-51.' },
  { id: 'pearl-harbor', name: 'Pearl Harbor', region: 'Hawaii, USA', lat: 21.318, lon: -157.958, headingDeg: 195, depthM: 15, notes: 'Pacific Fleet naval base and submarine base on Oahu.' },
  { id: 'gibraltar', name: 'Gibraltar', region: 'Strait of Gibraltar', lat: 36.132, lon: -5.378, headingDeg: 255, depthM: 35, notes: 'Strategic gateway between the Atlantic Ocean and Mediterranean Sea.' },
  { id: 'suez', name: 'Suez', region: 'Red Sea / Suez Canal, Egypt', lat: 29.915, lon: 32.558, headingDeg: 175, depthM: 22, notes: 'Southern anchorage and approach to the Suez Canal.' },
  { id: 'panama-canal', name: 'Panama Canal', region: 'Gulf of Panama', lat: 8.905, lon: -79.555, headingDeg: 160, depthM: 18, notes: 'Pacific entrance at Balboa leading to Miraflores Locks.' },
  { id: 'singapore', name: 'Singapore', region: 'Singapore Strait', lat: 1.240, lon: 103.825, headingDeg: 250, depthM: 24, notes: 'One of the world’s busiest deep-water shipping crossroads.' },
  { id: 'tokyo-bay', name: 'Tokyo Bay', region: 'Japan', lat: 35.470, lon: 139.775, headingDeg: 190, depthM: 20, notes: 'Uraga Channel approach serving Yokohama, Yokosuka, and Tokyo.' },
  { id: 'sydney', name: 'Sydney', region: 'New South Wales, Australia', lat: -33.848, lon: 151.245, headingDeg: 65, depthM: 20, notes: 'Port Jackson deep-water harbour inside Sydney Heads.' },
  { id: 'reykjavik', name: 'Reykjavik', region: 'Iceland', lat: 64.165, lon: -21.925, headingDeg: 315, depthM: 16, notes: 'North Atlantic sub-polar harbour on Faxaflói Bay.' },
  { id: 'brest', name: 'Brest', region: 'Brittany, France', lat: 48.362, lon: -4.495, headingDeg: 235, depthM: 24, notes: 'Deep natural roadstead opening onto the Celtic Sea and Bay of Biscay.' },
  { id: 'cape-town', name: 'Cape Town', region: 'South Africa', lat: -33.890, lon: 18.435, headingDeg: 330, depthM: 18, notes: 'Table Bay harbour near the Cape of Good Hope.' },
  { id: 'vancouver', name: 'Vancouver', region: 'British Columbia, Canada', lat: 49.305, lon: -123.165, headingDeg: 280, depthM: 25, notes: 'Burrard Inlet & English Bay deep-water Pacific port.' },
  { id: 'st-johns', name: "St. John's NL", region: 'Newfoundland, Canada', lat: 47.562, lon: -52.675, headingDeg: 100, depthM: 18, notes: 'Historic North Atlantic harbour approached through The Narrows near Iceberg Alley.' },
  { id: 'portsmouth', name: 'Portsmouth UK', region: 'United Kingdom', lat: 50.785, lon: -1.112, headingDeg: 175, depthM: 15, notes: 'Royal Navy historic dockyard opening onto the Solent.' },
] as const;

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const EARTH_RADIUS_NM = 3440.065;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrap360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

/** Shortest signed angular difference (target - current) in (-180, 180] */
export function angleDiffDeg(targetDeg: number, currentDeg: number): number {
  let d = (targetDeg - currentDeg + 540) % 360 - 180;
  if (d <= -180) d += 360;
  return d;
}

/** Great-circle distance in nautical miles (Haversine formula) */
export function haversineNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_NM * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

/** Initial great-circle true bearing from (lat1, lon1) to (lat2, lon2) in [0, 360) */
export function initialBearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const phi1 = lat1 * DEG2RAD;
  const phi2 = lat2 * DEG2RAD;
  const dLam = (lon2 - lon1) * DEG2RAD;
  const y = Math.sin(dLam) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLam);
  return wrap360(Math.atan2(y, x) * RAD2DEG);
}

/**
 * Signed cross-track error in nautical miles from the great-circle leg (from -> to).
 * Positive = vessel is to the right (starboard) of the track; negative = left (port).
 */
export function crossTrackErrorNm(
  lat: number,
  lon: number,
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
): number {
  const delta13 = haversineNm(fromLat, fromLon, lat, lon) / EARTH_RADIUS_NM;
  const theta13 = initialBearingDeg(fromLat, fromLon, lat, lon) * DEG2RAD;
  const theta12 = initialBearingDeg(fromLat, fromLon, toLat, toLon) * DEG2RAD;
  const sinXte = clamp(Math.sin(delta13) * Math.sin(theta13 - theta12), -1, 1);
  return Math.asin(sinXte) * EARTH_RADIUS_NM;
}

export interface Waypoint {
  lat: number;
  lon: number;
  name: string;
}

export interface AutopilotState {
  hdgHold: boolean;
  targetHeadingDeg: number;
  spdHold: boolean;
  targetSpeedKt: number;
  routeActive: boolean;
  route: Waypoint[];
  activeWaypointIndex: number;
  /** Origin point of the active leg for cross-track error computation */
  prevWaypoint?: { lat: number; lon: number };
  depthHold: boolean;
  targetDepthM: number;
  anchored: boolean;
}

export interface AutopilotCommand {
  rudderCmd: number;
  telegraphCmd?: EOT;
  targetDepthCmd?: number;
  activeWaypointDistNm?: number;
  xteNm?: number;
  etaHours?: number;
  /** Updated autopilot state (reflecting any waypoint auto-advance) */
  nextState: AutopilotState;
}

export function createAutopilotState(initial: Partial<AutopilotState> = {}): AutopilotState {
  return {
    hdgHold: false,
    targetHeadingDeg: 0,
    spdHold: false,
    targetSpeedKt: 0,
    routeActive: false,
    route: [],
    activeWaypointIndex: 0,
    prevWaypoint: undefined,
    depthHold: false,
    targetDepthM: 0,
    anchored: false,
    ...initial,
  };
}

function chooseTelegraphForSpeed(targetSpeedKt: number, currentStwKt: number, maxSpeedKt: number): EOT {
  if (Math.abs(targetSpeedKt) < 0.25) return 'STOP';
  // Quadratic drag feedforward: steady-state thrust fraction ~ (v / vMax)^2
  const speedRatio = clamp(targetSpeedKt / Math.max(1, maxSpeedKt), -1, 1);
  const baseFrac = Math.sign(speedRatio) * speedRatio * speedRatio;
  const errFrac = (targetSpeedKt - currentStwKt) / Math.max(2, maxSpeedKt);
  const desiredFrac = clamp(baseFrac + errFrac * 1.1, -1, 1);

  let best: EOT = 'STOP';
  let bestDist = Infinity;
  for (const eot of EOT_ORDER) {
    const d = Math.abs(EOT_TARGET_FRAC[eot] - desiredFrac);
    if (d < bestDist) {
      bestDist = d;
      best = eot;
    }
  }
  return best;
}

export function stepAutopilot(
  ap: AutopilotState,
  vesselState: VesselState,
  vessel: VesselSpec,
  _dt: number,
): AutopilotCommand {
  let nextState: AutopilotState = { ...ap };

  if (ap.anchored) {
    return {
      rudderCmd: 0,
      telegraphCmd: 'STOP',
      targetDepthCmd: vessel.isSubmarine ? 0 : undefined,
      nextState,
    };
  }

  let desiredHeadingDeg: number | null = null;
  let activeWaypointDistNm: number | undefined;
  let xteNm: number | undefined;
  let etaHours: number | undefined;

  // 1. Waypoint / Route Tracking with auto-advance within 0.5 nm
  if (nextState.routeActive && nextState.route.length > 0 && nextState.activeWaypointIndex < nextState.route.length) {
    let idx = nextState.activeWaypointIndex;
    let prevWp = nextState.prevWaypoint;

    while (idx < nextState.route.length) {
      const wp = nextState.route[idx];
      const dist = haversineNm(vesselState.lat, vesselState.lon, wp.lat, wp.lon);
      if (dist <= 0.5) {
        prevWp = { lat: wp.lat, lon: wp.lon };
        idx++;
      } else {
        break;
      }
    }

    if (idx >= nextState.route.length) {
      // Arrived at final waypoint: deactivate route and hold current heading
      nextState = {
        ...nextState,
        routeActive: false,
        activeWaypointIndex: idx,
        prevWaypoint: prevWp,
        hdgHold: true,
        targetHeadingDeg: vesselState.headingDeg,
      };
      desiredHeadingDeg = vesselState.headingDeg;
    } else {
      const wp = nextState.route[idx];
      nextState = {
        ...nextState,
        activeWaypointIndex: idx,
        prevWaypoint: prevWp,
      };
      activeWaypointDistNm = haversineNm(vesselState.lat, vesselState.lon, wp.lat, wp.lon);
      const bearingToWp = initialBearingDeg(vesselState.lat, vesselState.lon, wp.lat, wp.lon);
      if (prevWp) {
        xteNm = crossTrackErrorNm(
          vesselState.lat,
          vesselState.lon,
          prevWp.lat,
          prevWp.lon,
          wp.lat,
          wp.lon,
        );
      } else {
        xteNm = 0;
      }
      const xteCorrectionDeg = clamp(-xteNm * 15, -25, 25);
      desiredHeadingDeg = wrap360(bearingToWp + xteCorrectionDeg);
      if (vesselState.sogKt > 0.5) {
        etaHours = activeWaypointDistNm / vesselState.sogKt;
      }
    }
  } else if (nextState.hdgHold) {
    desiredHeadingDeg = wrap360(nextState.targetHeadingDeg);
  }

  // 2. PD Heading Controller -> rudderCmd
  let rudderCmd = 0;
  if (desiredHeadingDeg !== null) {
    const hdgErr = angleDiffDeg(desiredHeadingDeg, vesselState.headingDeg);
    const rotDegPerSec = vesselState.rotDegPerMin / 60;
    const kp = 1.15;
    const kd = 2.6;
    rudderCmd = clamp(kp * hdgErr - kd * rotDegPerSec, -vessel.rudderMaxDeg, vessel.rudderMaxDeg);
  }

  // 3. Speed Hold -> telegraphCmd
  let telegraphCmd: EOT | undefined;
  if (nextState.spdHold) {
    const isSubmerged =
      vessel.isSubmarine && vesselState.depthM >= (vessel.periscopeDepthM ?? 18) * 0.75;
    const maxKt =
      isSubmerged && vessel.submergedMaxSpeedKt ? vessel.submergedMaxSpeedKt : vessel.maxSpeedKt;
    telegraphCmd = chooseTelegraphForSpeed(nextState.targetSpeedKt, vesselState.stwKt, maxKt);
  }

  // 4. Submarine Depth Hold -> targetDepthCmd
  let targetDepthCmd: number | undefined;
  if (vessel.isSubmarine && nextState.depthHold) {
    const safeMax = vessel.testDepthM ?? 240;
    targetDepthCmd = clamp(nextState.targetDepthM, 0, safeMax);
  }

  return {
    rudderCmd,
    telegraphCmd,
    targetDepthCmd,
    activeWaypointDistNm,
    xteNm,
    etaHours,
    nextState,
  };
}
