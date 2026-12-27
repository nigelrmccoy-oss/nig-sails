/**
 * Real-time ship & submarine helm controller for Nig-Sails v0.2.0.
 * Wires vessels, propulsion, hydrodynamics, autopilot, bathymetry, live/historic weather,
 * animated water visuals, 3D ship renderer, bridge HUD, keyboard helm, and Gamepad API.
 */

import * as Cesium from 'cesium';
import type { AisShip } from '../ais.ts';
import { VESSELS, getVessel, type VesselClass, type VesselSpec } from './vessels.ts';
import { EOT_ORDER, EOT_TARGET_FRAC, type EOT } from './propulsion.ts';
import {
  createVesselState,
  stepVessel,
  type EnvironmentSample,
  type Hazard,
  type HelmInput,
  type VesselState,
} from './hydrodynamics.ts';
import {
  WORLD_HARBOURS,
  createAutopilotState,
  haversineNm,
  initialBearingDeg,
  stepAutopilot,
  type AutopilotState,
  type Waypoint,
} from './autopilot.ts';
import { depthAlarmState, sampleDepthM, underKeelClearance } from './bathymetryDepth.ts';
import {
  HISTORIC_SCENARIOS,
  fetchLiveMarineWeather,
  getScenarioById,
  sampleScenarioWeather,
  type MarineWeather,
} from './oceanWeather.ts';
import { createWaterVisuals } from './waterVisuals.ts';
import { createHarbourVisuals } from './harbourVisuals.ts';
import { createShipRenderer, type CameraMode } from './shipRenderer.ts';
import { createGamepadHelm, pollGamepad } from '../ui/gamepadHelm.ts';
import {
  RADAR_RANGES,
  mountHelmHud,
  type CameraModeId,
  type HelmHudSnapshot,
  type RadarContact,
  type RadarRangeNm,
  type ScenarioMenuOption,
  type TelegraphOrder,
  type VesselClassId,
} from '../ui/helmHud.ts';
import { isNavalGuideOpen, closeNavalGuide, openNavalGuide } from '../ui/navalGuide.ts';
import {
  mountNavPlotter,
  type NavPlotterBreadcrumb,
  type NavPlotterSnapshot,
} from '../ui/navPlotter.ts';

const CAMERA_MODES: readonly CameraMode[] = ['follow', 'bridge', 'chart', 'free'];
const LIVE_WEATHER_REFRESH_S = 90;

function toHudVesselClass(c: VesselClass): VesselClassId {
  return c === 'aircraft-carrier' ? 'nuclear-carrier' : c;
}

function wrap360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function stepTelegraphOrder(current: EOT, delta: 1 | -1): EOT {
  const idx = EOT_ORDER.indexOf(current);
  const nextIdx = clamp((idx < 0 ? 4 : idx) + delta, 0, EOT_ORDER.length - 1);
  return EOT_ORDER[nextIdx];
}

function computeApparentWind(
  trueWindKt: number,
  trueWindFromDeg: number,
  vesselHeadingDeg: number,
  vesselSpeedKt: number,
): { kt: number; dirDeg: number } {
  const rad = Math.PI / 180;
  const wTo = (trueWindFromDeg + 180) * rad;
  const wx = trueWindKt * Math.sin(wTo);
  const wy = trueWindKt * Math.cos(wTo);
  const vh = vesselHeadingDeg * rad;
  const vx = vesselSpeedKt * Math.sin(vh);
  const vy = vesselSpeedKt * Math.cos(vh);
  const ax = wx - vx;
  const ay = wy - vy;
  const kt = Math.hypot(ax, ay);
  const fromDeg = kt < 0.05 ? trueWindFromDeg : wrap360((Math.atan2(-ax, -ay) * 180) / Math.PI);
  return { kt, dirDeg: fromDeg };
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

export interface DriveControllerHandle {
  setActive(active: boolean): void;
  destroy(): void;
}

export function mountDriveController(
  viewer: Cesium.Viewer,
  getAisShips: () => readonly AisShip[],
): DriveControllerHandle {
  let driveActive = true;
  let activeVessel: VesselSpec = getVessel('hmcs-halifax');
  let activeHarbourId = 'halifax';
  let activeScenarioId = 'live';
  let scenarioTimeS = 0;

  const initialHarbour = WORLD_HARBOURS.find((h) => h.id === activeHarbourId) ?? WORLD_HARBOURS[0];
  let vesselState: VesselState = createVesselState(
    activeVessel,
    initialHarbour.lat,
    initialHarbour.lon,
    initialHarbour.headingDeg,
  );
  let autopilot: AutopilotState = createAutopilotState({
    targetHeadingDeg: initialHarbour.headingDeg,
    targetSpeedKt: 12,
    targetDepthM: 0,
  });

  let manualTelegraph: EOT = 'STOP';
  let manualRudderDeg = 0;
  let manualThruster = 0;
  let manualTargetDepthM = 0;
  let reactorScram = false;
  let clickToSetWaypoint = false;
  let radarRangeNm: RadarRangeNm = 6;
  let cameraMode: CameraMode = 'follow';

  const keysDown = new Set<string>();

  const fallbackCalm = getScenarioById('calm-trials') ?? HISTORIC_SCENARIOS[0];
  let currentWeather: MarineWeather = { ...fallbackCalm.weather, source: 'climatology-fallback' };
  let lastLiveWeatherFetchS = -999;
  let lastLiveWeatherLat = vesselState.lat;
  let lastLiveWeatherLon = vesselState.lon;
  let liveWeatherInFlight = false;

  const waterVisuals = createWaterVisuals(viewer);
  const harbourVisuals = createHarbourVisuals(viewer);
  const shipRenderer = createShipRenderer(viewer);

  const MAX_BREADCRUMBS = 250;
  let elapsedSimS = 0;
  let breadcrumbs: NavPlotterBreadcrumb[] = [{ lat: vesselState.lat, lon: vesselState.lon }];
  let lastBreadcrumbS = 0;
  let lastBreadcrumbLat = vesselState.lat;
  let lastBreadcrumbLon = vesselState.lon;
  shipRenderer.setCameraMode(cameraMode);
  const gamepad = createGamepadHelm();

  const routeDs = new Cesium.CustomDataSource('helm-route');
  void viewer.dataSources.add(routeDs);

  function syncRouteEntities(): void {
    routeDs.entities.removeAll();
    if (autopilot.route.length === 0) return;

    const coords: number[] = [vesselState.lon, vesselState.lat];
    autopilot.route.forEach((wp, i) => {
      coords.push(wp.lon, wp.lat);
      const isActive = i === autopilot.activeWaypointIndex;
      const wpLabel = wp.name || ('WP ' + (i + 1));
      routeDs.entities.add({
        name: wpLabel,
        position: Cesium.Cartesian3.fromDegrees(wp.lon, wp.lat, 12),
        point: {
          pixelSize: isActive ? 11 : 8,
          color: isActive ? Cesium.Color.fromCssColorString('#38d9a9') : Cesium.Color.fromCssColorString('#ffd166'),
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
        },
        label: {
          text: wp.name || ('WP' + (i + 1)),
          font: '11px monospace',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cesium.Cartesian2(0, -16),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 500_000),
        },
      });
    });

    if (coords.length >= 4) {
      routeDs.entities.add({
        name: 'Autopilot Route',
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArray(coords),
          width: 2.5,
          material: new Cesium.PolylineDashMaterialProperty({
            color: Cesium.Color.fromCssColorString('#38d9a9').withAlpha(0.85),
            dashLength: 14,
          }),
          clampToGround: true,
        },
      });
    }
  }

  function refreshLiveWeatherIfNeeded(nowS: number, force = false): void {
    if (activeScenarioId !== 'live' || liveWeatherInFlight) return;
    const movedDeg = Math.hypot(vesselState.lat - lastLiveWeatherLat, vesselState.lon - lastLiveWeatherLon);
    if (!force && nowS - lastLiveWeatherFetchS < LIVE_WEATHER_REFRESH_S && movedDeg < 0.5) return;
    liveWeatherInFlight = true;
    lastLiveWeatherFetchS = nowS;
    lastLiveWeatherLat = vesselState.lat;
    lastLiveWeatherLon = vesselState.lon;
    void fetchLiveMarineWeather(vesselState.lat, vesselState.lon)
      .then((w) => {
        if (activeScenarioId === 'live') currentWeather = w;
      })
      .catch(() => { /* keep previous weather */ })
      .finally(() => {
        liveWeatherInFlight = false;
      });
  }

  function spawnAt(lat: number, lon: number, headingDeg: number): void {
    vesselState = createVesselState(activeVessel, lat, lon, headingDeg);
    manualTelegraph = 'STOP';
    manualRudderDeg = 0;
    manualThruster = 0;
    manualTargetDepthM = 0;
    reactorScram = false;
    autopilot = createAutopilotState({
      targetHeadingDeg: wrap360(headingDeg),
      targetSpeedKt: Math.min(12, Math.round(activeVessel.maxSpeedKt * 0.6)),
      targetDepthM: 0,
    });
    breadcrumbs = [{ lat, lon }];
    lastBreadcrumbS = elapsedSimS;
    lastBreadcrumbLat = lat;
    lastBreadcrumbLon = lon;
    syncRouteEntities();
    if (navPlotter.isOpen()) pushNavPlotterSnapshot();
    if (activeScenarioId === 'live') {
      refreshLiveWeatherIfNeeded(performance.now() / 1000, true);
    }
    if (cameraMode === 'free') {
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(lon, lat, Math.max(800, activeVessel.lengthM * 8)),
        duration: 1.2,
      });
    }
  }

  function selectVessel(vesselId: string): void {
    const next = getVessel(vesselId);
    activeVessel = next;
    vesselState = createVesselState(next, vesselState.lat, vesselState.lon, vesselState.headingDeg);
    manualTelegraph = 'STOP';
    manualRudderDeg = 0;
    manualThruster = 0;
    manualTargetDepthM = 0;
    reactorScram = false;
    autopilot = {
      ...autopilot,
      depthHold: false,
      targetDepthM: 0,
      targetSpeedKt: Math.min(autopilot.targetSpeedKt || 12, next.maxSpeedKt),
    };
  }

  function selectHarbour(harbourId: string): void {
    const h = WORLD_HARBOURS.find((x) => x.id === harbourId);
    if (!h) return;
    activeHarbourId = h.id;
    spawnAt(h.lat, h.lon, h.headingDeg);
  }

  function selectScenario(scenarioId: string): void {
    activeScenarioId = scenarioId;
    scenarioTimeS = 0;
    if (scenarioId === 'live') {
      waterVisuals.setIcebergs([]);
      refreshLiveWeatherIfNeeded(performance.now() / 1000, true);
      return;
    }
    const sc = getScenarioById(scenarioId);
    if (!sc) return;
    if (sc.recommendedVesselId) {
      activeVessel = getVessel(sc.recommendedVesselId);
    }
    activeHarbourId = '';
    currentWeather = sampleScenarioWeather(sc, sc.spawnLat, sc.spawnLon, 0);
    waterVisuals.setIcebergs(sc.icebergs ?? []);
    spawnAt(sc.spawnLat, sc.spawnLon, sc.spawnHeadingDeg);
  }

  function setCameraMode(mode: CameraModeId): void {
    cameraMode = mode;
    shipRenderer.setCameraMode(mode);
  }

  function cycleCameraMode(): void {
    const idx = CAMERA_MODES.indexOf(cameraMode);
    setCameraMode(CAMERA_MODES[(idx + 1) % CAMERA_MODES.length]);
  }

  function cycleRadarRange(next?: RadarRangeNm): void {
    if (next) {
      radarRangeNm = next;
      return;
    }
    const idx = RADAR_RANGES.indexOf(radarRangeNm);
    radarRangeNm = RADAR_RANGES[(idx + 1) % RADAR_RANGES.length];
  }

  function allStop(): void {
    manualTelegraph = 'STOP';
    manualRudderDeg = 0;
    manualThruster = 0;
    autopilot = {
      ...autopilot,
      hdgHold: false,
      spdHold: false,
      routeActive: false,
    };
  }

  const scenarioOptions: ScenarioMenuOption[] = [
    {
      id: 'live',
      name: 'Live Marine Weather (Open-Meteo)',
      subtitle: 'Real-time wind, waves, swell & pressure at vessel position',
      isLive: true,
    },
    ...HISTORIC_SCENARIOS.map((sc) => ({
      id: sc.id,
      name: sc.name,
      subtitle: sc.date + ' — ' + sc.region,
      isLive: false,
    })),
  ];

  function pushNavPlotterSnapshot(): void {
    const sc = activeScenarioId !== 'live' ? getScenarioById(activeScenarioId) : undefined;
    const snap: NavPlotterSnapshot = {
      shipLat: vesselState.lat,
      shipLon: vesselState.lon,
      headingDeg: vesselState.headingDeg,
      sogKt: vesselState.sogKt,
      maxSpeedKt: activeVessel.maxSpeedKt,
      vesselName: activeVessel.name,
      vesselDraftM: activeVessel.draftM,
      route: autopilot.route,
      activeWaypointIndex: autopilot.activeWaypointIndex,
      routeActive: autopilot.routeActive,
      spdHold: autopilot.spdHold,
      targetSpeedKt: autopilot.targetSpeedKt,
      harbours: WORLD_HARBOURS,
      aisTargets: getAisShips().map((s) => ({
        id: s.id,
        name: s.name,
        lat: s.lat,
        lon: s.lon,
        cogDeg: s.cog ?? s.heading,
        sogKt: s.sog,
      })),
      icebergs: sc?.icebergs?.map((b, i) => ({
        id: 'ice-' + i,
        lat: b.lat,
        lon: b.lon,
        label: b.name,
      })),
      breadcrumbs,
    };
    navPlotter.update(snap);
  }

  const navPlotter = mountNavPlotter({
    onAddWaypoint: (wp: Waypoint) => {
      const nextRoute = [...autopilot.route, wp];
      autopilot = {
        ...autopilot,
        route: nextRoute,
        routeActive: true,
        prevWaypoint: autopilot.prevWaypoint ?? { lat: vesselState.lat, lon: vesselState.lon },
      };
      syncRouteEntities();
      if (navPlotter.isOpen()) pushNavPlotterSnapshot();
    },
    onSetRoute: (route: Waypoint[]) => {
      const nextRoute = [...route];
      autopilot = {
        ...autopilot,
        route: nextRoute,
        activeWaypointIndex: 0,
        routeActive: nextRoute.length > 0,
        prevWaypoint: nextRoute.length > 0 ? { lat: vesselState.lat, lon: vesselState.lon } : undefined,
      };
      syncRouteEntities();
      if (navPlotter.isOpen()) pushNavPlotterSnapshot();
    },
    onDeleteWaypoint: (index: number) => {
      if (index < 0 || index >= autopilot.route.length) return;
      const nextRoute = autopilot.route.filter((_, i) => i !== index);
      let nextIdx = autopilot.activeWaypointIndex;
      if (nextRoute.length === 0) {
        nextIdx = 0;
      } else if (index < nextIdx) {
        nextIdx -= 1;
      } else if (nextIdx >= nextRoute.length) {
        nextIdx = nextRoute.length - 1;
      }
      autopilot = {
        ...autopilot,
        route: nextRoute,
        activeWaypointIndex: nextIdx,
        routeActive: nextRoute.length > 0 && autopilot.routeActive,
        prevWaypoint: nextRoute.length > 0 ? autopilot.prevWaypoint : undefined,
      };
      syncRouteEntities();
      if (navPlotter.isOpen()) pushNavPlotterSnapshot();
    },
    onMoveWaypoint: (fromIndex: number, toIndex: number) => {
      const len = autopilot.route.length;
      if (fromIndex < 0 || fromIndex >= len || toIndex < 0 || toIndex >= len || fromIndex === toIndex) return;
      const nextRoute = [...autopilot.route];
      const [moved] = nextRoute.splice(fromIndex, 1);
      nextRoute.splice(toIndex, 0, moved);
      let nextIdx = autopilot.activeWaypointIndex;
      if (nextIdx === fromIndex) {
        nextIdx = toIndex;
      } else if (fromIndex < nextIdx && toIndex >= nextIdx) {
        nextIdx -= 1;
      } else if (fromIndex > nextIdx && toIndex <= nextIdx) {
        nextIdx += 1;
      }
      autopilot = {
        ...autopilot,
        route: nextRoute,
        activeWaypointIndex: clamp(nextIdx, 0, nextRoute.length - 1),
      };
      syncRouteEntities();
      if (navPlotter.isOpen()) pushNavPlotterSnapshot();
    },
    onReverseRoute: () => {
      if (autopilot.route.length <= 1) return;
      autopilot = {
        ...autopilot,
        route: [...autopilot.route].reverse(),
        activeWaypointIndex: 0,
        prevWaypoint: { lat: vesselState.lat, lon: vesselState.lon },
      };
      syncRouteEntities();
      if (navPlotter.isOpen()) pushNavPlotterSnapshot();
    },
    onClearRoute: () => {
      clickToSetWaypoint = false;
      autopilot = {
        ...autopilot,
        route: [],
        activeWaypointIndex: 0,
        routeActive: false,
        prevWaypoint: undefined,
      };
      syncRouteEntities();
      if (navPlotter.isOpen()) pushNavPlotterSnapshot();
    },
    onEngageRoute: (cruiseSpeedKt: number) => {
      const clampedSpd = clamp(cruiseSpeedKt, 0, activeVessel.maxSpeedKt);
      autopilot = {
        ...autopilot,
        routeActive: autopilot.route.length > 0,
        spdHold: true,
        targetSpeedKt: clampedSpd,
        anchored: false,
        prevWaypoint: autopilot.prevWaypoint ?? { lat: vesselState.lat, lon: vesselState.lon },
      };
      if (clampedSpd > 0 && EOT_TARGET_FRAC[manualTelegraph] <= 0) {
        manualTelegraph = 'HALF_AHEAD';
      }
      syncRouteEntities();
      if (navPlotter.isOpen()) pushNavPlotterSnapshot();
    },
  });

  const hud = mountHelmHud(
    document.body,
    {
      vessels: VESSELS.map((v) => ({
        id: v.id,
        name: v.name,
        vesselClass: toHudVesselClass(v.vesselClass),
        propulsion: v.propulsionType,
        lengthM: v.lengthM,
        draftM: v.draftM,
        isSubmarine: v.isSubmarine,
      })),
      harbours: WORLD_HARBOURS.map((h) => ({
        id: h.id,
        name: h.name,
        region: h.region,
        lat: h.lat,
        lon: h.lon,
        headingDeg: h.headingDeg,
      })),
      scenarios: scenarioOptions,
      initiallyVisible: true,
    },
    {
      onToggleDriveMode: (active) => {
        setActive(active);
      },
      onSelectVessel: selectVessel,
      onSelectHarbour: selectHarbour,
      onOpenNavPlotter: () => {
        navPlotter.toggle();
        if (navPlotter.isOpen()) pushNavPlotterSnapshot();
      },
      onSelectScenario: selectScenario,
      onSelectCameraMode: setCameraMode,
      onOpenHelp: () => openNavalGuide(),
      onTelegraphOrder: (order: TelegraphOrder) => {
        manualTelegraph = order;
        if (autopilot.spdHold) autopilot = { ...autopilot, spdHold: false };
      },
      onRudderCommand: (deg) => {
        manualRudderDeg = clamp(deg, -activeVessel.rudderMaxDeg, activeVessel.rudderMaxDeg);
        if (autopilot.hdgHold) autopilot = { ...autopilot, hdgHold: false };
      },
      onThrusterCommand: (norm) => {
        manualThruster = clamp(norm, -1, 1);
      },
      onToggleHeadingHold: () => {
        const nextOn = !autopilot.hdgHold;
        autopilot = {
          ...autopilot,
          hdgHold: nextOn,
          targetHeadingDeg: nextOn ? Math.round(vesselState.headingDeg) : autopilot.targetHeadingDeg,
        };
      },
      onAdjustTargetHeading: (deltaDeg) => {
        autopilot = {
          ...autopilot,
          hdgHold: true,
          targetHeadingDeg: wrap360(autopilot.targetHeadingDeg + deltaDeg),
        };
      },
      onSetTargetHeading: (deg) => {
        autopilot = {
          ...autopilot,
          hdgHold: true,
          targetHeadingDeg: wrap360(deg),
        };
      },
      onToggleSpeedHold: () => {
        const nextOn = !autopilot.spdHold;
        autopilot = {
          ...autopilot,
          spdHold: nextOn,
          targetSpeedKt: nextOn
            ? Math.max(2, Math.round(Math.abs(vesselState.stwKt) || activeVessel.maxSpeedKt * 0.5))
            : autopilot.targetSpeedKt,
        };
      },
      onSetTargetSpeed: (kt) => {
        autopilot = {
          ...autopilot,
          spdHold: true,
          targetSpeedKt: clamp(kt, 0, activeVessel.maxSpeedKt),
        };
      },
      onToggleClickWaypoint: () => {
        clickToSetWaypoint = !clickToSetWaypoint;
      },
      onClearRoute: () => {
        clickToSetWaypoint = false;
        autopilot = {
          ...autopilot,
          routeActive: false,
          route: [],
          activeWaypointIndex: 0,
          prevWaypoint: undefined,
        };
        syncRouteEntities();
      },
      onToggleAnchor: () => {
        const nextAnchored = !autopilot.anchored;
        autopilot = { ...autopilot, anchored: nextAnchored };
        if (nextAnchored) manualTelegraph = 'STOP';
      },
      onToggleDepthHold: () => {
        if (!activeVessel.isSubmarine) return;
        const nextOn = !autopilot.depthHold;
        autopilot = {
          ...autopilot,
          depthHold: nextOn,
          targetDepthM: nextOn ? Math.round(vesselState.depthM) : autopilot.targetDepthM,
        };
      },
      onSetTargetDepth: (depthM) => {
        if (!activeVessel.isSubmarine) return;
        const maxD = activeVessel.crushDepthM ?? 450;
        const clamped = clamp(depthM, 0, maxD);
        manualTargetDepthM = clamped;
        autopilot = { ...autopilot, depthHold: true, targetDepthM: clamped };
      },
      onCycleRadarRange: cycleRadarRange,
      onReactorScramToggle: () => {
        if (activeVessel.propulsionType !== 'nuclear-pwr') return;
        reactorScram = !reactorScram;
      },
      onAllStop: allStop,
    },
  );

  const clickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
  clickHandler.setInputAction((movement: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
    if (!driveActive || !clickToSetWaypoint) return;
    const cartesian = viewer.camera.pickEllipsoid(movement.position, viewer.scene.globe.ellipsoid);
    if (!cartesian) return;
    const carto = Cesium.Cartographic.fromCartesian(cartesian);
    const lat = Cesium.Math.toDegrees(carto.latitude);
    const lon = Cesium.Math.toDegrees(carto.longitude);
    const wpNum = autopilot.route.length + 1;
    const nextRoute = [...autopilot.route, { lat, lon, name: 'WP ' + wpNum }];
    autopilot = {
      ...autopilot,
      route: nextRoute,
      routeActive: true,
      prevWaypoint: autopilot.prevWaypoint ?? { lat: vesselState.lat, lon: vesselState.lon },
    };
    syncRouteEntities();
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

  function onKeyDown(ev: KeyboardEvent): void {
    if (!driveActive || isEditableTarget(ev.target)) return;
    const key = ev.key;
    const lower = key.toLowerCase();

    if (lower === 'w' || key === 'ArrowUp') {
      ev.preventDefault();
      manualTelegraph = stepTelegraphOrder(manualTelegraph, 1);
      if (autopilot.spdHold) autopilot = { ...autopilot, spdHold: false };
      return;
    }
    if (lower === 's' || key === 'ArrowDown') {
      ev.preventDefault();
      manualTelegraph = stepTelegraphOrder(manualTelegraph, -1);
      if (autopilot.spdHold) autopilot = { ...autopilot, spdHold: false };
      return;
    }
    if (lower === 'x') {
      allStop();
      return;
    }
    if (lower === 'p' && activeVessel.isSubmarine) {
      const peri = activeVessel.periscopeDepthM ?? 18;
      manualTargetDepthM = peri;
      autopilot = { ...autopilot, depthHold: true, targetDepthM: peri };
      return;
    }
    if (lower === 'c') {
      cycleCameraMode();
      return;
    }
    if (lower === 'n' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      navPlotter.toggle();
      if (navPlotter.isOpen()) pushNavPlotterSnapshot();
      return;
    }

    if (
      lower === 'a' ||
      lower === 'd' ||
      key === 'ArrowLeft' ||
      key === 'ArrowRight' ||
      lower === 'q' ||
      lower === 'e' ||
      lower === 'r' ||
      lower === 'f'
    ) {
      keysDown.add(lower);
      keysDown.add(key);
    }
  }

  function onKeyUp(ev: KeyboardEvent): void {
    keysDown.delete(ev.key.toLowerCase());
    keysDown.delete(ev.key);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function buildRadarContacts(): RadarContact[] {
    const contacts: RadarContact[] = [];
    const maxRange = radarRangeNm;

    for (const s of getAisShips()) {
      const dist = haversineNm(vesselState.lat, vesselState.lon, s.lat, s.lon);
      if (dist <= maxRange && dist > 0.005) {
        contacts.push({
          id: 'ais-' + s.id,
          label: s.name,
          kind: 'ship',
          bearingDeg: initialBearingDeg(vesselState.lat, vesselState.lon, s.lat, s.lon),
          rangeNm: dist,
          cogDeg: s.cog ?? s.heading,
          sogKt: s.sog,
        });
      }
    }

    for (const h of WORLD_HARBOURS) {
      const dist = haversineNm(vesselState.lat, vesselState.lon, h.lat, h.lon);
      if (dist <= maxRange) {
        contacts.push({
          id: 'port-' + h.id,
          label: h.name,
          kind: 'port',
          bearingDeg: initialBearingDeg(vesselState.lat, vesselState.lon, h.lat, h.lon),
          rangeNm: dist,
        });
      }
    }

    const sc = activeScenarioId !== 'live' ? getScenarioById(activeScenarioId) : undefined;
    if (sc?.icebergs) {
      for (let i = 0; i < sc.icebergs.length; i++) {
        const b = sc.icebergs[i];
        const dist = haversineNm(vesselState.lat, vesselState.lon, b.lat, b.lon);
        if (dist <= maxRange) {
          contacts.push({
            id: 'ice-' + i,
            label: b.name,
            kind: 'iceberg',
            bearingDeg: initialBearingDeg(vesselState.lat, vesselState.lon, b.lat, b.lon),
            rangeNm: dist,
          });
        }
      }
    }

    autopilot.route.forEach((wp, i) => {
      const dist = haversineNm(vesselState.lat, vesselState.lon, wp.lat, wp.lon);
      if (dist <= maxRange) {
        contacts.push({
          id: 'wp-' + i,
          label: wp.name || ('WP' + (i + 1)),
          kind: 'waypoint',
          bearingDeg: initialBearingDeg(vesselState.lat, vesselState.lon, wp.lat, wp.lon),
          rangeNm: dist,
        });
      }
    });

    return contacts.slice(0, 60);
  }

  let rafId = 0;
  let lastFrameMs = performance.now();
  let hudAccumS = 0;
  let triggerThrottleAccum = 0;

  function setActive(active: boolean): void {
    driveActive = active;
    hud.setVisible(active);
    viewer.scene.requestRenderMode = !active;
    if (active) {
      lastFrameMs = performance.now();
      viewer.scene.requestRender();
    }
  }

  function frame(nowMs: number): void {
    rafId = window.requestAnimationFrame(frame);
    const dt = clamp((nowMs - lastFrameMs) / 1000, 0.001, 0.1);
    lastFrameMs = nowMs;

    if (!driveActive) return;

    const nowS = nowMs / 1000;

    if (activeScenarioId === 'live') {
      refreshLiveWeatherIfNeeded(nowS, false);
    } else {
      const sc = getScenarioById(activeScenarioId);
      if (sc) {
        scenarioTimeS += dt;
        currentWeather = sampleScenarioWeather(sc, vesselState.lat, vesselState.lon, scenarioTimeS);
      }
    }

    const pad = pollGamepad(gamepad, dt, {
      isSubmarine: activeVessel.isSubmarine,
      autopilotHeadingHold: autopilot.hdgHold,
      maxRudderDeg: activeVessel.rudderMaxDeg,
    });

    for (const act of pad.actions) {
      switch (act.type) {
        case 'telegraph-step':
          manualTelegraph = stepTelegraphOrder(manualTelegraph, act.delta);
          if (autopilot.spdHold) autopilot = { ...autopilot, spdHold: false };
          break;
        case 'heading-trim':
          autopilot = {
            ...autopilot,
            hdgHold: true,
            targetHeadingDeg: wrap360(autopilot.targetHeadingDeg + act.deltaDeg),
          };
          break;
        case 'toggle-heading-hold': {
          const nextOn = !autopilot.hdgHold;
          autopilot = {
            ...autopilot,
            hdgHold: nextOn,
            targetHeadingDeg: nextOn ? Math.round(vesselState.headingDeg) : autopilot.targetHeadingDeg,
          };
          break;
        }
        case 'all-stop':
          allStop();
          break;
        case 'cycle-camera':
          cycleCameraMode();
          break;
        case 'toggle-periscope':
          if (activeVessel.isSubmarine) {
            const peri = activeVessel.periscopeDepthM ?? 18;
            const target = Math.abs(vesselState.depthM - peri) < 4 ? 0 : peri;
            manualTargetDepthM = target;
            autopilot = { ...autopilot, depthHold: true, targetDepthM: target };
          }
          break;
        case 'toggle-anchor': {
          const nextAnchored = !autopilot.anchored;
          autopilot = { ...autopilot, anchored: nextAnchored };
          if (nextAnchored) manualTelegraph = 'STOP';
          break;
        }
        case 'toggle-help':
          if (isNavalGuideOpen()) closeNavalGuide();
          else openNavalGuide('controls');
          break;
        case 'cycle-radar-range':
          cycleRadarRange();
          break;
      }
    }

    if (pad.connected) {
      if (Math.abs(pad.cameraYawDegPerSec) > 0.1 || Math.abs(pad.cameraPitchDegPerSec) > 0.1) {
        shipRenderer.adjustOrbitOffset(pad.cameraYawDegPerSec * dt, pad.cameraPitchDegPerSec * dt, 0);
      }
      if (Math.abs(pad.headingNudgeDegPerSec) > 0.1 && autopilot.hdgHold) {
        autopilot = {
          ...autopilot,
          targetHeadingDeg: wrap360(autopilot.targetHeadingDeg + pad.headingNudgeDegPerSec * dt),
        };
      }
      if (Math.abs(pad.rudderNorm) > 0.01 && !autopilot.hdgHold) {
        manualRudderDeg = pad.rudderDeg;
      }
      if (Math.abs(pad.thrusterNorm) > 0.01) {
        manualThruster = pad.thrusterNorm;
      }
      if (activeVessel.isSubmarine && Math.abs(pad.diveRateNorm) > 0.01) {
        const maxD = activeVessel.crushDepthM ?? 450;
        manualTargetDepthM = clamp(manualTargetDepthM + pad.diveRateNorm * 14 * dt, 0, maxD);
        autopilot = { ...autopilot, depthHold: true, targetDepthM: manualTargetDepthM };
      } else if (!activeVessel.isSubmarine && Math.abs(pad.throttleDelta) > 0.25) {
        triggerThrottleAccum += pad.throttleDelta * dt;
        if (triggerThrottleAccum >= 0.45) {
          manualTelegraph = stepTelegraphOrder(manualTelegraph, 1);
          triggerThrottleAccum = 0;
        } else if (triggerThrottleAccum <= -0.45) {
          manualTelegraph = stepTelegraphOrder(manualTelegraph, -1);
          triggerThrottleAccum = 0;
        }
      } else {
        triggerThrottleAccum = 0;
      }
    }

    const steerLeft = keysDown.has('a') || keysDown.has('ArrowLeft');
    const steerRight = keysDown.has('d') || keysDown.has('ArrowRight');
    if (steerLeft || steerRight) {
      const dir = (steerRight ? 1 : 0) - (steerLeft ? 1 : 0);
      if (autopilot.hdgHold) {
        autopilot = { ...autopilot, targetHeadingDeg: wrap360(autopilot.targetHeadingDeg + dir * 24 * dt) };
      } else {
        manualRudderDeg = clamp(manualRudderDeg + dir * 32 * dt, -activeVessel.rudderMaxDeg, activeVessel.rudderMaxDeg);
      }
    }

    const thrustPort = keysDown.has('q');
    const thrustStbd = keysDown.has('e');
    if (thrustPort || thrustStbd) {
      manualThruster = (thrustStbd ? 1 : 0) - (thrustPort ? 1 : 0);
    } else if (!pad.connected || Math.abs(pad.thrusterNorm) < 0.01) {
      manualThruster *= Math.max(0, 1 - 6 * dt);
    }

    if (activeVessel.isSubmarine) {
      const diveKey = keysDown.has('r');
      const riseKey = keysDown.has('f');
      if (diveKey || riseKey) {
        const dir = (diveKey ? 1 : 0) - (riseKey ? 1 : 0);
        const maxD = activeVessel.crushDepthM ?? 450;
        manualTargetDepthM = clamp(manualTargetDepthM + dir * 16 * dt, 0, maxD);
        autopilot = { ...autopilot, depthHold: true, targetDepthM: manualTargetDepthM };
      }
    }

    const apCmd = stepAutopilot(autopilot, vesselState, activeVessel, dt);
    const prevWpIdx = autopilot.activeWaypointIndex;
    autopilot = apCmd.nextState;
    if (autopilot.activeWaypointIndex !== prevWpIdx) {
      syncRouteEntities();
    }

    const depthSample = sampleDepthM(vesselState.lat, vesselState.lon);
    const sc = activeScenarioId !== 'live' ? getScenarioById(activeScenarioId) : undefined;
    const hazards: Hazard[] | undefined = sc?.icebergs?.map((b) => ({
      lat: b.lat,
      lon: b.lon,
      radiusM: b.radiusM,
      name: b.name,
    }));

    const env: EnvironmentSample = {
      waterDepthM: Math.max(0, depthSample.depthM),
      windSpeedKt: currentWeather.windSpeedKt,
      windFromDeg: currentWeather.windFromDeg,
      currentSpeedKt: 0.4,
      currentToDeg: wrap360(currentWeather.windFromDeg + 180),
      waveHeightM: currentWeather.waveHeightM,
      wavePeriodS: currentWeather.wavePeriodS,
      waveFromDeg: currentWeather.waveFromDeg,
      hazards,
    };

    const helmInput: HelmInput = {
      telegraph: apCmd.telegraphCmd ?? manualTelegraph,
      rudderDeg: apCmd.rudderCmd ?? manualRudderDeg,
      bowThruster: manualThruster,
      sternThruster: manualThruster * 0.6,
      targetDepthM: activeVessel.isSubmarine ? (apCmd.targetDepthCmd ?? manualTargetDepthM) : 0,
      scram: reactorScram,
      anchored: autopilot.anchored,
    };

    vesselState = stepVessel(vesselState, activeVessel, helmInput, env, dt);
    elapsedSimS += dt;

    const movedSinceCrumbM = haversineNm(lastBreadcrumbLat, lastBreadcrumbLon, vesselState.lat, vesselState.lon) * 1852;
    if (elapsedSimS - lastBreadcrumbS >= 3 || movedSinceCrumbM >= 40) {
      breadcrumbs.push({ lat: vesselState.lat, lon: vesselState.lon });
      if (breadcrumbs.length > MAX_BREADCRUMBS) breadcrumbs.shift();
      lastBreadcrumbS = elapsedSimS;
      lastBreadcrumbLat = vesselState.lat;
      lastBreadcrumbLon = vesselState.lon;
    }

    const isSubmerged = activeVessel.isSubmarine && vesselState.depthM > 4;
    waterVisuals.update(
      { lat: vesselState.lat, lon: vesselState.lon },
      vesselState.headingDeg,
      vesselState.stwKt,
      activeVessel.beamM,
      activeVessel.lengthM,
      isSubmerged,
      currentWeather,
      depthSample.depthM,
      dt,
    );

    harbourVisuals.update(vesselState.lat, vesselState.lon, elapsedSimS);

    shipRenderer.update(
      {
        vesselId: activeVessel.id,
        vesselName: activeVessel.name,
        lat: vesselState.lat,
        lon: vesselState.lon,
        headingDeg: vesselState.headingDeg,
        pitchDeg: vesselState.pitchDeg,
        rollDeg: vesselState.rollDeg,
        heaveM: vesselState.heaveM,
        subDepthM: vesselState.depthM,
        lengthM: activeVessel.lengthM,
        beamM: activeVessel.beamM,
        draftM: activeVessel.draftM,
        isNightOrStorm: currentWeather.isNight || currentWeather.beaufort >= 7,
      },
      dt,
    );

    hudAccumS += dt;
    if (hudAccumS >= 0.066) {
      hudAccumS = 0;
      const ukcM = underKeelClearance(depthSample.depthM, activeVessel.draftM, vesselState.depthM);
      const alarm = depthAlarmState(ukcM, depthSample.depthM);
      const appWind = computeApparentWind(
        currentWeather.windSpeedKt,
        currentWeather.windFromDeg,
        vesselState.headingDeg,
        vesselState.sogKt,
      );
      const activeWp = autopilot.route[autopilot.activeWaypointIndex];
      const prop = vesselState.propulsion;
      const orderedFrac = EOT_TARGET_FRAC[helmInput.telegraph];
      const reactorPct = activeVessel.reactorMaxMwt
        ? Math.round((prop.reactorMwt / activeVessel.reactorMaxMwt) * 100)
        : undefined;

      const snapshot: HelmHudSnapshot = {
        vesselId: activeVessel.id,
        vesselName: activeVessel.name,
        vesselClass: toHudVesselClass(activeVessel.vesselClass),
        propulsion: activeVessel.propulsionType,
        isSubmarine: activeVessel.isSubmarine,
        hasThrusters: activeVessel.bowThrusterKn > 0 || activeVessel.sternThrusterKn > 0,
        headingDeg: vesselState.headingDeg,
        cogDeg: vesselState.cogDeg,
        rotDegPerMin: vesselState.rotDegPerMin,
        stwKt: vesselState.stwKt,
        sogKt: vesselState.sogKt,
        rudderDeg: vesselState.actualRudderDeg,
        maxRudderDeg: activeVessel.rudderMaxDeg,
        thrusterPortStbd: manualThruster,
        telegraphOrder: helmInput.telegraph,
        orderedRpmPct: Math.round(orderedFrac * 100),
        actualRpm: Math.round(prop.shaftRpm),
        maxRpm: activeVessel.maxRpm,
        thrustPct: Math.round(prop.deliveredThrustFrac * 100),
        propulsionState: {
          boilerPressureBar: prop.boilerBar > 0 ? prop.boilerBar : undefined,
          boilerPressurePsi: prop.boilerBar > 0 ? prop.boilerBar * 14.5038 : undefined,
          steamDemandPct: Math.round(Math.abs(orderedFrac) * 100),
          fuelRemainingTonnes: Number.isFinite(prop.fuelRemainingT) ? prop.fuelRemainingT : undefined,
          fuelBurnTonnesPerHr: prop.fuelBurnTPerHr,
          rangeNm: Number.isFinite(prop.rangeNm) ? prop.rangeNm : undefined,
          powerPct: Math.round(Math.abs(prop.deliveredThrustFrac) * 100),
          reactorThermalMw: prop.reactorMwt > 0 ? prop.reactorMwt : undefined,
          reactorPowerPct: reactorPct,
          coolantTempC: prop.coolantTempC,
          steamGenPressureBar: activeVessel.propulsionType === 'nuclear-pwr' ? 68 : undefined,
          scrammed: prop.scram,
          note: vesselState.collision || vesselState.hazardWarning || prop.statusLine,
        },
        bathymetry: {
          waterDepthM: depthSample.depthM,
          ukcM,
          seabedType: depthSample.seabedType,
          regionName: depthSample.region,
          shoalingAlarm: alarm.level === 'shallow' || alarm.level === 'caution',
          groundingAlarm: alarm.level === 'grounding' || vesselState.grounded,
          crushDepthAlarm:
            vesselState.subState === 'CRUSH_ALARM' || vesselState.subState === 'TEST_DEPTH_WARN',
        },
        submarine: activeVessel.isSubmarine
          ? {
              depthM: vesselState.depthM,
              targetDepthM: autopilot.depthHold ? autopilot.targetDepthM : manualTargetDepthM,
              testDepthM: activeVessel.testDepthM ?? 300,
              crushDepthM: activeVessel.crushDepthM ?? 450,
              ballastPct: vesselState.ballastPct,
              divePlanesDeg: vesselState.divePlaneDeg,
              periscopeDepthM: activeVessel.periscopeDepthM ?? 18,
            }
          : undefined,
        weather: {
          trueWindKt: currentWeather.windSpeedKt,
          trueWindDirDeg: currentWeather.windFromDeg,
          apparentWindKt: appWind.kt,
          apparentWindDirDeg: appWind.dirDeg,
          beaufort: currentWeather.beaufort,
          waveHeightM: currentWeather.waveHeightM,
          wavePeriodS: currentWeather.wavePeriodS,
          pressureHpa: currentWeather.pressureHpa,
          visibilityNm: currentWeather.visibilityNm,
          rollDeg: vesselState.rollDeg,
          pitchDeg: vesselState.pitchDeg,
          scenarioId: activeScenarioId,
          scenarioName: sc ? sc.name : 'Live Marine Weather',
        },
        autopilot: {
          headingHold: autopilot.hdgHold,
          targetHeadingDeg: autopilot.targetHeadingDeg,
          speedHold: autopilot.spdHold,
          targetSpeedKt: autopilot.targetSpeedKt,
          routeActive: autopilot.routeActive,
          waypointName: activeWp?.name,
          waypointDistNm: apCmd.activeWaypointDistNm,
          xteNm: apCmd.xteNm,
          etaHours: apCmd.etaHours,
          clickToSetWaypoint,
          anchored: autopilot.anchored,
          depthHold: autopilot.depthHold,
          targetDepthM: autopilot.targetDepthM,
        },
        radar: {
          rangeNm: radarRangeNm,
          contacts: buildRadarContacts(),
        },
        cameraMode,
        harbourId: activeHarbourId || undefined,
        controller: {
          connected: pad.connected,
          name: pad.controllerName || undefined,
        },
      };

      hud.update(snapshot);
      if (navPlotter.isOpen()) {
        pushNavPlotterSnapshot();
      }
    }
  }

  viewer.scene.requestRenderMode = false;
  refreshLiveWeatherIfNeeded(performance.now() / 1000, true);
  rafId = window.requestAnimationFrame(frame);

  return {
    setActive,
    destroy(): void {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      clickHandler.destroy();
      gamepad.destroy();
      navPlotter.destroy();
      hud.destroy();
      shipRenderer.destroy();
      harbourVisuals.destroy();
      waterVisuals.destroy();
      viewer.dataSources.remove(routeDs, true);
      viewer.scene.requestRenderMode = true;
    },
  };
}
