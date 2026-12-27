/**
 * Semi-realistic CesiumJS ocean water patch (5-octave directional Gerstner/FBM wave normals,
 * Schlick Fresnel sky reflection, Beer-Lambert bathymetry depth tint, GGX sun specular glitter,
 * Beaufort whitecaps & Langmuir wind-driven foam streaks), dynamic Kelvin V-wake with prop wash
 * and animated bow spray collar, 3D iceberg hazards, and storm/night atmosphere controller
 * for nig-sails.
 *
 * Pure helper functions are exported without requiring a WebGL context so unit tests
 * can verify all geometry, optical, and color math directly in Node.
 */

import * as Cesium from 'cesium';
import type { IcebergHazard, MarineWeather } from './oceanWeather.ts';

export type RgbaColor = { r: number; g: number; b: number; a: number };
export type RgbColor = { r: number; g: number; b: number };

export type KelvinWakeCoords = {
  portArm: [number, number][];
  stbdArm: [number, number][];
  sternFoam: [number, number][];
};

export type KelvinWakeArmsResult = KelvinWakeCoords & {
  propWashCenter: [number, number][];
  bowSprayPort: [number, number][];
  bowSprayStbd: [number, number][];
  halfAngleDeg: number;
  wakeLengthM: number;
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

const KELVIN_HALF_ANGLE_DEG = 19.47;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Schlick approximation for Fresnel reflectance on a water surface.
 * Default F0 = 0.02 corresponds to seawater refractive index n ≈ 1.333.
 */
export function computeFresnelReflectance(cosTheta: number, f0 = 0.02): number {
  const c = clamp(cosTheta, 0, 1);
  const f = clamp(f0, 0, 1);
  const oneMinusC = 1 - c;
  const pow5 = oneMinusC * oneMinusC * oneMinusC * oneMinusC * oneMinusC;
  return clamp(f + (1 - f) * pow5, 0, 1);
}

/**
 * Beer-Lambert bathymetry-driven water tint (RGB in [0..1]):
 * - Shallow coastal/harbour (< 18 m): crystal turquoise/emerald
 * - Continental shelf (20–200 m): rich slate-blue
 * - Deep ocean abyss (> 500 m): deep abyssal navy
 */
export function depthWaterTintRgb(depthM: number): RgbColor {
  const d = Math.max(0, depthM);

  // Optical absorption profile inspired by Jerlov Type IB/II seawater
  // blended smoothly across shallow, shelf, and abyssal regimes.
  const shallowR = 0.095;
  const shallowG = 0.51;
  const shallowB = 0.54;

  const shelfR = 0.042;
  const shelfG = 0.235;
  const shelfB = 0.385;

  const abyssR = 0.012;
  const abyssG = 0.058;
  const abyssB = 0.165;

  if (d <= 20) {
    // Exponential Beer-Lambert attenuation in the top 20 m
    const t = 1 - Math.exp(-d / 9.5);
    const blend = smoothstep(0, 1, t);
    return {
      r: lerp(shallowR, shelfR, blend * 0.78),
      g: lerp(shallowG, shelfG, blend * 0.78),
      b: lerp(shallowB, shelfB, blend * 0.78),
    };
  }

  if (d <= 200) {
    const startT = 1 - Math.exp(-20 / 9.5);
    const baseR = lerp(shallowR, shelfR, smoothstep(0, 1, startT) * 0.78);
    const baseG = lerp(shallowG, shelfG, smoothstep(0, 1, startT) * 0.78);
    const baseB = lerp(shallowB, shelfB, smoothstep(0, 1, startT) * 0.78);

    const t = smoothstep(20, 200, d);
    return {
      r: lerp(baseR, lerp(shelfR, abyssR, 0.35), t),
      g: lerp(baseG, lerp(shelfG, abyssG, 0.35), t),
      b: lerp(baseB, lerp(shelfB, abyssB, 0.35), t),
    };
  }

  const shelfEndR = lerp(shelfR, abyssR, 0.35);
  const shelfEndG = lerp(shelfG, abyssG, 0.35);
  const shelfEndB = lerp(shelfB, abyssB, 0.35);
  const t = smoothstep(200, 1600, d);
  return {
    r: lerp(shelfEndR, abyssR, t),
    g: lerp(shelfEndG, abyssG, t),
    b: lerp(shelfEndB, abyssB, t),
  };
}

/** Map water depth (meters) to realistic shallow-turquoise -> shelf-slate -> abyssal-navy RGBA. */
export function waterColorForDepth(depthM: number): RgbaColor {
  const rgb = depthWaterTintRgb(depthM);
  const d = Math.max(0, depthM);
  const a = d < 20 ? lerp(0.9, 0.93, d / 20) : d < 200 ? lerp(0.93, 0.95, (d - 20) / 180) : 0.96;
  return { ...rgb, a };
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
  if (cameraAltM <= 35_000) return 0.9;
  if (cameraAltM >= 80_000) return 0;
  const t = (cameraAltM - 35_000) / 45_000;
  return Math.round(0.9 * (1 - t) * 1000) / 1000;
}

/** Offset (lat, lon) by eastM and northM meters, returning [lon, lat]. */
function offsetLatLon(lat: number, lon: number, eastM: number, northM: number): [number, number] {
  const dLat = northM / 111_320;
  const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  const dLon = eastM / (111_320 * cosLat);
  return [lon + dLon, lat + dLat];
}

/**
 * Compute dual-arm Kelvin V-wake (±19.47° half-angle), aerated turbulent propeller wash centerline,
 * and animated bow spray collar arcs (active when speedKt > 4) as [lon, lat] arrays.
 */
export function kelvinWakeArms(
  lat: number,
  lon: number,
  headingDeg: number,
  speedKt: number,
  beamM: number,
  lengthM: number
): KelvinWakeArmsResult {
  if (speedKt < 0.8) {
    return {
      portArm: [],
      stbdArm: [],
      sternFoam: [],
      propWashCenter: [],
      bowSprayPort: [],
      bowSprayStbd: [],
      halfAngleDeg: KELVIN_HALF_ANGLE_DEG,
      wakeLengthM: 0,
    };
  }

  const speedFactor = clamp(speedKt / 18, 0.25, 2.3);
  const wakeLenM = clamp(lengthM * 3.4 * speedFactor, 90, 1950);
  const sternOffsetM = lengthM * 0.48;
  const bowOffsetM = lengthM * 0.48;
  const halfBeam = Math.max(2, beamM * 0.46);
  const hdgRad = (headingDeg * Math.PI) / 180;

  // Unit forward vector (east, north) and starboard vector (east, north)
  const fwdE = Math.sin(hdgRad);
  const fwdN = Math.cos(hdgRad);
  const stbdE = Math.cos(hdgRad);
  const stbdN = -Math.sin(hdgRad);

  const kelvinTan = Math.tan((KELVIN_HALF_ANGLE_DEG * Math.PI) / 180);
  const segments = 10;

  const portArm: [number, number][] = [];
  const stbdArm: [number, number][] = [];
  const propWashCenter: [number, number][] = [];

  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    const distAft = sternOffsetM + frac * wakeLenM;
    const spread = halfBeam + frac * wakeLenM * kelvinTan;

    const baseE = -fwdE * distAft;
    const baseN = -fwdN * distAft;

    portArm.push(offsetLatLon(lat, lon, baseE - stbdE * spread, baseN - stbdN * spread));
    stbdArm.push(offsetLatLon(lat, lon, baseE + stbdE * spread, baseN + stbdN * spread));

    if (i <= 7) {
      const foamAft = sternOffsetM + (i / 7) * wakeLenM * 0.72;
      propWashCenter.push(offsetLatLon(lat, lon, -fwdE * foamAft, -fwdN * foamAft));
    }
  }

  // Bow wave / spray collar when moving above 4 kt
  const bowSprayPort: [number, number][] = [];
  const bowSprayStbd: [number, number][] = [];
  if (speedKt > 4) {
    const sprayScale = clamp((speedKt - 4) / 20, 0.25, 1.35);
    const bowArcLen = clamp(lengthM * 0.28 * sprayScale, 8, 95);
    const bowFlare = halfBeam * (0.95 + 0.55 * sprayScale);
    const bowSegs = 5;
    for (let i = 0; i <= bowSegs; i++) {
      const frac = i / bowSegs;
      // Starts right at the stem and sweeps aft and outward like a curling bow wave
      const alongFwd = bowOffsetM - frac * bowArcLen;
      const latOut = Math.pow(frac, 0.72) * bowFlare;
      const baseE = fwdE * alongFwd;
      const baseN = fwdN * alongFwd;
      bowSprayPort.push(offsetLatLon(lat, lon, baseE - stbdE * latOut, baseN - stbdN * latOut));
      bowSprayStbd.push(offsetLatLon(lat, lon, baseE + stbdE * latOut, baseN + stbdN * latOut));
    }
  }

  return {
    portArm,
    stbdArm,
    sternFoam: propWashCenter,
    propWashCenter,
    bowSprayPort,
    bowSprayStbd,
    halfAngleDeg: KELVIN_HALF_ANGLE_DEG,
    wakeLengthM: Math.round(wakeLenM),
  };
}

/**
 * Backwards-compatible Kelvin V-wake geometry helper returning portArm, stbdArm, and sternFoam.
 */
export function kelvinWakeGeometry(
  lat: number,
  lon: number,
  headingDeg: number,
  speedKt: number,
  beamM: number,
  lengthM: number
): KelvinWakeCoords {
  const full = kelvinWakeArms(lat, lon, headingDeg, speedKt, beamM, lengthM);
  return {
    portArm: full.portArm,
    stbdArm: full.stbdArm,
    sternFoam: full.sternFoam,
  };
}

/** Map marine weather to Cesium scene fog & skyAtmosphere mood parameters. */
export function atmosphereParamsForWeather(weather: MarineWeather): AtmosphereParams {
  const visClamped = clamp(weather.visibilityNm, 0.25, 15);
  // Crisp scattering in clear air, ramping smoothly into horizon haze / rain-squall fog
  let fogDensity =
    visClamped >= 10
      ? 0.0001
      : Math.round((0.00014 + Math.pow((10 - visClamped) / 10, 1.15) * 0.00155) * 100000) / 100000;

  if (weather.precipitation === 'heavy-rain' || weather.precipitation === 'blizzard') {
    fogDensity = Math.round((fogDensity + 0.00035) * 100000) / 100000;
  } else if (weather.precipitation === 'rain' || weather.precipitation === 'snow') {
    fogDensity = Math.round((fogDensity + 0.00016) * 100000) / 100000;
  }

  let brightnessShift = -weather.cloudCover * 0.26;
  let saturationShift = -weather.cloudCover * 0.34;

  if (weather.precipitation === 'heavy-rain' || weather.precipitation === 'blizzard') {
    brightnessShift -= 0.1;
    saturationShift -= 0.12;
  } else if (weather.precipitation === 'rain' || weather.precipitation === 'snow') {
    brightnessShift -= 0.05;
    saturationShift -= 0.06;
  }

  if (weather.isNight) {
    // Moonless North Atlantic night mood (e.g., RMS Titanic April 1912)
    brightnessShift = -0.66;
    saturationShift = -0.48;
  } else if (weather.beaufort >= 9) {
    brightnessShift = Math.min(brightnessShift, -0.36);
    saturationShift = Math.min(saturationShift, -0.46);
  }

  return {
    fogDensity,
    brightnessShift: Math.round(clamp(brightnessShift, -0.85, 0.15) * 100) / 100,
    saturationShift: Math.round(clamp(saturationShift, -0.85, 0.15) * 100) / 100,
    enableLighting: weather.isNight || weather.beaufort >= 8,
  };
}

/**
 * Upgraded 5-octave directional Gerstner/FBM GLSL ocean water shader:
 * - Wind-aligned wave normal synthesis across 5 octaves + micro-ripple detail
 * - Schlick Fresnel sky reflection using true eye-space view vector
 * - 3-stop Beer-Lambert bathymetry depth tinting + backlit wave-crest translucency
 * - GGX micro-facet sun specular glitter path (and subtle moonlight shimmer at night)
 * - Beaufort-scaled breaking whitecaps + wind-aligned Langmuir foam streaks
 * - Smooth radial vignette edge feathering into the Cesium globe
 */
export function buildOceanMaterialSource(): string {
  return `
uniform float u_time;
uniform float u_windSpeed;
uniform float u_windDir;
uniform float u_waveHeight;
uniform float u_whitecap;
uniform float u_depthFactor;
uniform float u_opacity;
uniform float u_cloudCover;
uniform float u_isNight;
uniform vec4 u_shallowColor;
uniform vec4 u_shelfColor;
uniform vec4 u_deepColor;
uniform vec4 u_skyColor;
uniform vec4 u_sunColor;

// Compact hash / value noise for organic foam breakup and micro-ripples
float nsHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float nsNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = nsHash(i);
  float b = nsHash(i + vec2(1.0, 0.0));
  float c = nsHash(i + vec2(0.0, 1.0));
  float d = nsHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// Single Gerstner-like wave octave returning (height, dH/dx, dH/dy)
vec3 gerstnerOctave(vec2 p, vec2 dir, float freq, float speed, float steepness, float t) {
  float phase = dot(p, dir) * freq + t * speed;
  float s = sin(phase);
  float c = cos(phase);
  // Sharpen crests slightly like trochoidal Gerstner waves
  float h = s + 0.22 * steepness * (c * c - 0.5);
  float dh = (c - 0.44 * steepness * s * c) * freq;
  return vec3(h, dir.x * dh, dir.y * dh);
}

czm_material czm_getMaterial(czm_materialInput materialInput) {
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec2 st = materialInput.st;

  // Smooth radial feathering so the animated water patch blends seamlessly into the globe
  float dist = length(st - vec2(0.5));
  float edge = smoothstep(0.50, 0.24, dist);
  float edgeFade = edge * edge * (3.0 - 2.0 * edge);
  float alpha = edgeFade * u_opacity;

  vec2 uv = st * 78.0;
  vec2 wDir = vec2(sin(u_windDir), cos(u_windDir));
  vec2 wPerp = vec2(-wDir.y, wDir.x);

  float speedScale = 0.55 + clamp(u_windSpeed, 0.0, 75.0) * 0.036;
  float steep = clamp(0.25 + u_waveHeight * 0.14, 0.25, 1.0);

  // 5-octave directional Gerstner/FBM wave synthesis aligned to live wind direction
  vec3 o1 = gerstnerOctave(uv, wDir, 1.05, 1.55 * speedScale, steep, u_time);
  vec3 o2 = gerstnerOctave(uv, normalize(wDir * 0.86 + wPerp * 0.51), 1.95, 2.05 * speedScale, steep * 0.9, u_time * 1.09);
  vec3 o3 = gerstnerOctave(uv, normalize(wDir * 0.78 - wPerp * 0.62), 3.65, 2.65 * speedScale, steep * 0.8, u_time * 0.93);
  vec3 o4 = gerstnerOctave(uv, normalize(wDir * 0.35 + wPerp * 0.94), 6.80, 3.45 * speedScale, steep * 0.65, u_time * 1.21);
  vec3 o5 = gerstnerOctave(uv, normalize(-wDir * 0.25 + wPerp * 0.97), 12.6, 4.40 * speedScale, steep * 0.5, u_time * 1.37);

  // Subtle FBM micro-ripple perturbation to break up geometric regularity
  vec2 rippleUv = uv * 2.1 + wDir * (u_time * 0.55 * speedScale);
  float rA = nsNoise(rippleUv);
  float rB = nsNoise(rippleUv + vec2(0.18, 0.0));
  float rC = nsNoise(rippleUv + vec2(0.0, 0.18));
  vec2 microGrad = vec2(rB - rA, rC - rA) * 1.9;

  float waveHeightSum =
    o1.x * 0.36 + o2.x * 0.25 + o3.x * 0.18 + o4.x * 0.13 + o5.x * 0.08;

  vec2 grad =
    o1.yz * 0.30 + o2.yz * 0.24 + o3.yz * 0.20 + o4.yz * 0.15 + o5.yz * 0.11 + microGrad * 0.22;

  float slopeScale = clamp(0.11 + u_waveHeight * 0.065, 0.11, 0.88);
  vec3 tangentNormal = normalize(vec3(-grad.x * slopeScale, -grad.y * slopeScale, 1.0));

  // Transform wave normal to eye space for physically grounded Fresnel & GGX specular
  vec3 nEC = normalize(materialInput.tangentToEyeMatrix * tangentNormal);
  vec3 viewEC = normalize(materialInput.positionToEyeEC);
  float NdotV = max(dot(nEC, viewEC), 0.02);

  // Schlick Fresnel reflection (F0 = 0.02 for seawater)
  float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);
  float fresnelStrength = mix(0.86, 0.58, clamp(u_cloudCover, 0.0, 1.0));

  // 3-stop Beer-Lambert bathymetry depth tinting
  float df = clamp(u_depthFactor, 0.0, 1.0);
  vec3 waterBody = df < 0.5
    ? mix(u_shallowColor.rgb, u_shelfColor.rgb, df * 2.0)
    : mix(u_shelfColor.rgb, u_deepColor.rgb, (df - 0.5) * 2.0);

  // Subtle backlit turquoise subsurface scatter on elevated wave crests
  float sssMask = smoothstep(0.15, 0.95, waveHeightSum) * (1.0 - df * 0.65) * (1.0 - u_isNight * 0.85);
  vec3 sssTint = vec3(0.05, 0.34, 0.36) * sssMask * 0.38;

  // Horizon sky reflection color (muted during overcast storms & night)
  vec3 skyRefl = mix(u_skyColor.rgb, vec3(0.36, 0.42, 0.48), clamp(u_cloudCover, 0.0, 1.0) * 0.65);
  skyRefl = mix(skyRefl, vec3(0.03, 0.06, 0.11), clamp(u_isNight, 0.0, 1.0));

  vec3 baseColor = mix(waterBody + sssTint, skyRefl, clamp(fresnel * fresnelStrength, 0.0, 0.92));

  // GGX micro-facet sun specular glitter path
  vec3 sunEC = normalize(czm_sunDirectionEC);
  // Keep a clean directional highlight even when sun is below horizon (moonlight)
  vec3 lightDir = mix(sunEC, normalize(vec3(0.28, 0.42, 0.86)), clamp(u_isNight, 0.0, 1.0) * 0.7);
  vec3 halfVec = normalize(lightDir + viewEC);
  float NdotH = max(dot(nEC, halfVec), 0.0);
  float NdotL = max(dot(nEC, lightDir), 0.0);

  float roughness = clamp(0.075 + u_whitecap * 0.19 + u_cloudCover * 0.08, 0.075, 0.38);
  float a2 = roughness * roughness * roughness * roughness;
  float denom = (NdotH * NdotH) * (a2 - 1.0) + 1.0;
  float ggxD = a2 / max(3.14159265 * denom * denom, 0.0001);
  float specFade = (1.0 - clamp(u_cloudCover, 0.0, 1.0) * 0.72) * mix(1.0, 0.22, clamp(u_isNight, 0.0, 1.0));
  float spec = clamp(ggxD * 0.042 * (0.35 + 0.65 * NdotL), 0.0, 2.2) * specFade;
  vec3 specColor = mix(u_sunColor.rgb, vec3(0.55, 0.68, 0.86), clamp(u_isNight, 0.0, 1.0));

  // Beaufort-scaled breaking whitecaps on steep crests
  float foamNoise = nsNoise(uv * 1.45 - wDir * u_time * 0.35);
  float crestMask = smoothstep(0.46 - u_whitecap * 0.32, 0.92, waveHeightSum + (foamNoise - 0.5) * 0.32);
  float whitecapFoam = crestMask * u_whitecap * 0.88;

  // Wind-driven Langmuir foam streaks (appear above Beaufort 4, ~11 kt)
  float langmuirEnable = smoothstep(11.0, 26.0, u_windSpeed);
  vec2 streakUv = vec2(dot(uv, wDir) * 0.18 - u_time * 0.12, dot(uv, wPerp) * 1.65);
  float streakBand = nsNoise(streakUv) * nsNoise(streakUv * 2.1 + vec2(3.7, 1.9));
  float langmuirFoam = smoothstep(0.32, 0.66, streakBand) * langmuirEnable * (0.22 + 0.42 * u_whitecap);

  float totalFoam = clamp(whitecapFoam + langmuirFoam, 0.0, 0.95);
  vec3 foamTint = mix(vec3(0.93, 0.96, 0.99), vec3(0.24, 0.30, 0.38), clamp(u_isNight, 0.0, 1.0));

  vec3 finalColor = baseColor + specColor * spec;
  finalColor = mix(finalColor, foamTint, totalFoam);

  material.diffuse = finalColor;
  material.specular = mix(0.65, 0.15, totalFoam);
  material.shininess = mix(44.0, 8.0, totalFoam);
  material.alpha = alpha;
  return material;
}
`;
}

/** Build hexagonal/heptagonal footprint around an iceberg center for 3D extrusion. */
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
      type: 'NigSailsOceanWaterV2',
      uniforms: {
        u_time: 0,
        u_windSpeed: 10,
        u_windDir: 0,
        u_waveHeight: 1.0,
        u_whitecap: 0.1,
        u_depthFactor: 0.5,
        u_opacity: 0.88,
        u_cloudCover: 0.25,
        u_isNight: 0.0,
        u_shallowColor: new Cesium.Color(0.095, 0.51, 0.54, 0.92),
        u_shelfColor: new Cesium.Color(0.042, 0.235, 0.385, 0.94),
        u_deepColor: new Cesium.Color(0.012, 0.058, 0.165, 0.96),
        u_skyColor: new Cesium.Color(0.56, 0.75, 0.92, 1.0),
        u_sunColor: new Cesium.Color(1.0, 0.96, 0.88, 1.0),
      },
      source: buildOceanMaterialSource(),
    },
    translucent: true,
  });

  function rebuildWaterPatch(lat: number, lon: number): void {
    if (waterPrimitive) {
      viewer.scene.primitives.remove(waterPrimitive);
      waterPrimitive = null;
    }
    const halfDegLat = 0.095; // ~10.5 km radius patch with soft feathered edges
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
          vertexFormat: Cesium.MaterialAppearance.MaterialSupport.ALL.vertexFormat,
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

  // Kelvin V-wake, aerated prop wash centerline, and animated bow spray collar
  let wakePortPositions: Cesium.Cartesian3[] = [];
  let wakeStbdPositions: Cesium.Cartesian3[] = [];
  let wakePropWashPositions: Cesium.Cartesian3[] = [];
  let bowSprayPortPositions: Cesium.Cartesian3[] = [];
  let bowSprayStbdPositions: Cesium.Cartesian3[] = [];
  let wakeVisible = false;
  let bowSprayVisible = false;
  let dynamicWakeWidth = 5;
  let dynamicWashWidth = 9;
  let dynamicBowWidth = 6;

  const wakeEntities: Cesium.Entity[] = [];
  const makeWakeEntity = (
    name: string,
    getter: () => Cesium.Cartesian3[],
    visibleGetter: () => boolean,
    widthGetter: () => number,
    colorHex: string,
    alpha: number,
    glowPower: number
  ): Cesium.Entity => {
    const ent = viewer.entities.add({
      name,
      polyline: {
        show: new Cesium.CallbackProperty(() => visibleGetter() && getter().length >= 2, false),
        positions: new Cesium.CallbackProperty(() => getter(), false),
        width: new Cesium.CallbackProperty(() => widthGetter(), false),
        material: new Cesium.PolylineGlowMaterialProperty({
          glowPower,
          color: Cesium.Color.fromCssColorString(colorHex).withAlpha(alpha),
        }),
      },
    });
    wakeEntities.push(ent);
    return ent;
  };

  makeWakeEntity(
    'Kelvin Wake Port',
    () => wakePortPositions,
    () => wakeVisible,
    () => dynamicWakeWidth,
    '#d9f2ff',
    0.55,
    0.26
  );
  makeWakeEntity(
    'Kelvin Wake Starboard',
    () => wakeStbdPositions,
    () => wakeVisible,
    () => dynamicWakeWidth,
    '#d9f2ff',
    0.55,
    0.26
  );
  makeWakeEntity(
    'Aerated Propeller Wash',
    () => wakePropWashPositions,
    () => wakeVisible,
    () => dynamicWashWidth,
    '#eef9ff',
    0.72,
    0.34
  );
  makeWakeEntity(
    'Bow Spray Collar Port',
    () => bowSprayPortPositions,
    () => bowSprayVisible,
    () => dynamicBowWidth,
    '#f5fcff',
    0.82,
    0.42
  );
  makeWakeEntity(
    'Bow Spray Collar Starboard',
    () => bowSprayStbdPositions,
    () => bowSprayVisible,
    () => dynamicBowWidth,
    '#f5fcff',
    0.82,
    0.42
  );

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

      const c = depthWaterTintRgb(depthM);
      const uniforms = waterMaterial.uniforms as Record<string, unknown>;
      uniforms.u_time = simTime;
      uniforms.u_windSpeed = weather.windSpeedKt;
      uniforms.u_windDir = (weather.windFromDeg * Math.PI) / 180;
      uniforms.u_waveHeight = weather.waveHeightM;
      uniforms.u_whitecap = whitecapFactor(weather.beaufort);
      // Map depth onto [0..1] where 0 = <18m turquoise, 0.5 = shelf, 1 = >500m abyss
      const depthNorm =
        depthM <= 18
          ? clamp(depthM / 36, 0, 0.5)
          : depthM <= 200
            ? 0.25 + clamp((depthM - 18) / 182, 0, 1) * 0.35
            : 0.6 + clamp((depthM - 200) / 1200, 0, 1) * 0.4;
      uniforms.u_depthFactor = clamp(depthNorm, 0, 1);
      uniforms.u_opacity = opacity;
      uniforms.u_cloudCover = clamp(weather.cloudCover, 0, 1);
      uniforms.u_isNight = weather.isNight ? 1.0 : 0.0;
      uniforms.u_shallowColor = new Cesium.Color(
        clamp(c.r * 1.15 + 0.03, 0, 1),
        clamp(c.g * 1.18 + 0.06, 0, 1),
        clamp(c.b * 1.1 + 0.05, 0, 1),
        0.93
      );
      uniforms.u_shelfColor = new Cesium.Color(c.r, c.g, c.b, 0.95);
      uniforms.u_deepColor = new Cesium.Color(
        clamp(c.r * 0.62, 0, 1),
        clamp(c.g * 0.68, 0, 1),
        clamp(c.b * 0.82, 0, 1),
        0.97
      );
    } else if (waterPrimitive) {
      waterPrimitive.show = false;
    }

    // Update Kelvin V-wake, prop wash & animated bow spray collar
    wakeVisible = !isSubmerged && speedKt >= 0.8;
    bowSprayVisible = !isSubmerged && speedKt > 4;

    if (wakeVisible) {
      const geom = kelvinWakeArms(
        vesselPos.lat,
        vesselPos.lon,
        headingDeg,
        speedKt,
        beamM,
        lengthM
      );
      const beamScale = clamp(beamM / 18, 0.55, 2.6);
      const speedScale = clamp(speedKt / 16, 0.55, 1.8);
      const pulse = 1 + 0.14 * Math.sin(simTime * 5.2);

      dynamicWakeWidth = clamp(4.2 * beamScale * (0.7 + 0.3 * speedScale), 3, 14);
      dynamicWashWidth = clamp(6.8 * beamScale * speedScale, 4.5, 22);
      dynamicBowWidth = clamp(5.0 * beamScale * speedScale * pulse, 4, 18);

      const toC3 = (pts: [number, number][], elevM: number) =>
        pts.map(([lo, la]) => Cesium.Cartesian3.fromDegrees(lo, la, elevM));

      wakePortPositions = toC3(geom.portArm, 0.75);
      wakeStbdPositions = toC3(geom.stbdArm, 0.75);
      wakePropWashPositions = toC3(geom.propWashCenter, 0.85);
      bowSprayPortPositions = bowSprayVisible ? toC3(geom.bowSprayPort, 1.15) : [];
      bowSprayStbdPositions = bowSprayVisible ? toC3(geom.bowSprayStbd, 1.15) : [];
    } else {
      wakePortPositions = [];
      wakeStbdPositions = [];
      wakePropWashPositions = [];
      bowSprayPortPositions = [];
      bowSprayStbdPositions = [];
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
