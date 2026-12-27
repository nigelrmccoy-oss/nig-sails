/**
 * Streaming 3D Harbour, Pier, Crane, Ore Dock, Lighthouse, Breakwater & IALA Channel Buoy
 * scenery builder for nig-sails.
 *
 * Automatically streams detailed, lightweight 3D harbour structures within 14 nm of any of the
 * 20 WORLD_HARBOURS and disposes them cleanly when sailing into open ocean.
 *
 * Pure layout and IALA buoyage helpers (ialaRegionForCoord, classifyHarbour, nearestHarbourWithinNm,
 * buildHarbourLayout) are completely WebGL-free for unit testing in Node.
 */

import * as Cesium from 'cesium';
import { haversineNm, WORLD_HARBOURS, type HarbourPreset } from './autopilot.ts';

export type IalaRegion = 'A' | 'B';

export type HarbourClass = 'great-lakes' | 'container-liner' | 'naval';

export type HarbourStructureKind =
  | 'pier'
  | 'quay'
  | 'seawall'
  | 'breakwater'
  | 'beacon-light'
  | 'gantry-crane'
  | 'container-stack'
  | 'terminal-shed'
  | 'ore-dock'
  | 'grain-elevator'
  | 'bulk-unloader'
  | 'naval-crane'
  | 'drydock'
  | 'lighthouse-tower'
  | 'lighthouse-lantern'
  | 'channel-buoy';

export interface HarbourStructureSpec {
  id: string;
  kind: HarbourStructureKind;
  label: string;
  lat: number;
  lon: number;
  headingDeg: number;
  lengthM: number;
  widthM: number;
  heightM: number;
  baseElevationM: number;
  colorHex: string;
  accentHex?: string;
  lightColorHex?: string;
  buoySide?: 'port' | 'starboard';
  buoyShape?: 'can' | 'conical';
}

export interface HarbourLayout {
  harbourId: string;
  harbourName: string;
  harbourClass: HarbourClass;
  ialaRegion: IalaRegion;
  centerLat: number;
  centerLon: number;
  outboundHeadingDeg: number;
  structures: HarbourStructureSpec[];
  buoys: HarbourStructureSpec[];
}

export interface HarbourVisualsController {
  update(vesselLat: number, vesselLon: number, timeSec: number): void;
  getActiveHarbourId(): string | null;
  destroy(): void;
}

const STREAM_RADIUS_NM = 14;
const DEG2RAD = Math.PI / 180;

const GREAT_LAKES_IDS = new Set(['duluth-superior', 'whitefish-bay']);
const NAVAL_BASE_IDS = new Set(['norfolk', 'pearl-harbor', 'portsmouth', 'brest']);

function wrap360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/**
 * Offset (lat, lon) in local harbour coordinates:
 * - alongOutboundM: +m along outbound channel heading, -m astern into inner harbour
 * - starboardOutboundM: +m to starboard of outbound heading, -m to port of outbound heading
 */
function harbourLocalOffset(
  centerLat: number,
  centerLon: number,
  outboundHeadingDeg: number,
  alongOutboundM: number,
  starboardOutboundM: number
): { lat: number; lon: number } {
  const hdgRad = outboundHeadingDeg * DEG2RAD;
  const fwdE = Math.sin(hdgRad);
  const fwdN = Math.cos(hdgRad);
  const stbdE = Math.cos(hdgRad);
  const stbdN = -Math.sin(hdgRad);

  const eastM = fwdE * alongOutboundM + stbdE * starboardOutboundM;
  const northM = fwdN * alongOutboundM + stbdN * starboardOutboundM;

  const dLat = northM / 111_320;
  const cosLat = Math.max(0.15, Math.cos(centerLat * DEG2RAD));
  const dLon = eastM / (111_320 * cosLat);
  return { lat: centerLat + dLat, lon: centerLon + dLon };
}

/**
 * Determine IALA Maritime Buoyage System region for a geographic coordinate:
 * - Region B ("Red Right Returning" — red conical starboard, green can port):
 *   The Americas, Hawaii, Japan, South Korea, and the Philippines.
 * - Region A ("Green Right Returning" — green conical starboard, red can port):
 *   Europe, UK, Africa, Middle East, Southeast Asia (incl. Singapore), and Australia/NZ.
 */
export function ialaRegionForCoord(lat: number, lon: number): IalaRegion {
  // Normalize longitude to [-180, 180]
  let nLon = ((lon + 180) % 360 + 360) % 360 - 180;
  if (nLon === -180 && lon > 0) nLon = 180;

  // Americas & Hawaii (excludes Iceland/Reykjavik at -21.9° and Europe/Africa)
  if (nLon >= -170 && nLon <= -30) {
    return 'B';
  }

  // Japan, South Korea, Philippines
  if (lat >= 4 && lat <= 46 && nLon >= 116 && nLon <= 150) {
    return 'B';
  }

  return 'A';
}

/** Classify a harbour preset into Great Lakes ore/grain, naval base, or container/liner port. */
export function classifyHarbour(harbour: HarbourPreset): HarbourClass {
  if (GREAT_LAKES_IDS.has(harbour.id)) return 'great-lakes';
  if (NAVAL_BASE_IDS.has(harbour.id)) return 'naval';
  return 'container-liner';
}

/**
 * Find the closest harbour in WORLD_HARBOURS within maxNm nautical miles (default 14 nm).
 * Returns null when out in open ocean beyond maxNm.
 */
export function nearestHarbourWithinNm(
  lat: number,
  lon: number,
  maxNm = STREAM_RADIUS_NM
): { harbour: HarbourPreset; distanceNm: number } | null {
  let bestHarbour: HarbourPreset | null = null;
  let bestDist = Infinity;

  for (const harbour of WORLD_HARBOURS) {
    const d = haversineNm(lat, lon, harbour.lat, harbour.lon);
    if (d <= maxNm && d < bestDist) {
      bestDist = d;
      bestHarbour = harbour;
    }
  }

  if (!bestHarbour) return null;
  return { harbour: bestHarbour, distanceNm: Math.round(bestDist * 1000) / 1000 };
}

/**
 * Generate a complete, geographically-authentic 3D harbour layout around a HarbourPreset:
 * - Concrete piers, quays & seawalls with dark rubber fender trim
 * - Breakwater jetties framing the harbour mouth with IALA-colored pier-head beacons
 * - Port-class structures (Great Lakes ore dock & grain elevators, naval drydock & cranes,
 *   or container/liner gantry cranes, stacked containers & terminal sheds)
 * - Classic red-and-white banded coastal lighthouse with lantern room
 * - 5 pairs (10 buoys) of IALA Region A/B lateral channel buoys leading seaward
 *
 * Keeps a wide clear fairway (> 300 m) centered on the harbour spawn point so even
 * aircraft carriers and 1,000-ft lake freighters spawn safely in open water.
 */
export function buildHarbourLayout(harbour: HarbourPreset): HarbourLayout {
  const ialaRegion = ialaRegionForCoord(harbour.lat, harbour.lon);
  const harbourClass = classifyHarbour(harbour);
  const hdg = wrap360(harbour.headingDeg);
  const structures: HarbourStructureSpec[] = [];
  const buoys: HarbourStructureSpec[] = [];

  const at = (alongM: number, stbdM: number) =>
    harbourLocalOffset(harbour.lat, harbour.lon, hdg, alongM, stbdM);

  // IALA lateral colors when RETURNING from sea (inbound = opposite of outbound heading):
  // Starboard side when inbound is PORT side when outbound (-stbdM).
  // Port side when inbound is STARBOARD side when outbound (+stbdM).
  const inboundStbdColor = ialaRegion === 'B' ? '#e63946' : '#2ecc71';
  const inboundPortColor = ialaRegion === 'B' ? '#2ecc71' : '#e63946';

  // --- 1. Concrete Quays, Seawall & Finger Piers ---
  const mainQuayPos = at(-160, -245);
  structures.push({
    id: `${harbour.id}-main-quay`,
    kind: 'quay',
    label: `${harbour.name} Main Quay`,
    lat: mainQuayPos.lat,
    lon: mainQuayPos.lon,
    headingDeg: hdg,
    lengthM: 640,
    widthM: 52,
    heightM: 4.5,
    baseElevationM: 0,
    colorHex: '#9aa0a6',
    accentHex: '#1f2429', // dark rubber fender trim
  });

  const seawallPos = at(-510, 0);
  structures.push({
    id: `${harbour.id}-inner-seawall`,
    kind: 'seawall',
    label: `${harbour.name} Inner Seawall`,
    lat: seawallPos.lat,
    lon: seawallPos.lon,
    headingDeg: wrap360(hdg + 90),
    lengthM: 520,
    widthM: 28,
    heightM: 5.0,
    baseElevationM: 0,
    colorHex: '#8d9399',
    accentHex: '#23282d',
  });

  // Two finger piers on the starboard-outbound flank, clear of the central fairway
  for (let i = 0; i < 2; i++) {
    const along = -340 + i * 230;
    const p = at(along, 240);
    structures.push({
      id: `${harbour.id}-pier-${i + 1}`,
      kind: 'pier',
      label: `Pier ${i + 1}`,
      lat: p.lat,
      lon: p.lon,
      headingDeg: wrap360(hdg + 90),
      lengthM: 180,
      widthM: 32,
      heightM: 4.0,
      baseElevationM: 0,
      colorHex: '#a5abb0',
      accentHex: '#1c2024',
    });
  }

  // --- 2. Breakwater Jetties & Pier-Head Beacons ---
  const bwLeftPos = at(560, -340);
  structures.push({
    id: `${harbour.id}-breakwater-west`,
    kind: 'breakwater',
    label: 'West Breakwater Jetty',
    lat: bwLeftPos.lat,
    lon: bwLeftPos.lon,
    headingDeg: wrap360(hdg + 72),
    lengthM: 340,
    widthM: 20,
    heightM: 5.5,
    baseElevationM: 0,
    colorHex: '#6c7278',
    accentHex: '#4b5056',
  });

  const bwRightPos = at(560, 340);
  structures.push({
    id: `${harbour.id}-breakwater-east`,
    kind: 'breakwater',
    label: 'East Breakwater Jetty',
    lat: bwRightPos.lat,
    lon: bwRightPos.lon,
    headingDeg: wrap360(hdg - 72),
    lengthM: 340,
    widthM: 20,
    heightM: 5.5,
    baseElevationM: 0,
    colorHex: '#6c7278',
    accentHex: '#4b5056',
  });

  // Pier-head beacon lights at the inner tips of each breakwater
  const beaconInboundStbdPos = at(510, -185);
  structures.push({
    id: `${harbour.id}-beacon-stbd`,
    kind: 'beacon-light',
    label: 'Breakwater Starboard Beacon',
    lat: beaconInboundStbdPos.lat,
    lon: beaconInboundStbdPos.lon,
    headingDeg: hdg,
    lengthM: 6,
    widthM: 6,
    heightM: 12,
    baseElevationM: 4.5,
    colorHex: '#e8ecef',
    lightColorHex: inboundStbdColor,
  });

  const beaconInboundPortPos = at(510, 185);
  structures.push({
    id: `${harbour.id}-beacon-port`,
    kind: 'beacon-light',
    label: 'Breakwater Port Beacon',
    lat: beaconInboundPortPos.lat,
    lon: beaconInboundPortPos.lon,
    headingDeg: hdg,
    lengthM: 6,
    widthM: 6,
    heightM: 12,
    baseElevationM: 4.5,
    colorHex: '#e8ecef',
    lightColorHex: inboundPortColor,
  });

  // --- 3. Port-Class Cranes, Terminals, Ore Docks & Naval Drydocks ---
  if (harbourClass === 'great-lakes') {
    const oreDockPos = at(-140, -238);
    structures.push({
      id: `${harbour.id}-ore-dock`,
      kind: 'ore-dock',
      label: `${harbour.name} Iron-Ore Loading Dock`,
      lat: oreDockPos.lat,
      lon: oreDockPos.lon,
      headingDeg: hdg,
      lengthM: 280,
      widthM: 24,
      heightM: 24,
      baseElevationM: 4.5,
      colorHex: '#7d3b2e',
      accentHex: '#4a4e54',
    });

    for (let i = 0; i < 3; i++) {
      const siloPos = at(-360 + i * 32, -295);
      structures.push({
        id: `${harbour.id}-grain-elevator-${i + 1}`,
        kind: 'grain-elevator',
        label: `Grain Elevator Silo ${i + 1}`,
        lat: siloPos.lat,
        lon: siloPos.lon,
        headingDeg: hdg,
        lengthM: 22,
        widthM: 22,
        heightM: 42,
        baseElevationM: 4.5,
        colorHex: '#d8d4c8',
        accentHex: '#9c9689',
      });
    }

    for (let i = 0; i < 2; i++) {
      const unloaderPos = at(-280 + i * 160, 235);
      structures.push({
        id: `${harbour.id}-bulk-unloader-${i + 1}`,
        kind: 'bulk-unloader',
        label: `Bulk Unloader Crane ${i + 1}`,
        lat: unloaderPos.lat,
        lon: unloaderPos.lon,
        headingDeg: wrap360(hdg + 180),
        lengthM: 18,
        widthM: 34,
        heightM: 32,
        baseElevationM: 4.0,
        colorHex: '#c97b2b',
        accentHex: '#3e4349',
      });
    }
  } else if (harbourClass === 'naval') {
    const drydockPos = at(-230, -280);
    structures.push({
      id: `${harbour.id}-naval-drydock`,
      kind: 'drydock',
      label: `${harbour.name} Graving Drydock`,
      lat: drydockPos.lat,
      lon: drydockPos.lon,
      headingDeg: hdg,
      lengthM: 310,
      widthM: 64,
      heightM: 7.5,
      baseElevationM: 0,
      colorHex: '#6c757d',
      accentHex: '#343a40',
    });

    for (let i = 0; i < 3; i++) {
      const cranePos = at(-330 + i * 150, -230);
      structures.push({
        id: `${harbour.id}-naval-crane-${i + 1}`,
        kind: 'naval-crane',
        label: `Naval Carrier Pier Crane ${i + 1}`,
        lat: cranePos.lat,
        lon: cranePos.lon,
        headingDeg: hdg,
        lengthM: 18,
        widthM: 40,
        heightM: 44,
        baseElevationM: 4.5,
        colorHex: '#7c8791',
        accentHex: '#e0b341',
      });
    }

    const supportWharfPos = at(-160, 305);
    structures.push({
      id: `${harbour.id}-fleet-support-shed`,
      kind: 'terminal-shed',
      label: 'Fleet Support Depot',
      lat: supportWharfPos.lat,
      lon: supportWharfPos.lon,
      headingDeg: hdg,
      lengthM: 160,
      widthM: 38,
      heightM: 15,
      baseElevationM: 4.0,
      colorHex: '#6e7780',
      accentHex: '#4b535b',
    });
  } else {
    // Container / Transatlantic Liner Terminal
    for (let i = 0; i < 4; i++) {
      const cranePos = at(-360 + i * 135, -228);
      structures.push({
        id: `${harbour.id}-gantry-crane-${i + 1}`,
        kind: 'gantry-crane',
        label: `STS Gantry Crane ${i + 1}`,
        lat: cranePos.lat,
        lon: cranePos.lon,
        headingDeg: hdg,
        lengthM: 22,
        widthM: 54,
        heightM: 52,
        baseElevationM: 4.5,
        colorHex: '#d62828',
        accentHex: '#f1f5f9',
      });
    }

    const containerPalette = ['#c1121f', '#005f99', '#2b9348', '#d97706', '#334155'];
    for (let i = 0; i < 5; i++) {
      const stackPos = at(-390 + i * 115, -290);
      structures.push({
        id: `${harbour.id}-containers-${i + 1}`,
        kind: 'container-stack',
        label: `Container Block ${i + 1}`,
        lat: stackPos.lat,
        lon: stackPos.lon,
        headingDeg: hdg,
        lengthM: 76,
        widthM: 24,
        heightM: 11 + (i % 2) * 3,
        baseElevationM: 4.5,
        colorHex: containerPalette[i % containerPalette.length],
        accentHex: '#1e293b',
      });
    }

    const terminalPos = at(-210, 300);
    structures.push({
      id: `${harbour.id}-terminal-shed`,
      kind: 'terminal-shed',
      label: `${harbour.name} Passenger & Cargo Terminal`,
      lat: terminalPos.lat,
      lon: terminalPos.lon,
      headingDeg: hdg,
      lengthM: 185,
      widthM: 42,
      heightM: 16,
      baseElevationM: 4.0,
      colorHex: '#cbd5e1',
      accentHex: '#334155',
    });
  }

  // --- 4. Coastal Headland Lighthouse ---
  const lhPos = at(640, -455);
  structures.push({
    id: `${harbour.id}-lighthouse-tower`,
    kind: 'lighthouse-tower',
    label: `${harbour.name} Headland Lighthouse`,
    lat: lhPos.lat,
    lon: lhPos.lon,
    headingDeg: hdg,
    lengthM: 12,
    widthM: 12,
    heightM: 34,
    baseElevationM: 4.0,
    colorHex: '#f8fafc',
    accentHex: '#d62828',
  });

  structures.push({
    id: `${harbour.id}-lighthouse-lantern`,
    kind: 'lighthouse-lantern',
    label: `${harbour.name} Lighthouse Lantern`,
    lat: lhPos.lat,
    lon: lhPos.lon,
    headingDeg: hdg,
    lengthM: 8,
    widthM: 8,
    heightM: 6,
    baseElevationM: 38.0,
    colorHex: '#1e293b',
    lightColorHex: '#ffe066',
  });

  // --- 5. IALA Channel Entrance Buoys (5 pairs = 10 buoys) ---
  const buoyPairCount = 5;
  for (let i = 0; i < buoyPairCount; i++) {
    const along = 680 + i * 420;
    const halfChannelM = 175 + i * 14;
    const pairNum = (i + 1) * 2;

    // Inbound Starboard buoy (sits on outbound-port side: -halfChannelM)
    const stbdPos = at(along, -halfChannelM);
    const stbdBuoy: HarbourStructureSpec = {
      id: `${harbour.id}-buoy-stbd-${i + 1}`,
      kind: 'channel-buoy',
      label: `Channel Buoy #${pairNum} (Stbd · IALA-${ialaRegion})`,
      lat: stbdPos.lat,
      lon: stbdPos.lon,
      headingDeg: hdg,
      lengthM: 4.5,
      widthM: 4.5,
      heightM: 6.2,
      baseElevationM: 0,
      colorHex: inboundStbdColor,
      lightColorHex: inboundStbdColor,
      buoySide: 'starboard',
      buoyShape: 'conical',
    };
    buoys.push(stbdBuoy);
    structures.push(stbdBuoy);

    // Inbound Port buoy (sits on outbound-starboard side: +halfChannelM)
    const portPos = at(along, halfChannelM);
    const portBuoy: HarbourStructureSpec = {
      id: `${harbour.id}-buoy-port-${i + 1}`,
      kind: 'channel-buoy',
      label: `Channel Buoy #${pairNum - 1} (Port · IALA-${ialaRegion})`,
      lat: portPos.lat,
      lon: portPos.lon,
      headingDeg: hdg,
      lengthM: 4.5,
      widthM: 4.5,
      heightM: 5.8,
      baseElevationM: 0,
      colorHex: inboundPortColor,
      lightColorHex: inboundPortColor,
      buoySide: 'port',
      buoyShape: 'can',
    };
    buoys.push(portBuoy);
    structures.push(portBuoy);
  }

  return {
    harbourId: harbour.id,
    harbourName: harbour.name,
    harbourClass,
    ialaRegion,
    centerLat: harbour.lat,
    centerLon: harbour.lon,
    outboundHeadingDeg: hdg,
    structures,
    buoys,
  };
}

function orientationForHeading(lat: number, lon: number, elevM: number, headingDeg: number): Cesium.Quaternion {
  const pos = Cesium.Cartesian3.fromDegrees(lon, lat, elevM);
  const hpr = new Cesium.HeadingPitchRoll(Cesium.Math.toRadians(headingDeg), 0, 0);
  return Cesium.Transforms.headingPitchRollQuaternion(pos, hpr);
}

/**
 * Create a streaming CesiumJS 3D harbour controller.
 * Loads lightweight 3D piers, cranes, ore docks, lighthouses, breakwaters, and IALA buoys
 * whenever the vessel is within 14 nm of a WORLD_HARBOUR, and cleans them up in open ocean.
 */
export function createHarbourVisuals(viewer: Cesium.Viewer): HarbourVisualsController {
  const dataSource = new Cesium.CustomDataSource('nig-sails-harbour-visuals');
  void viewer.dataSources.add(dataSource);

  let activeHarbourId: string | null = null;
  let currentTimeSec = 0;
  let destroyed = false;

  function addOrientedBox(
    name: string,
    lat: number,
    lon: number,
    centerElevM: number,
    headingDeg: number,
    lengthM: number,
    widthM: number,
    heightM: number,
    colorHex: string,
    outlineHex?: string
  ): void {
    const pos = Cesium.Cartesian3.fromDegrees(lon, lat, centerElevM);
    const orient = orientationForHeading(lat, lon, centerElevM, headingDeg);
    dataSource.entities.add({
      name,
      position: pos,
      orientation: orient,
      box: {
        // Cesium Box dimensions: X = East (width), Y = North (length), Z = Up (height)
        dimensions: new Cesium.Cartesian3(widthM, lengthM, heightM),
        material: Cesium.Color.fromCssColorString(colorHex),
        outline: Boolean(outlineHex),
        outlineColor: outlineHex ? Cesium.Color.fromCssColorString(outlineHex) : undefined,
      },
    });
  }

  function spawnLayout(layout: HarbourLayout): void {
    dataSource.entities.removeAll();

    for (const s of layout.structures) {
      const midZ = s.baseElevationM + s.heightM * 0.5;

      if (s.kind === 'pier' || s.kind === 'quay' || s.kind === 'seawall' || s.kind === 'breakwater') {
        addOrientedBox(
          s.label,
          s.lat,
          s.lon,
          midZ,
          s.headingDeg,
          s.lengthM,
          s.widthM,
          s.heightM,
          s.colorHex,
          s.accentHex
        );
        // Dark rubber fender / waterline coping trim on piers and quays
        if ((s.kind === 'pier' || s.kind === 'quay') && s.accentHex) {
          addOrientedBox(
            `${s.label} Fender Trim`,
            s.lat,
            s.lon,
            s.baseElevationM + 1.2,
            s.headingDeg,
            s.lengthM + 1.2,
            s.widthM + 1.4,
            1.1,
            s.accentHex
          );
        }
      } else if (s.kind === 'gantry-crane' || s.kind === 'naval-crane' || s.kind === 'bulk-unloader') {
        // Portal frame tower
        addOrientedBox(
          s.label,
          s.lat,
          s.lon,
          midZ,
          s.headingDeg,
          s.lengthM * 0.65,
          s.widthM * 0.36,
          s.heightM,
          s.colorHex,
          s.accentHex
        );
        // Cantilevered horizontal boom extending over the berth
        addOrientedBox(
          `${s.label} Boom`,
          s.lat,
          s.lon,
          s.baseElevationM + s.heightM * 0.82,
          s.headingDeg,
          s.lengthM * 0.38,
          s.widthM * 1.15,
          4.2,
          s.accentHex ?? '#f1f5f9',
          s.colorHex
        );
      } else if (s.kind === 'ore-dock') {
        // Heavy trestle base + elevated iron-ore pocket gallery
        addOrientedBox(
          s.label,
          s.lat,
          s.lon,
          s.baseElevationM + s.heightM * 0.35,
          s.headingDeg,
          s.lengthM,
          s.widthM * 0.85,
          s.heightM * 0.7,
          s.accentHex ?? '#4a4e54'
        );
        addOrientedBox(
          `${s.label} Chute Deck`,
          s.lat,
          s.lon,
          s.baseElevationM + s.heightM * 0.82,
          s.headingDeg,
          s.lengthM,
          s.widthM,
          s.heightM * 0.38,
          s.colorHex,
          '#2b2d30'
        );
      } else if (s.kind === 'grain-elevator') {
        dataSource.entities.add({
          name: s.label,
          position: Cesium.Cartesian3.fromDegrees(s.lon, s.lat, midZ),
          cylinder: {
            length: s.heightM,
            topRadius: s.widthM * 0.48,
            bottomRadius: s.widthM * 0.5,
            material: Cesium.Color.fromCssColorString(s.colorHex),
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString(s.accentHex ?? '#9c9689'),
          },
        });
      } else if (s.kind === 'container-stack' || s.kind === 'terminal-shed' || s.kind === 'drydock') {
        addOrientedBox(
          s.label,
          s.lat,
          s.lon,
          midZ,
          s.headingDeg,
          s.lengthM,
          s.widthM,
          s.heightM,
          s.colorHex,
          s.accentHex
        );
      } else if (s.kind === 'lighthouse-tower') {
        // Classic 4-band red-and-white cylindrical lighthouse tower
        const bands = 4;
        const bandH = s.heightM / bands;
        for (let b = 0; b < bands; b++) {
          const z = s.baseElevationM + bandH * (b + 0.5);
          const frac0 = b / bands;
          const frac1 = (b + 1) / bands;
          const rBot = (s.widthM * 0.5) * (1 - frac0 * 0.34);
          const rTop = (s.widthM * 0.5) * (1 - frac1 * 0.34);
          const bandColor = b % 2 === 0 ? s.colorHex : (s.accentHex ?? '#d62828');
          dataSource.entities.add({
            name: `${s.label} Band ${b + 1}`,
            position: Cesium.Cartesian3.fromDegrees(s.lon, s.lat, z),
            cylinder: {
              length: bandH,
              topRadius: rTop,
              bottomRadius: rBot,
              material: Cesium.Color.fromCssColorString(bandColor),
            },
          });
        }
      } else if (s.kind === 'lighthouse-lantern') {
        const lanternColor = Cesium.Color.fromCssColorString(s.lightColorHex ?? '#ffe066');
        dataSource.entities.add({
          name: s.label,
          position: Cesium.Cartesian3.fromDegrees(s.lon, s.lat, midZ),
          ellipsoid: {
            radii: new Cesium.Cartesian3(4.5, 4.5, 3.8),
            material: new Cesium.ColorMaterialProperty(
              new Cesium.CallbackProperty(() => {
                // Rotating/pulsing coastal lighthouse sweep every ~5 seconds
                const sweep = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(currentTimeSec * 1.25), 4);
                return lanternColor.withAlpha(sweep);
              }, false)
            ),
          },
          point: {
            pixelSize: 10,
            color: lanternColor,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 26_000),
          },
        });
      } else if (s.kind === 'beacon-light') {
        const lightColor = Cesium.Color.fromCssColorString(s.lightColorHex ?? '#2ecc71');
        dataSource.entities.add({
          name: s.label,
          position: Cesium.Cartesian3.fromDegrees(s.lon, s.lat, midZ),
          cylinder: {
            length: s.heightM,
            topRadius: 1.4,
            bottomRadius: 2.0,
            material: Cesium.Color.fromCssColorString(s.colorHex),
          },
        });
        dataSource.entities.add({
          name: `${s.label} Lamp`,
          position: Cesium.Cartesian3.fromDegrees(s.lon, s.lat, s.baseElevationM + s.heightM + 1.5),
          point: {
            pixelSize: 8,
            color: new Cesium.CallbackProperty(() => {
              const on = Math.sin(currentTimeSec * 2.1) > -0.25;
              return lightColor.withAlpha(on ? 1.0 : 0.22);
            }, false),
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 18_000),
          },
        });
      } else if (s.kind === 'channel-buoy') {
        const isConical = s.buoyShape === 'conical';
        const buoyColor = Cesium.Color.fromCssColorString(s.colorHex);
        const phaseOffset = s.buoySide === 'starboard' ? 0 : Math.PI * 0.6;
        dataSource.entities.add({
          name: s.label,
          position: Cesium.Cartesian3.fromDegrees(s.lon, s.lat, s.heightM * 0.45),
          cylinder: {
            length: s.heightM,
            topRadius: isConical ? 0.35 : 1.85,
            bottomRadius: 2.15,
            material: buoyColor,
            outline: true,
            outlineColor: Cesium.Color.BLACK.withAlpha(0.5),
          },
          point: {
            pixelSize: 6,
            color: new Cesium.CallbackProperty(() => {
              const pulse = Math.sin(currentTimeSec * 1.8 + phaseOffset) > 0.15;
              return buoyColor.withAlpha(pulse ? 1.0 : 0.2);
            }, false),
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 14_000),
          },
        });
      }
    }
  }

  function update(vesselLat: number, vesselLon: number, timeSec: number): void {
    if (destroyed) return;
    currentTimeSec = timeSec;

    const nearest = nearestHarbourWithinNm(vesselLat, vesselLon, STREAM_RADIUS_NM);
    const nextId = nearest ? nearest.harbour.id : null;

    if (nextId !== activeHarbourId) {
      activeHarbourId = nextId;
      if (nearest) {
        const layout = buildHarbourLayout(nearest.harbour);
        spawnLayout(layout);
      } else {
        dataSource.entities.removeAll();
      }
    }
  }

  function getActiveHarbourId(): string | null {
    return activeHarbourId;
  }

  function destroy(): void {
    destroyed = true;
    activeHarbourId = null;
    dataSource.entities.removeAll();
    viewer.dataSources.remove(dataSource, true);
  }

  return { update, getActiveHarbourId, destroy };
}
