/**
 * Detailed 3D Cesium composite vessel renderer for nig-sails.
 * Renders class-authentic silhouettes (Titanic/Lusitania 4 funnels, QM2, USS Ford CVN,
 * Arleigh Burke DDG / HMCS Halifax, Lake Freighters, ASD Tugs, Nuclear Submarines with
 * periscope depth mast, and Sloops), COLREGs navigation lights, and 4 smooth camera modes
 * with gamepad/mouse orbit offsets.
 */

import * as Cesium from 'cesium';

export type CameraMode = 'follow' | 'bridge' | 'chart' | 'free';

export type VesselVisualClass =
  | 'sloop'
  | 'tug'
  | 'laker'
  | 'titanic'
  | 'lusitania'
  | 'qm2'
  | 'destroyer'
  | 'frigate'
  | 'carrier'
  | 'submarine'
  | 'generic';

export type ShipPartRole =
  | 'hull'
  | 'bow'
  | 'superstructure'
  | 'funnel'
  | 'mast'
  | 'deck'
  | 'sail'
  | 'periscope'
  | 'radar';

export type ShipPartSpec = {
  id: string;
  role: ShipPartRole;
  shape: 'box' | 'cylinder';
  /** Local vessel-frame offset [xRight, yForward, zUp] in meters. */
  offset: [number, number, number];
  /** [widthX, lengthY, heightZ] in meters. For cylinder, widthX = diameter. */
  dims: [number, number, number];
  colorHex: string;
};

export type NavLightSpec = {
  id: 'port' | 'starboard' | 'masthead' | 'stern';
  offset: [number, number, number];
  colorHex: string;
  pixelSize: number;
};

export type ShipRenderState = {
  vesselId: string;
  vesselName?: string;
  visualClass?: VesselVisualClass;
  lat: number;
  lon: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  heaveM: number;
  /** Positive meters below surface (0 = surfaced). */
  subDepthM: number;
  lengthM: number;
  beamM: number;
  draftM?: number;
  freeboardM?: number;
  isNightOrStorm?: boolean;
};

export type CameraOrbitOffset = {
  yawDeg: number;
  pitchDeg: number;
  zoomScale: number;
};

export type CameraTargetSpec = {
  mode: CameraMode;
  headingDeg: number;
  pitchDeg: number;
  rangeM: number;
  eyeOffsetLocal: [number, number, number];
};

export interface ShipRenderer {
  update(state: ShipRenderState, dt?: number): void;
  setCameraMode(mode: CameraMode): void;
  getCameraMode(): CameraMode;
  setOrbitOffset(offset: Partial<CameraOrbitOffset>): void;
  adjustOrbitOffset(dYawDeg: number, dPitchDeg: number, dZoom?: number): void;
  getOrbitOffset(): CameraOrbitOffset;
  destroy(): void;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Infer visual silhouette class from vesselId or vesselName. */
export function classifyVesselVisual(vesselId: string, vesselName = ''): VesselVisualClass {
  const s = `${vesselId} ${vesselName}`.toLowerCase().replace(/[-_]+/g, ' ');
  if (s.includes('titanic')) return 'titanic';
  if (s.includes('lusitania')) return 'lusitania';
  if (s.includes('qm2') || s.includes('queen mary')) return 'qm2';
  if (s.includes('ford') || s.includes('nimitz') || s.includes('carrier') || s.includes('cvn')) return 'carrier';
  if (s.includes('virginia') || s.includes('ohio') || s.includes('sub') || s.includes('ssn') || s.includes('ssbn')) return 'submarine';
  if (s.includes('burke') || s.includes('destroyer') || s.includes('ddg')) return 'destroyer';
  if (s.includes('halifax') || s.includes('frigate') || s.includes('ffh')) return 'frigate';
  if (s.includes('fitzgerald') || s.includes('laker') || s.includes('freighter') || s.includes('bulker')) return 'laker';
  if (s.includes('tug')) return 'tug';
  if (s.includes('sloop') || s.includes('sail') || s.includes('yacht') || s.includes('boat') || s.includes('runabout')) return 'sloop';
  return 'generic';
}

/** Build composite 3D parts spec for any vessel class (pure data, testable without WebGL). */
export function buildShipPartsSpec(
  visualClass: VesselVisualClass,
  lengthM: number,
  beamM: number
): ShipPartSpec[] {
  const L = Math.max(6, lengthM);
  const B = Math.max(2, beamM);
  const parts: ShipPartSpec[] = [];

  if (visualClass === 'titanic' || visualClass === 'lusitania') {
    const funnelColor = visualClass === 'titanic' ? '#d9a441' : '#c82820';
    parts.push(
      { id: 'boot', role: 'hull', shape: 'box', offset: [0, 0, 1.5], dims: [B, L * 0.9, 3], colorHex: '#8e2420' },
      { id: 'hull', role: 'hull', shape: 'box', offset: [0, 0, 8], dims: [B, L * 0.92, 10], colorHex: '#181a1f' },
      { id: 'bow', role: 'bow', shape: 'box', offset: [0, L * 0.45, 8], dims: [B * 0.45, L * 0.14, 10], colorHex: '#181a1f' },
      { id: 'super1', role: 'superstructure', shape: 'box', offset: [0, -L * 0.02, 16.5], dims: [B * 0.86, L * 0.62, 7], colorHex: '#f3f5f7' },
      { id: 'bridge', role: 'superstructure', shape: 'box', offset: [0, L * 0.24, 21.5], dims: [B * 0.95, L * 0.08, 3.5], colorHex: '#ffffff' },
      { id: 'mast-fore', role: 'mast', shape: 'cylinder', offset: [0, L * 0.36, 30], dims: [1.4, 1.4, 26], colorHex: '#c9a97c' },
      { id: 'mast-aft', role: 'mast', shape: 'cylinder', offset: [0, -L * 0.34, 29], dims: [1.4, 1.4, 24], colorHex: '#c9a97c' }
    );
    // Four iconic funnels (buff & black for Titanic, Cunard red & black for Lusitania)
    const funnelYs = [L * 0.15, L * 0.04, -L * 0.07, -L * 0.18];
    funnelYs.forEach((y, i) => {
      parts.push(
        { id: `funnel-${i + 1}`, role: 'funnel', shape: 'cylinder', offset: [0, y, 27], dims: [B * 0.22, B * 0.22, 14], colorHex: funnelColor },
        { id: `funnel-top-${i + 1}`, role: 'funnel', shape: 'cylinder', offset: [0, y, 35.5], dims: [B * 0.225, B * 0.225, 3.5], colorHex: '#15171a' }
      );
    });
    return parts;
  }

  if (visualClass === 'qm2') {
    parts.push(
      { id: 'hull', role: 'hull', shape: 'box', offset: [0, 0, 10], dims: [B, L * 0.92, 16], colorHex: '#142136' },
      { id: 'bow', role: 'bow', shape: 'box', offset: [0, L * 0.46, 10], dims: [B * 0.42, L * 0.14, 15], colorHex: '#142136' },
      { id: 'super1', role: 'superstructure', shape: 'box', offset: [0, -L * 0.03, 24], dims: [B * 0.9, L * 0.68, 14], colorHex: '#f5f7fa' },
      { id: 'bridge', role: 'superstructure', shape: 'box', offset: [0, L * 0.28, 33], dims: [B * 1.08, L * 0.07, 4], colorHex: '#ffffff' },
      { id: 'funnel', role: 'funnel', shape: 'box', offset: [0, -L * 0.05, 42], dims: [B * 0.28, L * 0.09, 16], colorHex: '#c82820' },
      { id: 'funnel-cap', role: 'funnel', shape: 'box', offset: [0, -L * 0.05, 51], dims: [B * 0.29, L * 0.092, 3], colorHex: '#15171a' },
      { id: 'radar', role: 'radar', shape: 'cylinder', offset: [0, L * 0.16, 40], dims: [3.2, 3.2, 9], colorHex: '#e4e9ef' }
    );
    return parts;
  }

  if (visualClass === 'carrier') {
    parts.push(
      { id: 'hull', role: 'hull', shape: 'box', offset: [0, 0, 11], dims: [B * 0.56, L * 0.94, 18], colorHex: '#5a636e' },
      { id: 'flight-deck', role: 'deck', shape: 'box', offset: [-B * 0.06, 0, 21], dims: [B, L, 2.8], colorHex: '#3c424a' },
      { id: 'angled-deck', role: 'deck', shape: 'box', offset: [-B * 0.24, -L * 0.06, 21.4], dims: [B * 0.42, L * 0.68, 2.4], colorHex: '#464d56' },
      { id: 'island', role: 'superstructure', shape: 'box', offset: [B * 0.34, -L * 0.22, 32], dims: [B * 0.16, L * 0.14, 20], colorHex: '#6c7580' },
      { id: 'radar-mast', role: 'radar', shape: 'cylinder', offset: [B * 0.34, -L * 0.22, 46], dims: [3, 3, 12], colorHex: '#8d97a3' }
    );
    return parts;
  }

  if (visualClass === 'destroyer' || visualClass === 'frigate') {
    parts.push(
      { id: 'hull', role: 'hull', shape: 'box', offset: [0, 0, 4.5], dims: [B, L * 0.88, 7], colorHex: '#6a7480' },
      { id: 'bow', role: 'bow', shape: 'box', offset: [0, L * 0.45, 4.8], dims: [B * 0.38, L * 0.15, 7], colorHex: '#6a7480' },
      { id: 'vls-deck', role: 'deck', shape: 'box', offset: [0, L * 0.27, 8.6], dims: [B * 0.55, L * 0.14, 1.4], colorHex: '#495059' },
      { id: 'super', role: 'superstructure', shape: 'box', offset: [0, L * 0.03, 11.5], dims: [B * 0.72, L * 0.42, 7.5], colorHex: '#7c8692' },
      { id: 'mast', role: 'radar', shape: 'cylinder', offset: [0, L * 0.08, 21], dims: [2.2, 2.2, 13], colorHex: '#9aa4b0' },
      { id: 'funnel', role: 'funnel', shape: 'box', offset: [0, -L * 0.08, 16.5], dims: [B * 0.32, L * 0.09, 5], colorHex: '#4f5761' }
    );
    return parts;
  }

  if (visualClass === 'laker') {
    parts.push(
      { id: 'hull', role: 'hull', shape: 'box', offset: [0, 0, 4.5], dims: [B, L * 0.94, 8], colorHex: '#8f2d24' },
      { id: 'cargo-deck', role: 'deck', shape: 'box', offset: [0, -L * 0.01, 9.0], dims: [B * 0.88, L * 0.72, 1.5], colorHex: '#5c2620' },
      { id: 'fore-house', role: 'superstructure', shape: 'box', offset: [0, L * 0.40, 13.5], dims: [B * 0.76, L * 0.10, 9], colorHex: '#f1f3f5' },
      { id: 'aft-house', role: 'superstructure', shape: 'box', offset: [0, -L * 0.40, 12.0], dims: [B * 0.78, L * 0.13, 6.5], colorHex: '#f1f3f5' },
      { id: 'funnel', role: 'funnel', shape: 'cylinder', offset: [0, -L * 0.42, 18.0], dims: [B * 0.22, B * 0.22, 7], colorHex: '#1d2228' }
    );
    return parts;
  }

  if (visualClass === 'tug') {
    parts.push(
      { id: 'hull', role: 'hull', shape: 'box', offset: [0, 0, 2.2], dims: [B, L * 0.92, 4.2], colorHex: '#1c3b5e' },
      { id: 'fender', role: 'hull', shape: 'box', offset: [0, L * 0.45, 2.8], dims: [B * 0.95, L * 0.10, 1.4], colorHex: '#17191c' },
      { id: 'wheelhouse', role: 'superstructure', shape: 'box', offset: [0, L * 0.10, 6.5], dims: [B * 0.62, L * 0.34, 5.0], colorHex: '#f3f5f7' },
      { id: 'stack-p', role: 'funnel', shape: 'cylinder', offset: [-B * 0.22, -L * 0.12, 8.0], dims: [1.1, 1.1, 5.5], colorHex: '#c9382b' },
      { id: 'stack-s', role: 'funnel', shape: 'cylinder', offset: [B * 0.22, -L * 0.12, 8.0], dims: [1.1, 1.1, 5.5], colorHex: '#c9382b' },
      { id: 'winch', role: 'deck', shape: 'box', offset: [0, -L * 0.30, 4.8], dims: [B * 0.45, L * 0.14, 1.8], colorHex: '#d48a1c' }
    );
    return parts;
  }

  if (visualClass === 'submarine') {
    const hullH = Math.max(6, B * 0.85);
    parts.push(
      { id: 'cigar-hull', role: 'hull', shape: 'box', offset: [0, 0, 0], dims: [B, L * 0.94, hullH], colorHex: '#252a30' },
      { id: 'bow-dome', role: 'bow', shape: 'box', offset: [0, L * 0.47, 0], dims: [B * 0.72, L * 0.10, hullH * 0.82], colorHex: '#1e2328' },
      { id: 'sail', role: 'sail', shape: 'box', offset: [0, L * 0.16, hullH * 0.5 + 4.2], dims: [B * 0.28, L * 0.13, 8.4], colorHex: '#2d333b' },
      { id: 'periscope', role: 'periscope', shape: 'cylinder', offset: [0, L * 0.17, hullH * 0.5 + 11.5], dims: [0.55, 0.55, 9.5], colorHex: '#636e7b' }
    );
    return parts;
  }

  if (visualClass === 'sloop') {
    parts.push(
      { id: 'hull', role: 'hull', shape: 'box', offset: [0, 0, 1.0], dims: [B, L * 0.92, 2.0], colorHex: '#f4f6f8' },
      { id: 'cabin', role: 'superstructure', shape: 'box', offset: [0, L * 0.04, 2.4], dims: [B * 0.65, L * 0.40, 1.2], colorHex: '#e2e8f0' },
      { id: 'mast', role: 'mast', shape: 'cylinder', offset: [0, L * 0.08, L * 0.58], dims: [0.25, 0.25, L * 1.05], colorHex: '#cbd5e1' },
      { id: 'mainsail', role: 'sail', shape: 'box', offset: [0, -L * 0.12, L * 0.54], dims: [0.18, L * 0.36, L * 0.82], colorHex: '#ffffff' }
    );
    return parts;
  }

  // Generic vessel
  parts.push(
    { id: 'hull', role: 'hull', shape: 'box', offset: [0, 0, 3.5], dims: [B, L * 0.92, 6.5], colorHex: '#334155' },
    { id: 'bridge', role: 'superstructure', shape: 'box', offset: [0, -L * 0.20, 9.5], dims: [B * 0.72, L * 0.22, 6.5], colorHex: '#f1f5f9' },
    { id: 'funnel', role: 'funnel', shape: 'cylinder', offset: [0, -L * 0.28, 14.0], dims: [B * 0.2, B * 0.2, 4.5], colorHex: '#dc2626' }
  );
  return parts;
}

/** COLREGs navigation lights (port red, starboard green, masthead white, stern white). */
export function colregsNavLights(lengthM: number, beamM: number, freeboardM = 6): NavLightSpec[] {
  const L = Math.max(6, lengthM);
  const B = Math.max(2, beamM);
  const zBridge = Math.max(3, freeboardM + 4);
  return [
    { id: 'port', offset: [-B * 0.52, L * 0.22, zBridge], colorHex: '#ff2a2a', pixelSize: 8 },
    { id: 'starboard', offset: [B * 0.52, L * 0.22, zBridge], colorHex: '#22ff55', pixelSize: 8 },
    { id: 'masthead', offset: [0, L * 0.26, zBridge + Math.min(18, L * 0.08)], colorHex: '#fff9e6', pixelSize: 9 },
    { id: 'stern', offset: [0, -L * 0.48, Math.max(2.5, freeboardM + 1.5)], colorHex: '#fff9e6', pixelSize: 7 },
  ];
}

/** Pure camera target calculation for the 4 camera modes + gamepad/mouse orbit offsets. */
export function computeCameraTarget(
  state: ShipRenderState,
  mode: CameraMode,
  orbit: CameraOrbitOffset
): CameraTargetSpec {
  const L = Math.max(10, state.lengthM);
  const zoom = clamp(orbit.zoomScale, 0.35, 4.0);

  if (mode === 'bridge') {
    return {
      mode,
      headingDeg: ((state.headingDeg + orbit.yawDeg) % 360 + 360) % 360,
      pitchDeg: clamp(-5 + orbit.pitchDeg, -35, 25),
      rangeM: 0,
      eyeOffsetLocal: [0, L * 0.24, Math.max(5, (state.freeboardM ?? 6) + 9)],
    };
  }

  if (mode === 'chart') {
    return {
      mode,
      headingDeg: 0,
      pitchDeg: -88,
      rangeM: Math.round(clamp(L * 14 * zoom, 350, 45_000)),
      eyeOffsetLocal: [0, 0, 0],
    };
  }

  if (mode === 'free') {
    return {
      mode,
      headingDeg: state.headingDeg,
      pitchDeg: -22,
      rangeM: Math.round(L * 2.4 * zoom),
      eyeOffsetLocal: [0, 0, 0],
    };
  }

  // Default: 'follow' — astern quarter view with gamepad/mouse orbit offset
  return {
    mode: 'follow',
    headingDeg: ((state.headingDeg + orbit.yawDeg) % 360 + 360) % 360,
    pitchDeg: clamp(-18 + orbit.pitchDeg, -75, -4),
    rangeM: Math.round(clamp(L * 2.3 * zoom, 35, 2500)),
    eyeOffsetLocal: [0, 0, 6],
  };
}

export function createShipRenderer(viewer: Cesium.Viewer): ShipRenderer {
  let cameraMode: CameraMode = 'follow';
  let orbit: CameraOrbitOffset = { yawDeg: 0, pitchDeg: 0, zoomScale: 1.0 };
  let activeKey = '';
  let partEntities: { spec: ShipPartSpec; entity: Cesium.Entity }[] = [];
  let lightEntities: { spec: NavLightSpec; entity: Cesium.Entity }[] = [];
  let destroyed = false;

  function clearEntities(): void {
    for (const p of partEntities) viewer.entities.remove(p.entity);
    for (const l of lightEntities) viewer.entities.remove(l.entity);
    partEntities = [];
    lightEntities = [];
  }

  function rebuildForVessel(state: ShipRenderState): void {
    clearEntities();
    const cls = state.visualClass ?? classifyVesselVisual(state.vesselId, state.vesselName);
    const specs = buildShipPartsSpec(cls, state.lengthM, state.beamM);
    const lights = colregsNavLights(state.lengthM, state.beamM, state.freeboardM ?? 6);
    const initPos = Cesium.Cartesian3.fromDegrees(state.lon, state.lat, 0);

    for (const spec of specs) {
      const color = Cesium.Color.fromCssColorString(spec.colorHex);
      const ent = viewer.entities.add({
        name: `${state.vesselName ?? state.vesselId} — ${spec.id}`,
        position: initPos,
        ...(spec.shape === 'cylinder'
          ? {
              cylinder: {
                length: spec.dims[2],
                topRadius: spec.dims[0] * 0.5,
                bottomRadius: spec.dims[0] * 0.5,
                material: color,
              },
            }
          : {
              box: {
                dimensions: new Cesium.Cartesian3(spec.dims[0], spec.dims[1], spec.dims[2]),
                material: color,
              },
            }),
      });
      partEntities.push({ spec, entity: ent });
    }

    for (const light of lights) {
      const ent = viewer.entities.add({
        name: `NavLight ${light.id}`,
        position: initPos,
        point: {
          pixelSize: light.pixelSize,
          color: Cesium.Color.fromCssColorString(light.colorHex),
          outlineColor: Cesium.Color.WHITE.withAlpha(0.65),
          outlineWidth: 1,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
      lightEntities.push({ spec: light, entity: ent });
    }

    activeKey = `${cls}:${Math.round(state.lengthM)}:${Math.round(state.beamM)}`;
  }

  function update(state: ShipRenderState, _dt = 0.016): void {
    if (destroyed) return;
    const cls = state.visualClass ?? classifyVesselVisual(state.vesselId, state.vesselName);
    const key = `${cls}:${Math.round(state.lengthM)}:${Math.round(state.beamM)}`;
    if (key !== activeKey) {
      rebuildForVessel(state);
    }

    const baseAlt = state.heaveM - Math.max(0, state.subDepthM);
    const origin = Cesium.Cartesian3.fromDegrees(state.lon, state.lat, baseAlt);
    // Cesium heading 0 = East in ENU box frame unless rotated; align +Y local forward with geographic heading
    const hdgRad = Cesium.Math.toRadians(state.headingDeg - 90);
    const pitchRad = Cesium.Math.toRadians(state.pitchDeg);
    const rollRad = Cesium.Math.toRadians(state.rollDeg);
    const hpr = new Cesium.HeadingPitchRoll(hdgRad, pitchRad, rollRad);

    const frameMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(origin, hpr);
    const orientation = Cesium.Transforms.headingPitchRollQuaternion(origin, hpr);
    const localVec = new Cesium.Cartesian3();
    const worldPos = new Cesium.Cartesian3();

    const isSub = cls === 'submarine';
    const isPeriscopeDepth = isSub && state.subDepthM >= 6 && state.subDepthM <= 20;

    for (const { spec, entity } of partEntities) {
      // Local ship coords: [xRight, yForward, zUp] -> Cesium HPR frame has +X forward, +Y left, +Z up
      localVec.x = spec.offset[1];
      localVec.y = -spec.offset[0];
      localVec.z = spec.offset[2];
      Cesium.Matrix4.multiplyByPoint(frameMatrix, localVec, worldPos);
      entity.position = new Cesium.ConstantPositionProperty(worldPos.clone());
      entity.orientation = new Cesium.ConstantProperty(orientation);

      if (spec.role === 'periscope') {
        entity.show = isSub && (state.subDepthM <= 20 || isPeriscopeDepth);
      } else {
        entity.show = true;
      }
    }

    const showLights = (state.subDepthM < 2) && (state.isNightOrStorm ?? true);
    for (const { spec, entity } of lightEntities) {
      entity.show = showLights;
      if (showLights) {
        localVec.x = spec.offset[1];
        localVec.y = -spec.offset[0];
        localVec.z = spec.offset[2];
        Cesium.Matrix4.multiplyByPoint(frameMatrix, localVec, worldPos);
        entity.position = new Cesium.ConstantPositionProperty(worldPos.clone());
      }
    }

    // Update camera for active mode
    const camSpec = computeCameraTarget(state, cameraMode, orbit);
    if (cameraMode === 'follow' || cameraMode === 'chart') {
      const targetPos = Cesium.Cartesian3.fromDegrees(state.lon, state.lat, Math.max(-state.subDepthM, 0) + 4);
      viewer.camera.lookAt(
        targetPos,
        new Cesium.HeadingPitchRange(
          Cesium.Math.toRadians(camSpec.headingDeg),
          Cesium.Math.toRadians(camSpec.pitchDeg),
          camSpec.rangeM
        )
      );
    } else if (cameraMode === 'bridge') {
      viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
      localVec.x = camSpec.eyeOffsetLocal[1];
      localVec.y = -camSpec.eyeOffsetLocal[0];
      localVec.z = camSpec.eyeOffsetLocal[2];
      Cesium.Matrix4.multiplyByPoint(frameMatrix, localVec, worldPos);
      viewer.camera.setView({
        destination: worldPos,
        orientation: {
          heading: Cesium.Math.toRadians(camSpec.headingDeg),
          pitch: Cesium.Math.toRadians(camSpec.pitchDeg),
          roll: 0,
        },
      });
    }
  }

  function setCameraMode(mode: CameraMode): void {
    cameraMode = mode;
    if (mode === 'free' || mode === 'bridge') {
      viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
    }
  }

  function getCameraMode(): CameraMode {
    return cameraMode;
  }

  function setOrbitOffset(partial: Partial<CameraOrbitOffset>): void {
    orbit = {
      yawDeg: partial.yawDeg ?? orbit.yawDeg,
      pitchDeg: clamp(partial.pitchDeg ?? orbit.pitchDeg, -60, 40),
      zoomScale: clamp(partial.zoomScale ?? orbit.zoomScale, 0.35, 4.0),
    };
  }

  function adjustOrbitOffset(dYawDeg: number, dPitchDeg: number, dZoom = 0): void {
    orbit = {
      yawDeg: ((orbit.yawDeg + dYawDeg) % 360 + 360) % 360,
      pitchDeg: clamp(orbit.pitchDeg + dPitchDeg, -60, 40),
      zoomScale: clamp(orbit.zoomScale + dZoom, 0.35, 4.0),
    };
  }

  function getOrbitOffset(): CameraOrbitOffset {
    return { ...orbit };
  }

  function destroy(): void {
    destroyed = true;
    viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
    clearEntities();
  }

  return {
    update,
    setCameraMode,
    getCameraMode,
    setOrbitOffset,
    adjustOrbitOffset,
    getOrbitOffset,
    destroy,
  };
}
