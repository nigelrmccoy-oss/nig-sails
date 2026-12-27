/**
 * Pop-up ECDIS / 2D Nautical Chart Plotter for nig-sails.
 * Renders OpenStreetMap + OpenSeaMap Seamark tiles with Day/Night ECDIS filter,
 * lat/lon graticule, NM scale bar, player vessel + breadcrumb trail, world harbours,
 * live AIS contacts, icebergs, and interactive multi-leg route planning with
 * bathymetry shoal/land warnings and autopilot engagement.
 */

import type { HarbourPreset, Waypoint } from '../sim/autopilot.ts';
import { WORLD_HARBOURS, haversineNm, initialBearingDeg } from '../sim/autopilot.ts';
import { sampleDepthM } from '../sim/bathymetryDepth.ts';

const TILE_SIZE = 256;
const MIN_ZOOM = 2;
const MAX_ZOOM = 15;
const MAX_LAT = 85.05112877;
const MAX_TILE_CACHE = 256;
const OSM_MAX_TILE_ZOOM = 19;
const DRAG_THRESHOLD_PX = 5;
const SHOAL_MARGIN_M = 1.5;

export interface NavPlotterAisTarget {
  readonly id: string;
  readonly name?: string;
  readonly lat: number;
  readonly lon: number;
  readonly cogDeg?: number;
  readonly sogKt?: number;
}

export interface NavPlotterIceberg {
  readonly id?: string;
  readonly lat: number;
  readonly lon: number;
  readonly label?: string;
}

export interface NavPlotterBreadcrumb {
  readonly lat: number;
  readonly lon: number;
}

export interface NavPlotterSnapshot {
  readonly shipLat: number;
  readonly shipLon: number;
  readonly headingDeg: number;
  readonly sogKt: number;
  readonly maxSpeedKt: number;
  readonly vesselName: string;
  readonly vesselDraftM: number;
  readonly route: readonly Waypoint[];
  readonly activeWaypointIndex: number;
  readonly routeActive: boolean;
  readonly spdHold: boolean;
  readonly targetSpeedKt: number;
  readonly harbours?: readonly HarbourPreset[];
  readonly aisTargets?: readonly NavPlotterAisTarget[];
  readonly icebergs?: readonly NavPlotterIceberg[];
  readonly breadcrumbs?: readonly NavPlotterBreadcrumb[];
}

export interface NavPlotterCallbacks {
  onAddWaypoint: (wp: Waypoint) => void;
  onSetRoute: (route: Waypoint[]) => void;
  onClearRoute: () => void;
  onEngageRoute: (targetSpeedKt: number) => void;
  onDeleteWaypoint?: (index: number) => void;
  onMoveWaypoint?: (fromIndex: number, toIndex: number) => void;
  onReverseRoute?: () => void;
  onClose?: () => void;
}

export interface RouteLegSummary {
  readonly index: number;
  readonly name: string;
  readonly lat: number;
  readonly lon: number;
  readonly fromLat: number;
  readonly fromLon: number;
  readonly bearingDeg: number;
  readonly distanceNm: number;
  readonly depthM: number;
  readonly isLand: boolean;
  readonly legEtaHours: number | null;
  readonly cumulativeNm: number;
  readonly cumulativeEtaHours: number | null;
}

export interface RouteSummary {
  readonly legs: RouteLegSummary[];
  readonly totalDistanceNm: number;
  readonly totalEtaHours: number | null;
}

export interface NavPlotterHandle {
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: () => boolean;
  update: (snapshot: NavPlotterSnapshot) => void;
  destroy: () => void;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function wrapLon(lon: number): number {
  let wrapped = ((lon + 180) % 360 + 360) % 360 - 180;
  if (wrapped === -180 && lon > 0) wrapped = 180;
  return wrapped;
}

/**
 * Projects geographic (lat, lon) in degrees to Web Mercator world pixel coordinates
 * at the given zoom level (256 * 2^zoom world size).
 */
export function latLonToWorldPx(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const worldSize = TILE_SIZE * Math.pow(2, zoom);
  const clampedLat = clamp(lat, -MAX_LAT, MAX_LAT);
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const x = ((lon + 180) / 360) * worldSize;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldSize;
  return { x, y };
}

/**
 * Unprojects Web Mercator world pixel coordinates (x, y) at the given zoom level
 * back to geographic (lat, lon) in degrees.
 */
export function worldPxToLatLon(x: number, y: number, zoom: number): { lat: number; lon: number } {
  const worldSize = TILE_SIZE * Math.pow(2, zoom);
  const lon = wrapLon((x / worldSize) * 360 - 180);
  const n = Math.PI - (2 * Math.PI * y) / worldSize;
  const lat = (180 / Math.PI) * Math.atan(Math.sinh(n));
  return { lat: clamp(lat, -MAX_LAT, MAX_LAT), lon };
}

/**
 * Pure route leg calculator: computes great-circle bearing, distance (NM),
 * seabed depth (m) + land flag at each waypoint, per-leg ETA, and cumulative totals.
 */
export function computeRouteLegs(
  shipLat: number,
  shipLon: number,
  route: readonly Waypoint[],
  speedKt: number,
): RouteSummary {
  const legs: RouteLegSummary[] = [];
  let prevLat = shipLat;
  let prevLon = shipLon;
  let cumulativeNm = 0;
  const validSpeed = Number.isFinite(speedKt) && speedKt > 0.05 ? speedKt : null;

  for (let i = 0; i < route.length; i++) {
    const wp = route[i];
    const distanceNm = haversineNm(prevLat, prevLon, wp.lat, wp.lon);
    const bearingDeg = initialBearingDeg(prevLat, prevLon, wp.lat, wp.lon);
    const depthSample = sampleDepthM(wp.lat, wp.lon);
    cumulativeNm += distanceNm;
    const legEtaHours = validSpeed !== null ? distanceNm / validSpeed : null;
    const cumulativeEtaHours = validSpeed !== null ? cumulativeNm / validSpeed : null;

    legs.push({
      index: i,
      name: wp.name || `WP${i + 1}`,
      lat: wp.lat,
      lon: wp.lon,
      fromLat: prevLat,
      fromLon: prevLon,
      bearingDeg,
      distanceNm,
      depthM: depthSample.depthM,
      isLand: depthSample.isLand,
      legEtaHours,
      cumulativeNm,
      cumulativeEtaHours,
    });

    prevLat = wp.lat;
    prevLon = wp.lon;
  }

  return {
    legs,
    totalDistanceNm: cumulativeNm,
    totalEtaHours: validSpeed !== null ? cumulativeNm / validSpeed : null,
  };
}

function formatBearing(deg: number): string {
  const norm = ((Math.round(deg) % 360) + 360) % 360;
  return `${String(norm).padStart(3, '0')}°`;
}

function formatEtaShort(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours) || hours < 0) return '—';
  if (hours < 1 / 60) return '<1m';
  const totalMin = Math.round(hours * 60);
  if (totalMin < 60) return `${totalMin}m`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h < 24) return m > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${h}h`;
  const d = Math.floor(h / 24);
  const remH = h % 24;
  return `${d}d ${String(remH).padStart(2, '0')}h`;
}

function formatLatLon(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(3)}°${latDir} ${Math.abs(lon).toFixed(3)}°${lonDir}`;
}

function graticuleStepDeg(zoom: number): number {
  if (zoom <= 2.5) return 30;
  if (zoom <= 3.5) return 15;
  if (zoom <= 5) return 5;
  if (zoom <= 6.5) return 2;
  if (zoom <= 8) return 1;
  if (zoom <= 9.5) return 0.5;
  if (zoom <= 11) return 0.25;
  if (zoom <= 12.5) return 0.1;
  return 0.05;
}

function niceScaleNm(rawNm: number): number {
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i] <= rawNm) return steps[i];
  }
  return 0.1;
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

type TileEntry =
  | { state: 'loading' }
  | { state: 'error' }
  | { state: 'ready'; img: HTMLImageElement };

export function mountNavPlotter(callbacks: NavPlotterCallbacks): NavPlotterHandle {
  let snapshot: NavPlotterSnapshot = {
    shipLat: 44.635,
    shipLon: -63.562,
    headingDeg: 0,
    sogKt: 0,
    maxSpeedKt: 20,
    vesselName: 'Vessel',
    vesselDraftM: 5,
    route: [],
    activeWaypointIndex: 0,
    routeActive: false,
    spdHold: false,
    targetSpeedKt: 12,
  };

  let openState = false;
  let nightMode = true;
  let centerLat = snapshot.shipLat;
  let centerLon = snapshot.shipLon;
  let zoom = 9;
  let hasCenteredOnce = false;
  let selectedSpeedKt = 12;
  let speedTouchedByUser = false;
  let hoverLatLon: { lat: number; lon: number } | null = null;
  let rafPending = false;
  let lastWarningTimer: number | null = null;
  let localTrail: NavPlotterBreadcrumb[] = [];

  const tileCache = new Map<string, TileEntry>();

  // --- DOM Construction ---
  const backdrop = document.createElement('div');
  backdrop.className = 'ns-plotter-backdrop';
  backdrop.hidden = true;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'ECDIS Navigation Chart Plotter');

  const modal = document.createElement('div');
  modal.className = 'ns-plotter-modal is-night';

  // Header
  const header = document.createElement('div');
  header.className = 'ns-plotter-header';
  header.innerHTML = `
    <div class="ns-plotter-title-wrap">
      <span class="ns-plotter-badge">ECDIS</span>
      <h2 class="ns-plotter-title">Nav Chart Plotter</h2>
      <span class="ns-plotter-vessel" data-role="vessel-label"></span>
    </div>
    <div class="ns-plotter-header-actions">
      <button type="button" class="ns-plotter-btn" data-action="toggle-theme" title="Toggle Night / Day ECDIS palette">🌙 Night ECDIS</button>
      <button type="button" class="ns-plotter-btn" data-action="center-ship" title="Center chart on your ship">◎ Center Ship</button>
      <button type="button" class="ns-plotter-btn" data-action="zoom-route" title="Fit ship and full route in view">⤢ Zoom Route</button>
      <button type="button" class="ns-plotter-btn ns-plotter-close" data-action="close" title="Close (Esc)">✕ Close</button>
    </div>
  `;

  // Warning toast bar (shoal / land alerts)
  const toastBar = document.createElement('div');
  toastBar.className = 'ns-plotter-toast';
  toastBar.hidden = true;

  // Main split body: Left = 2D chart canvas, Right = controls & leg table
  const body = document.createElement('div');
  body.className = 'ns-plotter-body';

  // Left chart container
  const chartWrap = document.createElement('div');
  chartWrap.className = 'ns-plotter-chart-wrap';

  const canvas = document.createElement('canvas');
  canvas.className = 'ns-plotter-canvas';

  const zoomControls = document.createElement('div');
  zoomControls.className = 'ns-plotter-zoom-controls';
  zoomControls.innerHTML = `
    <button type="button" class="ns-plotter-zoom-btn" data-action="zoom-in" title="Zoom in">+</button>
    <button type="button" class="ns-plotter-zoom-btn" data-action="zoom-out" title="Zoom out">−</button>
  `;

  const chartHint = document.createElement('div');
  chartHint.className = 'ns-plotter-hint';
  chartHint.textContent = 'Click water or a harbour diamond to plot waypoint · Drag to pan · Scroll to zoom';

  const cursorReadout = document.createElement('div');
  cursorReadout.className = 'ns-plotter-cursor-readout';
  cursorReadout.textContent = '—';

  chartWrap.append(canvas, zoomControls, chartHint, cursorReadout);

  // Right sidebar
  const sidebar = document.createElement('aside');
  sidebar.className = 'ns-plotter-sidebar';

  const harbourOptionsHtml = WORLD_HARBOURS.map(
    (h) => `<option value="${esc(h.id)}">${esc(h.name)} — ${esc(h.region)}</option>`,
  ).join('');

  sidebar.innerHTML = `
    <section class="ns-plotter-panel">
      <div class="ns-plotter-panel-title">Plot to Harbour</div>
      <select class="ns-plotter-select" data-role="harbour-select" aria-label="Destination harbour">
        ${harbourOptionsHtml}
      </select>
      <div class="ns-plotter-btn-row">
        <button type="button" class="ns-plotter-btn is-accent" data-action="set-dest">Set Destination</button>
        <button type="button" class="ns-plotter-btn" data-action="add-harbour-wp">+ Add Waypoint</button>
      </div>
    </section>

    <section class="ns-plotter-panel">
      <div class="ns-plotter-panel-title">
        <span>Cruise Speed &amp; Autopilot</span>
        <span class="ns-plotter-speed-val" data-role="speed-val">12.0 kt</span>
      </div>
      <input type="range" class="ns-plotter-slider" data-role="speed-slider" min="0" max="30" step="0.5" value="12" aria-label="Cruise speed in knots" />
      <div class="ns-plotter-btn-row">
        <button type="button" class="ns-plotter-btn is-primary" data-action="engage-route">▶ Engage Route &amp; Speed</button>
      </div>
      <div class="ns-plotter-btn-row">
        <button type="button" class="ns-plotter-btn" data-action="reverse-route">⇄ Reverse Route</button>
        <button type="button" class="ns-plotter-btn is-danger" data-action="clear-route">✕ Clear Route</button>
      </div>
    </section>

    <section class="ns-plotter-panel ns-plotter-legs-panel">
      <div class="ns-plotter-panel-title">
        <span>Route Legs</span>
        <span class="ns-plotter-route-badge" data-role="route-status">Idle</span>
      </div>
      <div class="ns-plotter-table-wrap">
        <table class="ns-plotter-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Waypoint</th>
              <th>Brg</th>
              <th>Dist</th>
              <th>Depth</th>
              <th>ETA</th>
              <th></th>
            </tr>
          </thead>
          <tbody data-role="legs-tbody"></tbody>
        </table>
      </div>
      <div class="ns-plotter-totals" data-role="route-totals">
        <span>Total: <strong>0.0 nm</strong></span>
        <span>ETA: <strong>—</strong></span>
      </div>
    </section>
  `;

  body.append(chartWrap, sidebar);
  modal.append(header, toastBar, body);
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  const vesselLabelEl = header.querySelector('[data-role="vessel-label"]') as HTMLElement;
  const themeBtn = header.querySelector('[data-action="toggle-theme"]') as HTMLButtonElement;
  const harbourSelect = sidebar.querySelector('[data-role="harbour-select"]') as HTMLSelectElement;
  const speedSlider = sidebar.querySelector('[data-role="speed-slider"]') as HTMLInputElement;
  const speedValEl = sidebar.querySelector('[data-role="speed-val"]') as HTMLElement;
  const routeStatusEl = sidebar.querySelector('[data-role="route-status"]') as HTMLElement;
  const legsTbody = sidebar.querySelector('[data-role="legs-tbody"]') as HTMLTableSectionElement;
  const routeTotalsEl = sidebar.querySelector('[data-role="route-totals"]') as HTMLElement;

  function getHarbours(): readonly HarbourPreset[] {
    return snapshot.harbours && snapshot.harbours.length > 0 ? snapshot.harbours : WORLD_HARBOURS;
  }

  function showToast(level: 'warn' | 'danger' | 'info', message: string, allowUndo = false): void {
    if (lastWarningTimer !== null) {
      window.clearTimeout(lastWarningTimer);
      lastWarningTimer = null;
    }
    toastBar.className = `ns-plotter-toast is-${level}`;
    toastBar.innerHTML = `
      <span class="ns-plotter-toast-msg">${esc(message)}</span>
      ${allowUndo ? '<button type="button" class="ns-plotter-btn ns-plotter-toast-undo" data-action="undo-last-wp">Undo Waypoint</button>' : ''}
      <button type="button" class="ns-plotter-toast-dismiss" data-action="dismiss-toast" aria-label="Dismiss">✕</button>
    `;
    toastBar.hidden = false;
    lastWarningTimer = window.setTimeout(() => {
      toastBar.hidden = true;
      lastWarningTimer = null;
    }, 9000);
  }

  function hideToast(): void {
    if (lastWarningTimer !== null) {
      window.clearTimeout(lastWarningTimer);
      lastWarningTimer = null;
    }
    toastBar.hidden = true;
  }

  function checkShoalAndWarn(wp: Waypoint): void {
    const sample = sampleDepthM(wp.lat, wp.lon);
    const minSafeDepth = snapshot.vesselDraftM + SHOAL_MARGIN_M;
    if (sample.isLand) {
      showToast(
        'danger',
        `⚠ Land Warning: "${wp.name}" (${formatLatLon(wp.lat, wp.lon)}) is over land (${sample.region}). Click Undo or × to remove.`,
        true,
      );
    } else if (sample.depthM < minSafeDepth) {
      showToast(
        'warn',
        `⚠ Shoal Warning: "${wp.name}" depth is ${sample.depthM.toFixed(1)} m vs ${snapshot.vesselDraftM.toFixed(1)} m draft (min safe ${minSafeDepth.toFixed(1)} m) in ${sample.region}.`,
        true,
      );
    }
  }

  function deleteWaypointAt(idx: number): void {
    if (idx < 0 || idx >= snapshot.route.length) return;
    if (callbacks.onDeleteWaypoint) {
      callbacks.onDeleteWaypoint(idx);
    } else {
      const next = snapshot.route.filter((_, i) => i !== idx);
      callbacks.onSetRoute(next);
    }
    // Optimistically reflect in snapshot until next update() tick
    snapshot = { ...snapshot, route: snapshot.route.filter((_, i) => i !== idx) };
    renderSidebar();
    scheduleDraw();
  }

  function moveWaypoint(fromIdx: number, toIdx: number): void {
    if (
      fromIdx < 0 ||
      fromIdx >= snapshot.route.length ||
      toIdx < 0 ||
      toIdx >= snapshot.route.length ||
      fromIdx === toIdx
    ) {
      return;
    }
    if (callbacks.onMoveWaypoint) {
      callbacks.onMoveWaypoint(fromIdx, toIdx);
    } else {
      const next = [...snapshot.route];
      const [item] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, item);
      callbacks.onSetRoute(next);
    }
    const next = [...snapshot.route];
    const [item] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, item);
    snapshot = { ...snapshot, route: next };
    renderSidebar();
    scheduleDraw();
  }

  function reverseRoute(): void {
    if (snapshot.route.length < 2) return;
    if (callbacks.onReverseRoute) {
      callbacks.onReverseRoute();
    } else {
      callbacks.onSetRoute([...snapshot.route].reverse());
    }
    snapshot = { ...snapshot, route: [...snapshot.route].reverse() };
    renderSidebar();
    scheduleDraw();
  }

  function zoomToFitPoints(points: readonly { lat: number; lon: number }[]): void {
    if (points.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, rect.width || 640);
    const h = Math.max(240, rect.height || 460);

    let minLat = 90;
    let maxLat = -90;
    let minLon = 180;
    let maxLon = -180;
    for (const p of points) {
      minLat = Math.min(minLat, p.lat);
      maxLat = Math.max(maxLat, p.lat);
      minLon = Math.min(minLon, p.lon);
      maxLon = Math.max(maxLon, p.lon);
    }

    centerLat = clamp((minLat + maxLat) / 2, -MAX_LAT, MAX_LAT);
    centerLon = wrapLon((minLon + maxLon) / 2);

    const spanLat = Math.max(0.02, maxLat - minLat);
    const spanLon = Math.max(0.02, maxLon - minLon);

    let bestZoom = MAX_ZOOM;
    for (let z = MAX_ZOOM; z >= MIN_ZOOM; z -= 0.25) {
      const p1 = latLonToWorldPx(maxLat, minLon, z);
      const p2 = latLonToWorldPx(minLat, maxLon, z);
      const dx = Math.abs(p2.x - p1.x);
      const dy = Math.abs(p2.y - p1.y);
      if (dx <= w * 0.72 && dy <= h * 0.72) {
        bestZoom = z;
        break;
      }
      bestZoom = z;
    }
    if (spanLat < 0.05 && spanLon < 0.05) {
      bestZoom = Math.min(bestZoom, 12);
    }
    zoom = clamp(bestZoom, MIN_ZOOM, MAX_ZOOM);
    scheduleDraw();
  }

  function zoomToRoute(): void {
    const pts: { lat: number; lon: number }[] = [{ lat: snapshot.shipLat, lon: snapshot.shipLon }];
    for (const wp of snapshot.route) pts.push({ lat: wp.lat, lon: wp.lon });
    if (pts.length === 1) {
      centerLat = snapshot.shipLat;
      centerLon = snapshot.shipLon;
      zoom = Math.max(zoom, 9);
      scheduleDraw();
      return;
    }
    zoomToFitPoints(pts);
  }

  // --- Tile Loader ---
  function getTile(layer: 'osm' | 'seamark', z: number, x: number, y: number): HTMLImageElement | null {
    // OSM raster tiles stop at zoom 19 (z20+ returns HTTP 400). The plotter
    // currently caps at MAX_ZOOM 15, but guard the request anyway.
    if (layer === 'osm' && z > OSM_MAX_TILE_ZOOM) return null;
    const n = 1 << z;
    if (y < 0 || y >= n) return null;
    const wrappedX = ((x % n) + n) % n;
    const key = `${layer}/${z}/${wrappedX}/${y}`;
    const cached = tileCache.get(key);
    if (cached) {
      if (cached.state === 'ready') return cached.img;
      return null;
    }

    if (tileCache.size >= MAX_TILE_CACHE) {
      const firstKey = tileCache.keys().next().value;
      if (firstKey !== undefined) tileCache.delete(firstKey);
    }

    tileCache.set(key, { state: 'loading' });
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      tileCache.set(key, { state: 'ready', img });
      if (openState) scheduleDraw();
    };
    img.onerror = () => {
      tileCache.set(key, { state: 'error' });
    };
    img.src =
      layer === 'osm'
        ? `https://tile.openstreetmap.org/${z}/${wrappedX}/${y}.png`
        : `https://tiles.openseamap.org/seamark/${z}/${wrappedX}/${y}.png`;
    return null;
  }

  // --- Coordinate helpers for current viewport ---
  function worldToScreen(wx: number, wy: number, w: number, h: number): { sx: number; sy: number } {
    const centerPx = latLonToWorldPx(centerLat, centerLon, zoom);
    const worldSize = TILE_SIZE * Math.pow(2, zoom);
    let dx = wx - centerPx.x;
    if (dx > worldSize / 2) dx -= worldSize;
    if (dx < -worldSize / 2) dx += worldSize;
    return {
      sx: w / 2 + dx,
      sy: h / 2 + (wy - centerPx.y),
    };
  }

  function latLonToScreen(lat: number, lon: number, w: number, h: number): { sx: number; sy: number } {
    const px = latLonToWorldPx(lat, lon, zoom);
    return worldToScreen(px.x, px.y, w, h);
  }

  function screenToLatLon(sx: number, sy: number, w: number, h: number): { lat: number; lon: number } {
    const centerPx = latLonToWorldPx(centerLat, centerLon, zoom);
    const wx = centerPx.x + (sx - w / 2);
    const wy = centerPx.y + (sy - h / 2);
    return worldPxToLatLon(wx, wy, zoom);
  }

  // --- Canvas Rendering ---
  function scheduleDraw(): void {
    if (!openState || rafPending) return;
    rafPending = true;
    window.requestAnimationFrame(() => {
      rafPending = false;
      if (openState) drawChart();
    });
  }

  function drawChart(): void {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.floor(rect.width));
    const cssH = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Background ocean fill
    ctx.fillStyle = nightMode ? '#06131f' : '#c6e2f5';
    ctx.fillRect(0, 0, cssW, cssH);

    // 2. Web Mercator OSM base + OpenSeaMap seamarks
    const tileZ = clamp(Math.round(zoom), MIN_ZOOM, MAX_ZOOM);
    const scaleFactor = Math.pow(2, zoom - tileZ);
    const drawTileSize = TILE_SIZE * scaleFactor;
    const centerPxAtTileZ = latLonToWorldPx(centerLat, centerLon, tileZ);
    const centerPx = { x: centerPxAtTileZ.x * scaleFactor, y: centerPxAtTileZ.y * scaleFactor };

    const minTileX = Math.floor((centerPx.x - cssW / 2) / drawTileSize) - 1;
    const maxTileX = Math.floor((centerPx.x + cssW / 2) / drawTileSize) + 1;
    const minTileY = Math.floor((centerPx.y - cssH / 2) / drawTileSize) - 1;
    const maxTileY = Math.floor((centerPx.y + cssH / 2) / drawTileSize) + 1;

    ctx.save();
    if (nightMode) {
      ctx.filter = 'invert(1) hue-rotate(195deg) brightness(0.72) contrast(1.16) saturate(0.85)';
    }
    for (let ty = minTileY; ty <= maxTileY; ty++) {
      for (let tx = minTileX; tx <= maxTileX; tx++) {
        const img = getTile('osm', tileZ, tx, ty);
        if (img) {
          const sx = cssW / 2 + tx * drawTileSize - centerPx.x;
          const sy = cssH / 2 + ty * drawTileSize - centerPx.y;
          ctx.drawImage(img, sx, sy, drawTileSize + 0.5, drawTileSize + 0.5);
        }
      }
    }
    ctx.restore();

    // OpenSeaMap Seamarks overlay (unfiltered so buoy/light colours stay authentic)
    for (let ty = minTileY; ty <= maxTileY; ty++) {
      for (let tx = minTileX; tx <= maxTileX; tx++) {
        const seamark = getTile('seamark', tileZ, tx, ty);
        if (seamark) {
          const sx = cssW / 2 + tx * drawTileSize - centerPx.x;
          const sy = cssH / 2 + ty * drawTileSize - centerPx.y;
          ctx.drawImage(seamark, sx, sy, drawTileSize + 0.5, drawTileSize + 0.5);
        }
      }
    }

    // 3. Lat/Lon Graticule
    drawGraticule(ctx, cssW, cssH);

    // 4. Breadcrumb trail
    const trail = snapshot.breadcrumbs && snapshot.breadcrumbs.length > 0 ? snapshot.breadcrumbs : localTrail;
    if (trail.length >= 2) {
      ctx.save();
      ctx.strokeStyle = nightMode ? 'rgba(94, 234, 212, 0.45)' : 'rgba(14, 116, 144, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (let i = 0; i < trail.length; i++) {
        const pt = latLonToScreen(trail[i].lat, trail[i].lon, cssW, cssH);
        if (i === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 5. World Harbours (clickable amber diamonds)
    const harbours = getHarbours();
    ctx.save();
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    for (const h of harbours) {
      const pt = latLonToScreen(h.lat, h.lon, cssW, cssH);
      if (pt.sx < -40 || pt.sx > cssW + 40 || pt.sy < -40 || pt.sy > cssH + 40) continue;

      ctx.fillStyle = '#f5b841';
      ctx.strokeStyle = nightMode ? '#1d1404' : '#5a3a00';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pt.sx, pt.sy - 6);
      ctx.lineTo(pt.sx + 6, pt.sy);
      ctx.lineTo(pt.sx, pt.sy + 6);
      ctx.lineTo(pt.sx - 6, pt.sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = nightMode ? '#ffe7a8' : '#3b2500';
      ctx.fillText(h.name, pt.sx + 9, pt.sy + 4);
    }
    ctx.restore();

    // 6. Scenario Icebergs (white/cyan diamonds)
    if (snapshot.icebergs && snapshot.icebergs.length > 0) {
      ctx.save();
      for (const berg of snapshot.icebergs) {
        const pt = latLonToScreen(berg.lat, berg.lon, cssW, cssH);
        if (pt.sx < -20 || pt.sx > cssW + 20 || pt.sy < -20 || pt.sy > cssH + 20) continue;
        ctx.fillStyle = '#e0f7ff';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pt.sx, pt.sy - 6);
        ctx.lineTo(pt.sx + 5, pt.sy);
        ctx.lineTo(pt.sx, pt.sy + 6);
        ctx.lineTo(pt.sx - 5, pt.sy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Live AIS traffic ships (green/cyan oriented triangles)
    if (snapshot.aisTargets && snapshot.aisTargets.length > 0) {
      ctx.save();
      ctx.font = '500 10px "Segoe UI", system-ui, sans-serif';
      for (const ais of snapshot.aisTargets) {
        const pt = latLonToScreen(ais.lat, ais.lon, cssW, cssH);
        if (pt.sx < -20 || pt.sx > cssW + 20 || pt.sy < -20 || pt.sy > cssH + 20) continue;
        const rad = (((ais.cogDeg ?? 0) - 90) * Math.PI) / 180;
        ctx.save();
        ctx.translate(pt.sx, pt.sy);
        ctx.rotate(rad);
        ctx.fillStyle = '#34d399';
        ctx.strokeStyle = '#064e3b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-5, -4);
        ctx.lineTo(-5, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        if (zoom >= 9 && ais.name) {
          ctx.fillStyle = nightMode ? '#86efac' : '#065f46';
          ctx.fillText(ais.name, pt.sx + 8, pt.sy + 3);
        }
      }
      ctx.restore();
    }

    // 8. Active multi-leg route polyline + waypoint circles + mid-leg callouts
    if (snapshot.route.length > 0) {
      const summary = computeRouteLegs(snapshot.shipLat, snapshot.shipLon, snapshot.route, selectedSpeedKt);
      const activeIdx = clamp(snapshot.activeWaypointIndex, 0, Math.max(0, snapshot.route.length - 1));

      ctx.save();
      for (let i = 0; i < summary.legs.length; i++) {
        const leg = summary.legs[i];
        const pFrom = latLonToScreen(leg.fromLat, leg.fromLon, cssW, cssH);
        const pTo = latLonToScreen(leg.lat, leg.lon, cssW, cssH);
        const isActiveLeg = snapshot.routeActive && i === activeIdx;

        ctx.strokeStyle = isActiveLeg ? '#38e8ff' : '#f472b6';
        ctx.lineWidth = isActiveLeg ? 3.2 : 2.3;
        ctx.setLineDash(isActiveLeg ? [] : [8, 5]);
        ctx.beginPath();
        ctx.moveTo(pFrom.sx, pFrom.sy);
        ctx.lineTo(pTo.sx, pTo.sy);
        ctx.stroke();

        // Mid-leg bearing & distance callout
        const segLenPx = Math.hypot(pTo.sx - pFrom.sx, pTo.sy - pFrom.sy);
        if (segLenPx >= 52) {
          const mx = (pFrom.sx + pTo.sx) / 2;
          const my = (pFrom.sy + pTo.sy) / 2;
          const label = `${formatBearing(leg.bearingDeg)} · ${leg.distanceNm.toFixed(1)} nm`;
          ctx.setLineDash([]);
          ctx.font = '600 10.5px ui-monospace, "Cascadia Mono", Consolas, monospace';
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = nightMode ? 'rgba(6, 17, 29, 0.88)' : 'rgba(255, 255, 255, 0.9)';
          ctx.strokeStyle = isActiveLeg ? '#38e8ff' : '#f472b6';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(mx - tw / 2 - 5, my - 9, tw + 10, 18, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = nightMode ? '#ecfeff' : '#111827';
          ctx.fillText(label, mx - tw / 2, my + 3.5);
        }
      }

      // Waypoint circles
      ctx.setLineDash([]);
      for (let i = 0; i < summary.legs.length; i++) {
        const leg = summary.legs[i];
        const pt = latLonToScreen(leg.lat, leg.lon, cssW, cssH);
        const isUnsafe = leg.isLand || leg.depthM < snapshot.vesselDraftM + SHOAL_MARGIN_M;
        const isActive = snapshot.routeActive && i === activeIdx;

        ctx.fillStyle = isUnsafe ? '#ef4444' : isActive ? '#38e8ff' : '#f472b6';
        ctx.strokeStyle = '#04101a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = nightMode ? '#fdf2f8' : '#111827';
        ctx.fillText(`WP${i + 1}${leg.name && leg.name !== `WP${i + 1}` ? ` · ${leg.name}` : ''}`, pt.sx + 10, pt.sy - 6);
      }
      ctx.restore();
    }

    // 9. Player Vessel Icon + Dashed Heading Vector
    const shipPt = latLonToScreen(snapshot.shipLat, snapshot.shipLon, cssW, cssH);
    const hdgRad = ((snapshot.headingDeg - 90) * Math.PI) / 180;
    const vecLen = 36 + Math.min(48, Math.max(0, snapshot.sogKt) * 2.2);

    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(shipPt.sx, shipPt.sy);
    ctx.lineTo(shipPt.sx + Math.cos(hdgRad) * vecLen, shipPt.sy + Math.sin(hdgRad) * vecLen);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.translate(shipPt.sx, shipPt.sy);
    ctx.rotate(hdgRad);
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#04101a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -6.5);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-8, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 10. Scale bar (bottom-left)
    drawScaleBar(ctx, cssW, cssH);

    ctx.restore();
  }

  function drawGraticule(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const topLeft = screenToLatLon(0, 0, w, h);
    const botRight = screenToLatLon(w, h, w, h);
    const step = graticuleStepDeg(zoom);

    const minLat = Math.max(-85, Math.floor(Math.min(topLeft.lat, botRight.lat) / step) * step);
    const maxLat = Math.min(85, Math.ceil(Math.max(topLeft.lat, botRight.lat) / step) * step);

    ctx.save();
    ctx.strokeStyle = nightMode ? 'rgba(94, 174, 214, 0.18)' : 'rgba(15, 58, 86, 0.18)';
    ctx.fillStyle = nightMode ? 'rgba(147, 206, 232, 0.72)' : 'rgba(15, 58, 86, 0.78)';
    ctx.lineWidth = 1;
    ctx.font = '500 10px ui-monospace, "Cascadia Mono", Consolas, monospace';

    for (let lat = minLat; lat <= maxLat + 1e-6; lat += step) {
      const pt = latLonToScreen(lat, centerLon, w, h);
      if (pt.sy < 0 || pt.sy > h) continue;
      ctx.beginPath();
      ctx.moveTo(0, pt.sy);
      ctx.lineTo(w, pt.sy);
      ctx.stroke();
      const label = `${Math.abs(lat).toFixed(step < 1 ? 2 : 0)}°${lat >= 0 ? 'N' : 'S'}`;
      ctx.fillText(label, 6, pt.sy - 3);
    }

    const spanLonDeg = (w / (TILE_SIZE * Math.pow(2, zoom))) * 360;
    const lonStart = Math.floor((centerLon - spanLonDeg / 2) / step) * step;
    const lonEnd = Math.ceil((centerLon + spanLonDeg / 2) / step) * step;

    for (let lon = lonStart; lon <= lonEnd + 1e-6; lon += step) {
      const wrapped = wrapLon(lon);
      const pt = latLonToScreen(centerLat, wrapped, w, h);
      if (pt.sx < 0 || pt.sx > w) continue;
      ctx.beginPath();
      ctx.moveTo(pt.sx, 0);
      ctx.lineTo(pt.sx, h);
      ctx.stroke();
      const label = `${Math.abs(wrapped).toFixed(step < 1 ? 2 : 0)}°${wrapped >= 0 ? 'E' : 'W'}`;
      ctx.fillText(label, pt.sx + 4, 14);
    }
    ctx.restore();
  }

  function drawScaleBar(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const p1 = screenToLatLon(w / 2 - 50, h / 2, w, h);
    const p2 = screenToLatLon(w / 2 + 50, h / 2, w, h);
    const nmPer100Px = haversineNm(p1.lat, p1.lon, p2.lat, p2.lon);
    if (!Number.isFinite(nmPer100Px) || nmPer100Px <= 0) return;

    const targetNm = niceScaleNm(nmPer100Px * 1.15);
    const barPx = clamp((targetNm / nmPer100Px) * 100, 40, 160);
    const x = 14;
    const y = h - 38;

    ctx.save();
    ctx.fillStyle = nightMode ? 'rgba(6, 17, 29, 0.82)' : 'rgba(255, 255, 255, 0.85)';
    ctx.strokeStyle = nightMode ? '#2b4d66' : '#64748b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 16, barPx + 12, 26, 5);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = nightMode ? '#7ee3f2' : '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + barPx, y);
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x, y + 3);
    ctx.moveTo(x + barPx, y - 4);
    ctx.lineTo(x + barPx, y + 3);
    ctx.stroke();

    ctx.fillStyle = nightMode ? '#d8f3ff' : '#0f172a';
    ctx.font = '600 10.5px ui-monospace, "Cascadia Mono", Consolas, monospace';
    ctx.fillText(`${targetNm} nm`, x + 4, y - 5);
    ctx.restore();
  }

  // --- Sidebar Rendering ---
  function renderSidebar(): void {
    vesselLabelEl.textContent = `${snapshot.vesselName} · Draft ${snapshot.vesselDraftM.toFixed(1)} m · SOG ${snapshot.sogKt.toFixed(1)} kt`;

    const maxSpd = Math.max(4, Math.ceil(snapshot.maxSpeedKt));
    speedSlider.max = String(maxSpd);
    if (!speedTouchedByUser) {
      selectedSpeedKt =
        snapshot.spdHold && snapshot.targetSpeedKt > 0
          ? clamp(snapshot.targetSpeedKt, 0, maxSpd)
          : clamp(Math.round(snapshot.maxSpeedKt * 0.65 * 2) / 2, 2, maxSpd);
    }
    selectedSpeedKt = clamp(selectedSpeedKt, 0, maxSpd);
    speedSlider.value = String(selectedSpeedKt);
    speedValEl.textContent = `${selectedSpeedKt.toFixed(1)} kt`;

    routeStatusEl.textContent = snapshot.routeActive
      ? `TRACKING WP${Math.min(snapshot.activeWaypointIndex + 1, Math.max(1, snapshot.route.length))}`
      : snapshot.route.length > 0
        ? `${snapshot.route.length} WP READY`
        : 'NO ROUTE';
    routeStatusEl.className = `ns-plotter-route-badge ${snapshot.routeActive ? 'is-active' : ''}`;

    const summary = computeRouteLegs(snapshot.shipLat, snapshot.shipLon, snapshot.route, selectedSpeedKt);

    if (summary.legs.length === 0) {
      legsTbody.innerHTML = `
        <tr>
          <td colspan="7" class="ns-plotter-empty">
            Pick a destination harbour above or click anywhere on the nautical chart to plot waypoints.
          </td>
        </tr>
      `;
    } else {
      const minSafe = snapshot.vesselDraftM + SHOAL_MARGIN_M;
      legsTbody.innerHTML = summary.legs
        .map((leg, i) => {
          const isActive = snapshot.routeActive && i === snapshot.activeWaypointIndex;
          const depthClass = leg.isLand ? 'is-land' : leg.depthM < minSafe ? 'is-shoal' : '';
          const depthText = leg.isLand ? 'LAND' : `${leg.depthM.toFixed(0)}m`;
          return `
            <tr class="${isActive ? 'is-active-leg' : ''}">
              <td class="ns-mono">${i + 1}</td>
              <td class="ns-plotter-wp-name" title="${formatLatLon(leg.lat, leg.lon)}">${esc(leg.name)}</td>
              <td class="ns-mono">${formatBearing(leg.bearingDeg)}</td>
              <td class="ns-mono">${leg.distanceNm.toFixed(1)}</td>
              <td class="ns-mono ${depthClass}">${depthText}</td>
              <td class="ns-mono">${formatEtaShort(leg.legEtaHours)}</td>
              <td class="ns-plotter-row-actions">
                <button type="button" data-wp-act="up" data-idx="${i}" title="Move up" ${i === 0 ? 'disabled' : ''}>↑</button>
                <button type="button" data-wp-act="down" data-idx="${i}" title="Move down" ${i === summary.legs.length - 1 ? 'disabled' : ''}>↓</button>
                <button type="button" data-wp-act="del" data-idx="${i}" title="Remove waypoint">×</button>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    routeTotalsEl.innerHTML = `
      <span>Total: <strong>${summary.totalDistanceNm.toFixed(1)} nm</strong></span>
      <span>ETA @ ${selectedSpeedKt.toFixed(1)} kt: <strong>${formatEtaShort(summary.totalEtaHours)}</strong></span>
    `;
  }

  // --- Pointer / Pan / Zoom / Click-to-Plot ---
  let dragging = false;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let travelPx = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    downX = e.clientX;
    downY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    travelPx = 0;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (dragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      travelPx += Math.hypot(dx, dy);
      lastX = e.clientX;
      lastY = e.clientY;

      const centerPx = latLonToWorldPx(centerLat, centerLon, zoom);
      const next = worldPxToLatLon(centerPx.x - dx, centerPx.y - dy, zoom);
      centerLat = next.lat;
      centerLon = next.lon;
      scheduleDraw();
    }

    hoverLatLon = screenToLatLon(sx, sy, rect.width, rect.height);
    const sample = sampleDepthM(hoverLatLon.lat, hoverLatLon.lon);
    cursorReadout.textContent = `${formatLatLon(hoverLatLon.lat, hoverLatLon.lon)} · ${sample.isLand ? 'LAND' : `${sample.depthM.toFixed(0)} m`} · z${zoom.toFixed(1)}`;
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture already released
    }

    const totalDist = Math.max(travelPx, Math.hypot(e.clientX - downX, e.clientY - downY));
    if (totalDist < DRAG_THRESHOLD_PX) {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      // Check if clicked near a harbour diamond first
      const harbours = getHarbours();
      let clickedHarbour: HarbourPreset | null = null;
      let bestDist = 14;
      for (const h of harbours) {
        const pt = latLonToScreen(h.lat, h.lon, rect.width, rect.height);
        const d = Math.hypot(pt.sx - sx, pt.sy - sy);
        if (d < bestDist) {
          bestDist = d;
          clickedHarbour = h;
        }
      }

      const wp: Waypoint = clickedHarbour
        ? { lat: clickedHarbour.lat, lon: clickedHarbour.lon, name: clickedHarbour.name }
        : (() => {
            const ll = screenToLatLon(sx, sy, rect.width, rect.height);
            return { lat: ll.lat, lon: ll.lon, name: `WP${snapshot.route.length + 1}` };
          })();

      callbacks.onAddWaypoint(wp);
      snapshot = { ...snapshot, route: [...snapshot.route, wp] };
      checkShoalAndWarn(wp);
      renderSidebar();
      scheduleDraw();
    }
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const before = screenToLatLon(sx, sy, rect.width, rect.height);

      const delta = e.deltaY < 0 ? 0.65 : -0.65;
      zoom = clamp(zoom + delta, MIN_ZOOM, MAX_ZOOM);

      const afterPx = latLonToWorldPx(before.lat, before.lon, zoom);
      const newCenterPx = {
        x: afterPx.x - (sx - rect.width / 2),
        y: afterPx.y - (sy - rect.height / 2),
      };
      const newCenter = worldPxToLatLon(newCenterPx.x, newCenterPx.y, zoom);
      centerLat = newCenter.lat;
      centerLon = newCenter.lon;
      scheduleDraw();
    },
    { passive: false },
  );

  // --- UI Event Delegation ---
  header.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-action]') as HTMLButtonElement | null;
    if (!btn) return;
    const act = btn.dataset.action;
    if (act === 'close') close();
    else if (act === 'center-ship') {
      centerLat = snapshot.shipLat;
      centerLon = snapshot.shipLon;
      scheduleDraw();
    } else if (act === 'zoom-route') {
      zoomToRoute();
    } else if (act === 'toggle-theme') {
      nightMode = !nightMode;
      modal.classList.toggle('is-night', nightMode);
      modal.classList.toggle('is-day', !nightMode);
      themeBtn.textContent = nightMode ? '🌙 Night ECDIS' : '☀ Day Chart';
      scheduleDraw();
    }
  });

  zoomControls.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-action]') as HTMLButtonElement | null;
    if (!btn) return;
    if (btn.dataset.action === 'zoom-in') zoom = clamp(zoom + 1, MIN_ZOOM, MAX_ZOOM);
    if (btn.dataset.action === 'zoom-out') zoom = clamp(zoom - 1, MIN_ZOOM, MAX_ZOOM);
    scheduleDraw();
  });

  toastBar.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-action]') as HTMLButtonElement | null;
    if (!btn) return;
    if (btn.dataset.action === 'dismiss-toast') hideToast();
    else if (btn.dataset.action === 'undo-last-wp') {
      if (snapshot.route.length > 0) {
        deleteWaypointAt(snapshot.route.length - 1);
      }
      hideToast();
    }
  });

  speedSlider.addEventListener('input', () => {
    speedTouchedByUser = true;
    selectedSpeedKt = Number(speedSlider.value);
    speedValEl.textContent = `${selectedSpeedKt.toFixed(1)} kt`;
    renderSidebar();
  });

  sidebar.addEventListener('click', (e) => {
    const wpBtn = (e.target as HTMLElement).closest('button[data-wp-act]') as HTMLButtonElement | null;
    if (wpBtn) {
      const idx = Number(wpBtn.dataset.idx);
      const act = wpBtn.dataset.wpAct;
      if (act === 'del') deleteWaypointAt(idx);
      else if (act === 'up') moveWaypoint(idx, idx - 1);
      else if (act === 'down') moveWaypoint(idx, idx + 1);
      return;
    }

    const btn = (e.target as HTMLElement).closest('button[data-action]') as HTMLButtonElement | null;
    if (!btn) return;
    const act = btn.dataset.action;

    if (act === 'set-dest' || act === 'add-harbour-wp') {
      const selectedId = harbourSelect.value;
      const harbour = getHarbours().find((h) => h.id === selectedId);
      if (!harbour) return;
      const wp: Waypoint = { lat: harbour.lat, lon: harbour.lon, name: harbour.name };
      if (act === 'set-dest') {
        callbacks.onSetRoute([wp]);
        snapshot = { ...snapshot, route: [wp], activeWaypointIndex: 0 };
      } else {
        callbacks.onAddWaypoint(wp);
        snapshot = { ...snapshot, route: [...snapshot.route, wp] };
      }
      checkShoalAndWarn(wp);
      renderSidebar();
      zoomToRoute();
    } else if (act === 'engage-route') {
      if (snapshot.route.length === 0) {
        showToast('info', 'Plot at least one waypoint or choose a destination harbour before engaging autopilot.');
        return;
      }
      callbacks.onEngageRoute(selectedSpeedKt);
      snapshot = { ...snapshot, routeActive: true, spdHold: true, targetSpeedKt: selectedSpeedKt };
      renderSidebar();
      scheduleDraw();
      showToast('info', `Autopilot engaged: tracking ${snapshot.route[0].name} at ${selectedSpeedKt.toFixed(1)} kt.`);
    } else if (act === 'reverse-route') {
      reverseRoute();
    } else if (act === 'clear-route') {
      callbacks.onClearRoute();
      snapshot = { ...snapshot, route: [], routeActive: false, activeWaypointIndex: 0 };
      hideToast();
      renderSidebar();
      scheduleDraw();
    }
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && openState) {
      e.preventDefault();
      close();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const onResize = (): void => {
    if (openState) scheduleDraw();
  };
  window.addEventListener('resize', onResize);

  function open(): void {
    openState = true;
    backdrop.hidden = false;
    if (!hasCenteredOnce) {
      hasCenteredOnce = true;
      if (snapshot.route.length > 0) zoomToRoute();
      else {
        centerLat = snapshot.shipLat;
        centerLon = snapshot.shipLon;
      }
    }
    renderSidebar();
    scheduleDraw();
  }

  function close(): void {
    if (!openState) return;
    openState = false;
    backdrop.hidden = true;
    callbacks.onClose?.();
  }

  function toggle(): void {
    if (openState) close();
    else open();
  }

  function isOpen(): boolean {
    return openState;
  }

  function update(next: NavPlotterSnapshot): void {
    snapshot = next;
    // Append to fallback breadcrumb trail when ship moves > ~0.05 nm
    const last = localTrail[localTrail.length - 1];
    if (!last || haversineNm(last.lat, last.lon, next.shipLat, next.shipLon) > 0.05) {
      localTrail.push({ lat: next.shipLat, lon: next.shipLon });
      if (localTrail.length > 240) localTrail.shift();
    }
    if (openState) {
      renderSidebar();
      scheduleDraw();
    }
  }

  function destroy(): void {
    hideToast();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onResize);
    backdrop.remove();
  }

  return { open, close, toggle, isOpen, update, destroy };
}

