/**
 * Semi-realistic CesiumJS ocean water patch (custom GLSL Gerstner/FBM wave normals,
 * sun specular glint, bathymetry color tint, Beaufort whitecaps), dynamic Kelvin V-wake,
 * 3D iceberg hazards, and storm/night atmosphere controller for nig-sails.
 *
 * Pure helper functions are exported without requiring a WebGL context so unit tests
 * can verify all geometry and color math directly in Node.
 */

import * as Cesium from 'cesium';
import type { IcebergHazard, MarineWeather } from './oceanWeather.ts';

export type RgbaColor = { r: number; g: number; b: number; a: number };

export type KelvinWakeCoords = {
  portArm: [number, number][];
  stbdArm: [number, number][];
  sternFoam: [number, number][];
};

export type AtmosphereParams = {
  fogDensity: number;
  brightnessShift: number;
  saturationShift: number;
  enableLighting: boolean;
};

export interface WaterVisualsController {
  update(
    vesselPos: { lat: number; lon: number },
    headingDeg: number,
    speedKt: number,
    beamM: number,
    lengthM: number,
    isSubmerged: boolean,
    weather: MarineWeather,
    depthM: number,
    dt: number
  ): void;
  setIcebergs(icebergs: readonly IcebergHazard[]): void;
  destroy(): void;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Map water depth (meters) to realistic shallow-turquoise -> shelf-teal -> abyssal-navy RGBA. */
export function waterColorForDepth(depthM: number): RgbaColor {
  const d = Math.max(0, depthM);
  if (d < 25) {
    const t = clamp(d / 25, 0, 1);
    return {
      r: lerp(0.11, 0.06, t),
      g: lerp(0.48, 0.31, t),
      b: lerp(0.52, 0.44, t),
      a: 0.92,
    };
  }
  if (d < 200) {
    const t = clamp((d - 25) / 175, 0, 1);
    return {
      r: lerp(0.06, 0.03, t),
      g: lerp(0.31, 0.16, t),
      b: lerp(0.44, 0.33, t),
      a: 0.94,
    };
  }
  const t = clamp((d - 200) / 3800, 0, 1);
  return {
    r: lerp(0.03, 0.015, t),
    g: lerp(0.16, 0.075, t),
    b: lerp(0.33, 0.21, t),
    a: 0.96,
  };
}

/** Whitecap & foam intensity [0..1] scaled by WMO Beaufort force (0–12). */
export function whitecapFactor(beaufort: number): number {
  if (beaufort <= 2) return 0;
  return Math.round(clamp((beaufort - 2) / 9, 0, 1) * 1000) / 1000;
}

/**
 * Water patch opacity vs camera altitude (meters).
 * Full visibility below 35 km, smooth fade 35–80 km, 0 above 80 km so orbital view stays crisp.
 */
export function patchOpacityForAltitude(cameraAltM: number): number {
  if (cameraAltM <= 35_000) return 0.88;
  if (cameraAltM >= 80_000) return 0;
  const t = (cameraAltM - 35_000) / 45_000;
  return Math.round(0.88 * (1 - t) * 1000) / 1000;
}

/** Offset (lat, lon) by eastM and northM meters. */
function offsetLatLon(lat: number, lon: number, eastM: number, northM: number): [number, number] {
  const dLat = northM / 111_320;
  const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  const dLon = eastM / (111_320 * cosLat);
  return [lon + dLon, lat + dLat];
}

/**
 * Compute Kelvin V-wake arms (classic 19.47° half-angle) and stern foam trail
 * as [lon, lat] coordinate arrays behind the vessel.
 */
export function kelvinWakeGeometry(
  lat: number,
  lon: number,
  headingDeg: number,
  speedKt: number,
  beamM: number,
  lengthM: number
): KelvinWakeCoords {
  if (speedKt < 0.8) {
    return { portArm: [], stbdArm: [], sternFoam: [] };
  }

  const speedFactor = clamp(speedKt / 18, 0.25, 2.2);
  const wakeLenM = clamp(lengthM * 3.2 * speedFactor, 90, 1800);
  const sternOffsetM = lengthM * 0.48;
  const halfBeam = Math.max(2, beamM * 0.45);
  const hdgRad = (headingDeg * Math.PI) / 180;
  // Unit forward vector (east, north) and starboard vector (east, north)
  const fwdE = Math.sin(hdgRad);
  const fwdN = Math.cos(hdgRad);
  const stbdE = Math.cos(hdgRad);
  const stbdN = -Math.sin(hdgRad);

  const kelvinTan = Math.tan((19.47 * Math.PI) / 180);
  const segments = 8;

  const portArm: [number, number][] = [];
  const stbdArm: [number, number][] = [];
  const sternFoam: [number, number][] = [];

  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    const distAft = sternOffsetM + frac * wakeLenM;
    const spread = halfBeam + frac * wakeLenM * kelvinTan;

    const baseE = -fwdE * distAft;
    const baseN = -fwdN * distAft;

    portArm.push(offsetLatLon(lat, lon, baseE - stbdE * spread, baseN - stbdN * spread));
    stbdArm.push(offsetLatLon(lat, lon, baseE + stbdE * spread, baseN + stbdN * spread));

    if (i <= 5) {
      const foamAft = sternOffsetM + (i / 5) * wakeLenM * 0.65;
      sternFoam.push(offsetLatLon(lat, lon, -fwdE * foamAft, -fwdN * foamAft));
    }
  }

  return { portArm, stbdArm, sternFoam };
}

/** Map marine weather to Cesium scene fog & skyAtmosphere mood parameters. */
export function atmosphereParamsForWeather(weather: MarineWeather): AtmosphereParams {
  const visClamped = clamp(weather.visibilityNm, 0.3, 15);
  // Higher fog density when visibility drops in storms/snow/blizzard
  const fogDensity =
    visClamped >= 10
      ? 0.00012
      : Math.round((0.00015 + ((10 - visClamped) / 10) * 0.00145) * 100000) / 100000;

  let brightnessShift = -weather.cloudCover * 0.28;
  let saturationShift = -weather.cloudCover * 0.35;

  if (weather.isNight) {
    brightnessShift = -0.62;
    saturationShift = -0.45;
  } else if (weather.beaufort >= 9) {
    brightnessShift = Math.min(brightnessShift, -0.35);
    saturationShift = Math.min(saturationShift, -0.45);
  }

  return {
    fogDensity,
    brightnessShift: Math.round(brightnessShift * 100) / 100,
    saturationShift: Math.round(saturationShift * 100) / 100,
    enableLighting: weather.isNight || weather.beaufort >= 8,
  };
}

const OCEAN_WATER_GLSL = `
uniform float u_time;
uniform float u_windSpeed;
uniform float u_windDir;
uniform float u_waveHeight;
uniform float u_whitecap;
uniform float u_depthFactor;
uniform float u_opacity;
uniform vec4 u_shallowColor;
uniform vec4 u_deepColor;

float waveOctave(vec2 p, vec2 dir, float freq, float speed, float t) {
  float phase = dot(p, dir) * freq + t * speed;
  return sin(phase);
}

czm_material czm_getMaterial(czm_materialInput materialInput) {
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec2 st = materialInput.st;

  // Radial vignette so the local ocean patch feathers smoothly into the globe
  float dist = length(st - vec2(0.5));
  float edgeFade = smoothstep(0.50, 0.32, dist);
  float alpha = edgeFade * u_opacity;

  vec2 uv = st * 64.0;
  vec2 wDir = vec2(sin(u_windDir), cos(u_windDir));
  vec2 wPerp = vec2(-wDir.y, wDir.x);

  float speedScale = 0.6 + u_windSpeed * 0.04;
  float h1 = waveOctave(uv, wDir, 1.35, 1.9 * speedScale, u_time);
  float h2 = waveOctave(uv, normalize(wDir * 0.8 + wPerp * 0.6), 2.4, 2.5 * speedScale, u_time * 1.13);
  float h3 = waveOctave(uv, normalize(wDir * 0.7 - wPerp * 0.7), 4.6, 3.2 * speedScale, u_time * 0.91);
  float h4 = waveOctave(uv, wPerp, 8.5, 4.1 * speedScale, u_time * 1.37);

  float waveSum = h1 * 0.42 + h2 * 0.28 + h3 * 0.18 + h4 * 0.12;
  float slopeScale = clamp(0.15 + u_waveHeight * 0.08, 0.15, 0.95);

  vec3 n = normalize(vec3(
    (h1 * 0.35 + h3 * 0.25) * slopeScale,
    (h2 * 0.35 + h4 * 0.25) * slopeScale,
    1.0
  ));

  vec3 baseWater = mix(u_shallowColor.rgb, u_deepColor.rgb, clamp(u_depthFactor, 0.0, 1.0));

  // Sun specular glint + Fresnel sky reflection
  vec3 sunDir = normalize(vec3(0.42, 0.38, 0.82));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(sunDir + viewDir);
  float spec = pow(max(dot(n, halfVec), 0.0), 42.0) * 0.65;
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0) * 0.32;

  // Beaufort-scaled whitecaps on wave crests
  float crest = smoothstep(0.48 - u_whitecap * 0.28, 0.88, waveSum);
  float foam = crest * u_whitecap * 0.82;

  vec3 color = baseWater + vec3(0.14, 0.22, 0.30) * fresnel + vec3(1.0, 0.97, 0.90) * spec;
  color = mix(color, vec3(0.92, 0.96, 0.99), foam);

  material.diffuse = color;
  material.specular = 0.55;
  material.shininess = 28.0;
  material.alpha = alpha;
  return material;
}
`;

/** Build hexagonal footprint around an iceberg center for 3D extrusion. */
function icebergPolygonDegrees(berg: IcebergHazard): number[] {
  const coords: number[] = [];
  const sides = 7;
  for (let i = 0; i < sides; i++) {
    const ang = (i / sides) * Math.PI * 2;
    const jitter = 0.78 + 0.32 * Math.sin(i * 2.7 + berg.lat * 100);
    const r = berg.radiusM * jitter;
    const [lon, lat] = offsetLatLon(berg.lat, berg.lon, Math.cos(ang) * r, Math.sin(ang) * r);
    coords.push(lon, lat);
  }
  return coords;
}

export function createWaterVisuals(viewer: Cesium.Viewer): WaterVisualsController {
  let simTime = 0;
  let patchCenterLat = Number.NaN;
  let patchCenterLon = Number.NaN;
  let waterPrimitive: Cesium.Primitive | null = null;
  let destroyed = false;

  // Save original scene atmosphere settings for clean restore
  const origFogEnabled = viewer.scene.fog.enabled;
  const origFogDensity = viewer.scene.fog.density;
  const origLighting = viewer.scene.globe.enableLighting;
  const origSkyBright = viewer.scene.skyAtmosphere?.brightnessShift ?? 0;
  const origSkySat = viewer.scene.skyAtmosphere?.saturationShift ?? 0;

  const waterMaterial = new Cesium.Material({
    fabric: {
      type: 'NigSailsOceanWater',
      uniforms: {
        u_time: 0,
        u_windSpeed: 10,
        u_windDir: 0,
        u_waveHeight: 1.0,
        u_whitecap: 0.1,
        u_depthFactor: 0.5,
        u_opacity: 0.85,
        u_shallowColor: new Cesium.Color(0.08, 0.42, 0.48, 0.92),
        u_deepColor: new Cesium.Color(0.015, 0.08, 0.22, 0.96),
      },
      source: OCEAN_WATER_GLSL,
    },
    translucent: true,
  });

  function rebuildWaterPatch(lat: number, lon: number): void {
    if (waterPrimitive) {
      viewer.scene.primitives.remove(waterPrimitive);
      waterPrimitive = null;
    }
    const halfDegLat = 0.085; // ~9.5 km radius patch
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const halfDegLon = halfDegLat / cosLat;

    const rect = Cesium.Rectangle.fromDegrees(
      lon - halfDegLon,
      clamp(lat - halfDegLat, -85, 85),
      lon + halfDegLon,
      clamp(lat + halfDegLat, -85, 85)
    );

    waterPrimitive = new Cesium.Primitive({
      geometryInstances: new Cesium.GeometryInstance({
        geometry: new Cesium.RectangleGeometry({
          rectangle: rect,
          height: 0.25,
          vertexFormat: Cesium.MaterialAppearance.MaterialSupport.TEXTURED.vertexFormat,
        }),
      }),
      appearance: new Cesium.MaterialAppearance({
        material: waterMaterial,
        translucent: true,
        flat: false,
      }),
      asynchronous: false,
    });

    viewer.scene.primitives.add(waterPrimitive);
    patchCenterLat = lat;
    patchCenterLon = lon;
  }

  // Kelvin V-wake & stern foam dynamic polylines
  let wakePortPositions: Cesium.Cartesian3[] = [];
  let wakeStbdPositions: Cesium.Cartesian3[] = [];
  let wakeSternPositions: Cesium.Cartesian3[] = [];
  let wakeVisible = false;

  const wakeEntities: Cesium.Entity[] = [];
  const makeWakeEntity = (
    name: string,
    getter: () => Cesium.Cartesian3[],
    width: number,
    alpha: number
  ): Cesium.Entity => {
    const ent = viewer.entities.add({
      name,
      polyline: {
        show: new Cesium.CallbackProperty(() => wakeVisible && getter().length >= 2, false),
        positions: new Cesium.CallbackProperty(() => getter(), false),
        width,
        material: new Cesium.PolylineGlowMaterialProperty({
          glowPower: 0.28,
          color: Cesium.Color.fromCssColorString('#d8f3ff').withAlpha(alpha),
        }),
      },
    });
    wakeEntities.push(ent);
    return ent;
  };

  makeWakeEntity('Kelvin Wake Port', () => wakePortPositions, 5, 0.52);
  makeWakeEntity('Kelvin Wake Starboard', () => wakeStbdPositions, 5, 0.52);
  makeWakeEntity('Stern Foam Trail', () => wakeSternPositions, 8, 0.65);

  const icebergEntities: Cesium.Entity[] = [];

  function setIcebergs(icebergs: readonly IcebergHazard[]): void {
    for (const ent of icebergEntities) {
      viewer.entities.remove(ent);
    }
    icebergEntities.length = 0;

    for (const berg of icebergs) {
      const ent = viewer.entities.add({
        name: berg.name,
        position: Cesium.Cartesian3.fromDegrees(berg.lon, berg.lat, berg.heightM + 4),
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(icebergPolygonDegrees(berg)),
          height: -2,
          extrudedHeight: berg.heightM,
          material: Cesium.Color.fromCssColorString('#dff4ff').withAlpha(0.95),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString('#8ecae6').withAlpha(0.85),
        },
        label: {
          text: berg.name,
          font: '11px monospace',
          fillColor: Cesium.Color.fromCssColorString('#e0f7ff'),
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 14_000),
        },
      });
      icebergEntities.push(ent);
    }
  }

  function update(
    vesselPos: { lat: number; lon: number },
    headingDeg: number,
    speedKt: number,
    beamM: number,
    lengthM: number,
    isSubmerged: boolean,
    weather: MarineWeather,
    depthM: number,
    dt: number
  ): void {
    if (destroyed) return;
    simTime += Math.max(0, Math.min(dt, 0.25));

    const camAlt = viewer.camera.positionCartographic?.height ?? 500;
    const opacity = patchOpacityForAltitude(camAlt);

    if (opacity > 0.01) {
      const needsRebuild =
        !waterPrimitive ||
        !Number.isFinite(patchCenterLat) ||
        Math.abs(vesselPos.lat - patchCenterLat) > 0.018 ||
        Math.abs(vesselPos.lon - patchCenterLon) > 0.022;
      if (needsRebuild) {
        rebuildWaterPatch(vesselPos.lat, vesselPos.lon);
      }
      if (waterPrimitive) waterPrimitive.show = true;

      const c = waterColorForDepth(depthM);
      const uniforms = waterMaterial.uniforms as Record<string, unknown>;
      uniforms.u_time = simTime;
      uniforms.u_windSpeed = weather.windSpeedKt;
      uniforms.u_windDir = (weather.windFromDeg * Math.PI) / 180;
      uniforms.u_waveHeight = weather.waveHeightM;
      uniforms.u_whitecap = whitecapFactor(weather.beaufort);
      uniforms.u_depthFactor = clamp(Math.log10(Math.max(1, depthM)) / 3.6, 0, 1);
      uniforms.u_opacity = opacity;
      uniforms.u_shallowColor = new Cesium.Color(c.r * 1.25, c.g * 1.2, c.b * 1.1, c.a);
      uniforms.u_deepColor = new Cesium.Color(c.r * 0.75, c.g * 0.85, c.b, c.a);
    } else if (waterPrimitive) {
      waterPrimitive.show = false;
    }

    // Update Kelvin V-wake
    wakeVisible = !isSubmerged && speedKt >= 0.8;
    if (wakeVisible) {
      const geom = kelvinWakeGeometry(
        vesselPos.lat,
        vesselPos.lon,
        headingDeg,
        speedKt,
        beamM,
        lengthM
      );
      const toC3 = (pts: [number, number][]) =>
        pts.map(([lo, la]) => Cesium.Cartesian3.fromDegrees(lo, la, 0.8));
      wakePortPositions = toC3(geom.portArm);
      wakeStbdPositions = toC3(geom.stbdArm);
      wakeSternPositions = toC3(geom.sternFoam);
    } else {
      wakePortPositions = [];
      wakeStbdPositions = [];
      wakeSternPositions = [];
    }

    // Atmosphere & storm visibility
    const atmo = atmosphereParamsForWeather(weather);
    viewer.scene.fog.enabled = true;
    viewer.scene.fog.density = atmo.fogDensity;
    viewer.scene.globe.enableLighting = atmo.enableLighting;
    if (viewer.scene.skyAtmosphere) {
      viewer.scene.skyAtmosphere.brightnessShift = atmo.brightnessShift;
      viewer.scene.skyAtmosphere.saturationShift = atmo.saturationShift;
    }
  }

  function destroy(): void {
    destroyed = true;
    if (waterPrimitive) {
      viewer.scene.primitives.remove(waterPrimitive);
      waterPrimitive = null;
    }
    for (const ent of wakeEntities) viewer.entities.remove(ent);
    wakeEntities.length = 0;
    for (const ent of icebergEntities) viewer.entities.remove(ent);
    icebergEntities.length = 0;

    viewer.scene.fog.enabled = origFogEnabled;
    viewer.scene.fog.density = origFogDensity;
    viewer.scene.globe.enableLighting = origLighting;
    if (viewer.scene.skyAtmosphere) {
      viewer.scene.skyAtmosphere.brightnessShift = origSkyBright;
      viewer.scene.skyAtmosphere.saturationShift = origSkySat;
    }
  }

  return { update, setIcebergs, destroy };
}
