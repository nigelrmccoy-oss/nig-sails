export type VesselClassId =
  | 'small-boat'
  | 'tugboat'
  | 'lake-freighter'
  | 'titanic'
  | 'cunard'
  | 'warship'
  | 'nuclear-carrier'
  | 'submarine';

export type PropulsionKind =
  | 'steam-coal'
  | 'steam-oil'
  | 'diesel'
  | 'diesel-electric'
  | 'gas-turbine'
  | 'nuclear-pwr';

export type CameraModeId = 'follow' | 'bridge' | 'chart' | 'free';

export type TelegraphOrder =
  | 'FLANK'
  | 'FULL_AHEAD'
  | 'HALF_AHEAD'
  | 'SLOW_AHEAD'
  | 'DEAD_SLOW_AHEAD'
  | 'STOP'
  | 'DEAD_SLOW_ASTERN'
  | 'SLOW_ASTERN'
  | 'HALF_ASTERN'
  | 'FULL_ASTERN';

export type RadarRangeNm = 2 | 6 | 12 | 24;

export interface VesselMenuOption {
  readonly id: string;
  readonly name: string;
  readonly vesselClass: VesselClassId;
  readonly classLabel?: string;
  readonly propulsion: PropulsionKind;
  readonly lengthM?: number;
  readonly draftM?: number;
  readonly isSubmarine?: boolean;
}

export interface HarbourMenuOption {
  readonly id: string;
  readonly name: string;
  readonly region?: string;
  readonly lat: number;
  readonly lon: number;
  readonly headingDeg?: number;
}

export interface ScenarioMenuOption {
  readonly id: string;
  readonly name: string;
  readonly subtitle?: string;
  readonly isLive?: boolean;
  readonly year?: number;
}

export interface RadarContact {
  readonly id: string;
  readonly label?: string;
  readonly kind: 'ship' | 'port' | 'waypoint' | 'iceberg' | 'hazard';
  readonly bearingDeg: number;
  readonly rangeNm: number;
  readonly cogDeg?: number;
  readonly sogKt?: number;
}

export interface PropulsionReadout {
  readonly boilerPressureBar?: number;
  readonly boilerPressurePsi?: number;
  readonly steamDemandPct?: number;
  readonly fuelRemainingTonnes?: number;
  readonly fuelBurnTonnesPerHr?: number;
  readonly rangeNm?: number;
  readonly powerPct?: number;
  readonly reactorThermalMw?: number;
  readonly reactorPowerPct?: number;
  readonly coolantTempC?: number;
  readonly steamGenPressureBar?: number;
  readonly scrammed?: boolean;
  readonly note?: string;
}

export interface BathymetryReadout {
  readonly waterDepthM: number;
  readonly ukcM: number;
  readonly seabedType: string;
  readonly regionName: string;
  readonly shoalingAlarm?: boolean;
  readonly groundingAlarm?: boolean;
  readonly crushDepthAlarm?: boolean;
}

export interface SubmarineReadout {
  readonly depthM: number;
  readonly targetDepthM: number;
  readonly testDepthM: number;
  readonly crushDepthM: number;
  readonly ballastPct: number;
  readonly divePlanesDeg: number;
  readonly periscopeDepthM?: number;
}

export interface WeatherReadout {
  readonly trueWindKt: number;
  readonly trueWindDirDeg: number;
  readonly apparentWindKt: number;
  readonly apparentWindDirDeg: number;
  readonly beaufort: number;
  readonly waveHeightM: number;
  readonly wavePeriodS: number;
  readonly pressureHpa: number;
  readonly visibilityNm: number;
  readonly rollDeg: number;
  readonly pitchDeg: number;
  readonly scenarioId?: string;
  readonly scenarioName?: string;
}

export interface AutopilotReadout {
  readonly headingHold: boolean;
  readonly targetHeadingDeg: number;
  readonly speedHold: boolean;
  readonly targetSpeedKt: number;
  readonly routeActive: boolean;
  readonly waypointName?: string;
  readonly waypointDistNm?: number;
  readonly xteNm?: number;
  readonly etaHours?: number;
  readonly clickToSetWaypoint?: boolean;
  readonly anchored: boolean;
  readonly depthHold?: boolean;
  readonly targetDepthM?: number;
}

export interface HelmHudSnapshot {
  readonly vesselId: string;
  readonly vesselName: string;
  readonly vesselClass: VesselClassId;
  readonly propulsion: PropulsionKind;
  readonly isSubmarine: boolean;
  readonly hasThrusters: boolean;
  readonly headingDeg: number;
  readonly cogDeg: number;
  readonly rotDegPerMin: number;
  readonly stwKt: number;
  readonly sogKt: number;
  readonly rudderDeg: number;
  readonly maxRudderDeg?: number;
  readonly thrusterPortStbd: number;
  readonly telegraphOrder: TelegraphOrder;
  readonly orderedRpmPct: number;
  readonly actualRpm: number;
  readonly maxRpm: number;
  readonly thrustPct: number;
  readonly propulsionState: PropulsionReadout;
  readonly bathymetry: BathymetryReadout;
  readonly submarine?: SubmarineReadout;
  readonly weather: WeatherReadout;
  readonly autopilot: AutopilotReadout;
  readonly radar: {
    readonly rangeNm: RadarRangeNm;
    readonly contacts: readonly RadarContact[];
  };
  readonly cameraMode: CameraModeId;
  readonly harbourId?: string;
  readonly controller: {
    readonly connected: boolean;
    readonly name?: string;
  };
}

export interface HelmHudOptions {
  readonly vessels: readonly VesselMenuOption[];
  readonly harbours: readonly HarbourMenuOption[];
  readonly scenarios: readonly ScenarioMenuOption[];
  readonly initiallyVisible?: boolean;
}

export interface HelmHudCallbacks {
  readonly onToggleDriveMode?: (active: boolean) => void;
  readonly onSelectVessel?: (vesselId: string) => void;
  readonly onSelectHarbour?: (harbourId: string) => void;
  readonly onSelectScenario?: (scenarioId: string) => void;
  readonly onSelectCameraMode?: (mode: CameraModeId) => void;
  readonly onOpenHelp?: () => void;
  readonly onOpenNavPlotter?: () => void;
  readonly onTelegraphOrder?: (order: TelegraphOrder) => void;
  readonly onRudderCommand?: (deg: number) => void;
  readonly onThrusterCommand?: (norm: number) => void;
  readonly onToggleHeadingHold?: () => void;
  readonly onAdjustTargetHeading?: (deltaDeg: number) => void;
  readonly onSetTargetHeading?: (deg: number) => void;
  readonly onToggleSpeedHold?: () => void;
  readonly onSetTargetSpeed?: (kt: number) => void;
  readonly onToggleClickWaypoint?: () => void;
  readonly onClearRoute?: () => void;
  readonly onToggleAnchor?: () => void;
  readonly onToggleDepthHold?: () => void;
  readonly onSetTargetDepth?: (depthM: number) => void;
  readonly onCycleRadarRange?: (nextRangeNm: RadarRangeNm) => void;
  readonly onReactorScramToggle?: () => void;
  readonly onAllStop?: () => void;
}

export interface HelmHudHandle {
  update(snapshot: HelmHudSnapshot): void;
  setVisible(visible: boolean): void;
  isVisible(): boolean;
  destroy(): void;
}

export const VESSEL_CLASS_ORDER: readonly VesselClassId[] = [
  'small-boat',
  'tugboat',
  'lake-freighter',
  'titanic',
  'cunard',
  'warship',
  'nuclear-carrier',
  'submarine',
] as const;

export const VESSEL_CLASS_LABELS: Record<VesselClassId, string> = {
  'small-boat': 'Small Boats',
  'tugboat': 'Tugboats',
  'lake-freighter': 'Lake Freighters',
  'titanic': 'RMS Titanic',
  'cunard': 'Cunard Liners',
  'warship': 'Warships',
  'nuclear-carrier': 'Nuclear Aircraft Carriers',
  'submarine': 'Submarines',
};

export const TELEGRAPH_ORDERS: readonly TelegraphOrder[] = [
  'FLANK',
  'FULL_AHEAD',
  'HALF_AHEAD',
  'SLOW_AHEAD',
  'DEAD_SLOW_AHEAD',
  'STOP',
  'DEAD_SLOW_ASTERN',
  'SLOW_ASTERN',
  'HALF_ASTERN',
  'FULL_ASTERN',
] as const;

export const RADAR_RANGES: readonly RadarRangeNm[] = [2, 6, 12, 24] as const;

const TELEGRAPH_META: Record<TelegraphOrder, { short: string; full: string; index: number; tone: 'ahead' | 'stop' | 'astern' }> = {
  FLANK: { short: 'FLANK', full: 'Flank Ahead', index: 5, tone: 'ahead' },
  FULL_AHEAD: { short: 'FULL', full: 'Full Ahead', index: 4, tone: 'ahead' },
  HALF_AHEAD: { short: 'HALF', full: 'Half Ahead', index: 3, tone: 'ahead' },
  SLOW_AHEAD: { short: 'SLOW', full: 'Slow Ahead', index: 2, tone: 'ahead' },
  DEAD_SLOW_AHEAD: { short: 'D.SLOW', full: 'Dead Slow Ahead', index: 1, tone: 'ahead' },
  STOP: { short: 'STOP', full: 'All Stop', index: 0, tone: 'stop' },
  DEAD_SLOW_ASTERN: { short: 'D.S.AST', full: 'Dead Slow Astern', index: -1, tone: 'astern' },
  SLOW_ASTERN: { short: 'S.AST', full: 'Slow Astern', index: -2, tone: 'astern' },
  HALF_ASTERN: { short: 'H.AST', full: 'Half Astern', index: -3, tone: 'astern' },
  FULL_ASTERN: { short: 'F.AST', full: 'Full Astern', index: -4, tone: 'astern' },
};

export function formatHeading(deg: number): string {
  if (!Number.isFinite(deg)) return '000°';
  const wrapped = ((Math.round(deg) % 360) + 360) % 360;
  return String(wrapped).padStart(3, '0') + '°';
}

export function metresToFathoms(metres: number): number {
  if (!Number.isFinite(metres)) return 0;
  return metres / 1.8288;
}

export function telegraphLabel(order: TelegraphOrder): { short: string; full: string; index: number } {
  const m = TELEGRAPH_META[order] ?? TELEGRAPH_META.STOP;
  return { short: m.short, full: m.full, index: m.index };
}

export function formatEta(hours: number | undefined | null): string {
  if (hours === undefined || hours === null || !Number.isFinite(hours) || hours < 0) {
    return '—';
  }
  const totalMinutes = Math.round(hours * 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const totalHours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (totalHours < 24) return `${totalHours}h ${String(mins).padStart(2, '0')}m`;
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return `${days}d ${String(remHours).padStart(2, '0')}h`;
}

export function projectRadarBlip(
  bearingDeg: number,
  rangeNm: number,
  maxRangeNm: number,
  radiusPx: number,
  centerPx: number = radiusPx,
  headingDeg: number = 0,
): { x: number; y: number; inRange: boolean } {
  const safeMax = maxRangeNm > 0 ? maxRangeNm : 1;
  const inRange = Number.isFinite(rangeNm) && rangeNm >= 0 && rangeNm <= safeMax;
  const clampedRange = Math.max(0, Math.min(safeMax, Number.isFinite(rangeNm) ? rangeNm : 0));
  const r = (clampedRange / safeMax) * radiusPx;
  const relDeg = bearingDeg - headingDeg;
  const rad = (relDeg * Math.PI) / 180;
  const x = centerPx + Math.sin(rad) * r;
  const y = centerPx - Math.cos(rad) * r;
  return { x, y, inRange };
}

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function num(v: number | undefined, digits = 1): string {
  if (v === undefined || !Number.isFinite(v)) return '—';
  return v.toFixed(digits);
}

export function mountHelmHud(
  container: HTMLElement,
  options: HelmHudOptions,
  callbacks: HelmHudCallbacks = {},
): HelmHudHandle {
  let visible = Boolean(options.initiallyVisible);
  let currentRange: RadarRangeNm = 6;

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'ns-drive-toggle';
  toggleBtn.textContent = '⚓ Drive Vessel (D)';

  const root = document.createElement('div');
  root.className = 'ns-helm-root';
  root.hidden = !visible;

  // --- Top Selector Bar ---
  const topbar = document.createElement('div');
  topbar.className = 'ns-helm-topbar';

  // Vessel Select (grouped by all 8 classes)
  const vesselGroup = document.createElement('label');
  vesselGroup.className = 'ns-select-group';
  vesselGroup.innerHTML = '<span>Vessel</span>';
  const vesselSel = document.createElement('select');
  vesselSel.setAttribute('aria-label', 'Select vessel');
  for (const cls of VESSEL_CLASS_ORDER) {
    const items = options.vessels.filter((v) => v.vesselClass === cls);
    if (items.length === 0) continue;
    const og = document.createElement('optgroup');
    og.label = VESSEL_CLASS_LABELS[cls];
    for (const v of items) {
      const opt = document.createElement('option');
      opt.value = v.id;
      opt.textContent = v.name;
      og.appendChild(opt);
    }
    vesselSel.appendChild(og);
  }
  vesselSel.addEventListener('change', () => callbacks.onSelectVessel?.(vesselSel.value));
  vesselGroup.appendChild(vesselSel);

  // Harbour Select
  const harbourGroup = document.createElement('label');
  harbourGroup.className = 'ns-select-group';
  harbourGroup.innerHTML = '<span>Harbour</span>';
  const harbourSel = document.createElement('select');
  harbourSel.setAttribute('aria-label', 'Select harbour spawn');
  for (const h of options.harbours) {
    const opt = document.createElement('option');
    opt.value = h.id;
    opt.textContent = h.region ? `${h.name} (${h.region})` : h.name;
    harbourSel.appendChild(opt);
  }
  harbourSel.addEventListener('change', () => callbacks.onSelectHarbour?.(harbourSel.value));
  harbourGroup.appendChild(harbourSel);

  // Weather / Historic Storm Scenario Select
  const scenarioGroup = document.createElement('label');
  scenarioGroup.className = 'ns-select-group';
  scenarioGroup.innerHTML = '<span>Weather</span>';
  const scenarioSel = document.createElement('select');
  scenarioSel.setAttribute('aria-label', 'Select weather or historic storm scenario');
  for (const s of options.scenarios) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.year ? `${s.name} (${s.year})` : s.name;
    scenarioSel.appendChild(opt);
  }
  scenarioSel.addEventListener('change', () => callbacks.onSelectScenario?.(scenarioSel.value));
  scenarioGroup.appendChild(scenarioSel);

  // Camera Mode Pills
  const camPills = document.createElement('div');
  camPills.className = 'ns-cam-pills';
  const camModes: { id: CameraModeId; label: string }[] = [
    { id: 'follow', label: 'Follow' },
    { id: 'bridge', label: 'Bridge' },
    { id: 'chart', label: 'Chart' },
    { id: 'free', label: 'Free' },
  ];
  const camBtns = new Map<CameraModeId, HTMLButtonElement>();
  for (const cm of camModes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = cm.label;
    b.addEventListener('click', () => callbacks.onSelectCameraMode?.(cm.id));
    camPills.appendChild(b);
    camBtns.set(cm.id, b);
  }

  // Controller Status Pill
  const ctrlPill = document.createElement('span');
  ctrlPill.className = 'ns-pill';
  ctrlPill.textContent = '🎮 No Controller';

  // Nav Chart Plotter Button
  const navChartTopBtn = document.createElement('button');
  navChartTopBtn.type = 'button';
  navChartTopBtn.className = 'ns-help-btn';
  navChartTopBtn.textContent = '🗺️ Nav Chart (N)';
  navChartTopBtn.addEventListener('click', () => callbacks.onOpenNavPlotter?.());

  // Help Button
  const helpBtn = document.createElement('button');
  helpBtn.type = 'button';
  helpBtn.className = 'ns-help-btn';
  helpBtn.textContent = '? Guide (H)';
  helpBtn.addEventListener('click', () => callbacks.onOpenHelp?.());

  topbar.append(vesselGroup, harbourGroup, scenarioGroup, camPills, ctrlPill, navChartTopBtn, helpBtn);

  // --- Bottom Bridge Deck ---
  const deck = document.createElement('div');
  deck.className = 'ns-helm-deck';

  // Panel 1: Gyrocompass, Speed Log & Rudder
  const pNav = document.createElement('section');
  pNav.className = 'ns-panel';
  pNav.innerHTML = `
    <div class="ns-panel-head"><span>Gyrocompass &amp; Helm</span><span class="ns-mono ns-cyan" data-f="hdgBig">000°</span></div>
    <div class="ns-compass-wrap">
      <svg class="ns-compass-svg" viewBox="0 0 100 100" aria-label="Gyrocompass rose">
        <circle cx="50" cy="50" r="46" fill="#06121b" stroke="#2c4e66" stroke-width="1.5"/>
        <g data-f="compassRing" transform="rotate(0 50 50)">
          <text x="50" y="14" text-anchor="middle" fill="#ff7b72" font-size="9" font-weight="700">N</text>
          <text x="87" y="53" text-anchor="middle" fill="#9bc2d9" font-size="8" font-weight="600">E</text>
          <text x="50" y="92" text-anchor="middle" fill="#9bc2d9" font-size="8" font-weight="600">S</text>
          <text x="13" y="53" text-anchor="middle" fill="#9bc2d9" font-size="8" font-weight="600">W</text>
          <line x1="50" y1="4" x2="50" y2="9" stroke="#ff7b72" stroke-width="1.6"/>
          <line x1="96" y1="50" x2="91" y2="50" stroke="#6f9bb3" stroke-width="1.2"/>
          <line x1="50" y1="96" x2="50" y2="91" stroke="#6f9bb3" stroke-width="1.2"/>
          <line x1="4" y1="50" x2="9" y2="50" stroke="#6f9bb3" stroke-width="1.2"/>
        </g>
        <g data-f="apBug" transform="rotate(0 50 50)">
          <polygon points="50,6 46,13 54,13" fill="#56d6e6"/>
        </g>
        <g data-f="windBarb" transform="rotate(0 50 50)">
          <line x1="50" y1="15" x2="50" y2="27" stroke="#f0c056" stroke-width="2"/>
          <polygon points="50,27 47,22 53,22" fill="#f0c056"/>
        </g>
        <polygon points="50,28 45,62 50,56 55,62" fill="#dff6ff" opacity="0.9"/>
        <line x1="50" y1="4" x2="50" y2="20" stroke="#ffe7a8" stroke-width="1.5"/>
      </svg>
      <div class="ns-kv-grid" style="flex:1">
        <div class="ns-kv"><span class="k">COG</span><span class="v ns-mono" data-f="cog">000°</span></div>
        <div class="ns-kv"><span class="k">ROT</span><span class="v ns-mono" data-f="rot">0.0°/m</span></div>
        <div class="ns-kv"><span class="k">STW</span><span class="v ns-mono ns-cyan" data-f="stw">0.0 kt</span></div>
        <div class="ns-kv"><span class="k">SOG</span><span class="v ns-mono" data-f="sog">0.0 kt</span></div>
      </div>
    </div>
    <div class="ns-rudder-labels"><span>PORT 35°</span><span class="ns-mono" data-f="rudderText">RUDDER 0°</span><span>STBD 35°</span></div>
    <div class="ns-rudder-bar"><div class="ns-rudder-center"></div><div class="ns-rudder-fill" data-f="rudderFill"></div></div>
    <div class="ns-kv" data-f="thrusterRow"><span class="k">Bow/Stern Thruster</span><span class="v ns-mono ns-amber" data-f="thrusterText">0%</span></div>
  `;

  // Panel 2: Engine Order Telegraph & Adaptive Propulsion Plant
  const pProp = document.createElement('section');
  pProp.className = 'ns-panel';
  pProp.innerHTML = `
    <div class="ns-panel-head"><span data-f="propTitle">Engine Order Telegraph</span><span class="ns-mono ns-amber" data-f="eotActive">STOP</span></div>
    <div class="ns-eot-ladder" data-f="eotLadder"></div>
    <div class="ns-kv-grid">
      <div class="ns-kv"><span class="k">Shaft RPM</span><span class="v ns-mono" data-f="rpm">0 / 0</span></div>
      <div class="ns-kv"><span class="k">Thrust</span><span class="v ns-mono ns-cyan" data-f="thrust">0%</span></div>
    </div>
    <div class="ns-bar-track"><div class="ns-bar-fill" data-f="thrustBar" style="width:0%"></div></div>
    <div class="ns-kv-grid" data-f="propGrid"></div>
    <div class="ns-note" data-f="propNote"></div>
    <div class="ns-btn-row" data-f="propActions"></div>
  `;

  const eotLadder = pProp.querySelector('[data-f="eotLadder"]') as HTMLElement;
  const eotBtns = new Map<TelegraphOrder, HTMLButtonElement>();
  for (const ord of TELEGRAPH_ORDERS) {
    const meta = TELEGRAPH_META[ord];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `ns-eot-btn is-${meta.tone}`;
    b.textContent = meta.short;
    b.title = meta.full;
    b.addEventListener('click', () => callbacks.onTelegraphOrder?.(ord));
    eotLadder.appendChild(b);
    eotBtns.set(ord, b);
  }

  // Panel 3: Echo Sounder, Bathymetry & Weather/Inclinometer
  const pEnv = document.createElement('section');
  pEnv.className = 'ns-panel';
  pEnv.innerHTML = `
    <div class="ns-panel-head"><span>Echo Sounder &amp; Sea State</span><span data-f="alarmSlot"></span></div>
    <div class="ns-kv-grid">
      <div class="ns-kv"><span class="k">Depth</span><span class="v ns-mono ns-cyan" data-f="depth">—</span></div>
      <div class="ns-kv"><span class="k">UKC</span><span class="v ns-mono" data-f="ukc">—</span></div>
      <div class="ns-kv"><span class="k">Seabed</span><span class="v" data-f="seabed">—</span></div>
      <div class="ns-kv"><span class="k">Region</span><span class="v" data-f="region">—</span></div>
    </div>
    <div class="ns-kv-grid" style="border-top:1px solid #1d3446;padding-top:0.25rem">
      <div class="ns-kv"><span class="k">True Wind</span><span class="v ns-mono" data-f="twind">—</span></div>
      <div class="ns-kv"><span class="k">App Wind</span><span class="v ns-mono" data-f="awind">—</span></div>
      <div class="ns-kv"><span class="k">Beaufort</span><span class="v ns-mono ns-amber" data-f="bft">—</span></div>
      <div class="ns-kv"><span class="k">Waves</span><span class="v ns-mono" data-f="waves">—</span></div>
      <div class="ns-kv"><span class="k">Baro</span><span class="v ns-mono" data-f="baro">—</span></div>
      <div class="ns-kv"><span class="k">Vis</span><span class="v ns-mono" data-f="vis">—</span></div>
      <div class="ns-kv"><span class="k">Roll / Pitch</span><span class="v ns-mono" data-f="inclin">0.0° / 0.0°</span></div>
    </div>
  `;

  // Panel 4: Mini Radar / ARPA PPI Scope
  const pRadar = document.createElement('section');
  pRadar.className = 'ns-panel';
  pRadar.innerHTML = `
    <div class="ns-panel-head"><span>ARPA Radar PPI</span><button type="button" class="ns-sm-btn ns-mono" data-f="radarRangeBtn">6 nm</button></div>
    <div class="ns-radar-box">
      <svg class="ns-radar-svg" viewBox="0 0 120 120" aria-label="Marine radar PPI scope">
        <circle cx="60" cy="60" r="54" fill="none" stroke="#1e5b42" stroke-width="1"/>
        <circle cx="60" cy="60" r="36" fill="none" stroke="#154431" stroke-width="0.8" stroke-dasharray="2 2"/>
        <circle cx="60" cy="60" r="18" fill="none" stroke="#154431" stroke-width="0.8" stroke-dasharray="2 2"/>
        <line x1="60" y1="6" x2="60" y2="114" stroke="#143d2c" stroke-width="0.7"/>
        <line x1="6" y1="60" x2="114" y2="60" stroke="#143d2c" stroke-width="0.7"/>
        <line data-f="radarHdgLine" x1="60" y1="60" x2="60" y2="6" stroke="#56d6e6" stroke-width="1.2" opacity="0.85"/>
        <g class="ns-radar-sweep">
          <path d="M60,60 L60,6 A54,54 0 0,1 87,13 Z" fill="rgba(63, 219, 132, 0.16)"/>
          <line x1="60" y1="60" x2="60" y2="6" stroke="#4ade80" stroke-width="1.2"/>
        </g>
        <g data-f="radarContacts"></g>
        <circle cx="60" cy="60" r="2.2" fill="#e8f4fb"/>
      </svg>
      <div class="ns-mono" style="font-size:0.68rem;color:#8ab3a0" data-f="radarSummary">0 contacts</div>
    </div>
  `;
  const radarRangeBtn = pRadar.querySelector('[data-f="radarRangeBtn"]') as HTMLButtonElement;
  radarRangeBtn.addEventListener('click', () => {
    const idx = RADAR_RANGES.indexOf(currentRange);
    const next = RADAR_RANGES[(idx + 1) % RADAR_RANGES.length];
    currentRange = next;
    callbacks.onCycleRadarRange?.(next);
  });

  // Panel 5: Autopilot & Submarine Dive Control
  const pAp = document.createElement('section');
  pAp.className = 'ns-panel';
  pAp.innerHTML = `
    <div class="ns-panel-head"><span>Autopilot &amp; Navigation</span><button type="button" class="ns-sm-btn is-danger" data-f="allStopBtn">ALL STOP</button></div>
    <div class="ns-btn-row">
      <button type="button" class="ns-sm-btn" data-f="hdgHoldBtn">HDG HOLD</button>
      <button type="button" class="ns-sm-btn" data-f="hdgM10">-10°</button>
      <button type="button" class="ns-sm-btn" data-f="hdgM1">-1°</button>
      <button type="button" class="ns-sm-btn" data-f="hdgP1">+1°</button>
      <button type="button" class="ns-sm-btn" data-f="hdgP10">+10°</button>
    </div>
    <div class="ns-btn-row">
      <button type="button" class="ns-sm-btn" data-f="spdHoldBtn">SPD HOLD</button>
      <button type="button" class="ns-sm-btn" data-f="anchorBtn">ANCHOR</button>
      <button type="button" class="ns-sm-btn" data-f="wpPickBtn">Set Waypoint</button>
      <button type="button" class="ns-sm-btn" data-f="wpClearBtn">Clear</button>
      <button type="button" class="ns-sm-btn" data-f="navChartBtn">🗺️ Nav Chart</button>
    </div>
    <div class="ns-kv-grid">
      <div class="ns-kv"><span class="k">Target HDG</span><span class="v ns-mono ns-cyan" data-f="apHdg">000°</span></div>
      <div class="ns-kv"><span class="k">Target SPD</span><span class="v ns-mono" data-f="apSpd">0.0 kt</span></div>
      <div class="ns-kv"><span class="k">Waypoint</span><span class="v" data-f="wpName">None</span></div>
      <div class="ns-kv"><span class="k">Dist / ETA</span><span class="v ns-mono" data-f="wpEta">—</span></div>
      <div class="ns-kv"><span class="k">XTE</span><span class="v ns-mono" data-f="wpXte">—</span></div>
    </div>
    <div class="ns-sub-block" data-f="subBlock" hidden>
      <div class="ns-panel-head" style="border:0;padding:0"><span>Submarine Dive Control</span><span class="ns-mono ns-cyan" data-f="subDepth">0 m</span></div>
      <div class="ns-btn-row">
        <button type="button" class="ns-sm-btn" data-f="subDepthHoldBtn">DEPTH HOLD</button>
        <button type="button" class="ns-sm-btn" data-sub-depth="0">0m</button>
        <button type="button" class="ns-sm-btn" data-sub-depth="18">18m Scope</button>
        <button type="button" class="ns-sm-btn" data-sub-depth="60">60m</button>
        <button type="button" class="ns-sm-btn" data-sub-depth="150">150m</button>
        <button type="button" class="ns-sm-btn" data-sub-depth="240">240m Test</button>
      </div>
      <input type="range" min="0" max="400" step="2" value="0" data-f="subSlider" aria-label="Target submarine depth metres"/>
      <div class="ns-kv-grid">
        <div class="ns-kv"><span class="k">Ballast</span><span class="v ns-mono" data-f="subBallast">0%</span></div>
        <div class="ns-kv"><span class="k">Planes</span><span class="v ns-mono" data-f="subPlanes">0.0°</span></div>
      </div>
    </div>
  `;

  pAp.querySelector('[data-f="allStopBtn"]')?.addEventListener('click', () => callbacks.onAllStop?.());
  pAp.querySelector('[data-f="hdgHoldBtn"]')?.addEventListener('click', () => callbacks.onToggleHeadingHold?.());
  pAp.querySelector('[data-f="hdgM10"]')?.addEventListener('click', () => callbacks.onAdjustTargetHeading?.(-10));
  pAp.querySelector('[data-f="hdgM1"]')?.addEventListener('click', () => callbacks.onAdjustTargetHeading?.(-1));
  pAp.querySelector('[data-f="hdgP1"]')?.addEventListener('click', () => callbacks.onAdjustTargetHeading?.(1));
  pAp.querySelector('[data-f="hdgP10"]')?.addEventListener('click', () => callbacks.onAdjustTargetHeading?.(10));
  pAp.querySelector('[data-f="spdHoldBtn"]')?.addEventListener('click', () => callbacks.onToggleSpeedHold?.());
  pAp.querySelector('[data-f="anchorBtn"]')?.addEventListener('click', () => callbacks.onToggleAnchor?.());
  pAp.querySelector('[data-f="wpPickBtn"]')?.addEventListener('click', () => callbacks.onToggleClickWaypoint?.());
  pAp.querySelector('[data-f="wpClearBtn"]')?.addEventListener('click', () => callbacks.onClearRoute?.());
  pAp.querySelector('[data-f="navChartBtn"]')?.addEventListener('click', () => callbacks.onOpenNavPlotter?.());
  pAp.querySelector('[data-f="subDepthHoldBtn"]')?.addEventListener('click', () => callbacks.onToggleDepthHold?.());
  pAp.querySelectorAll<HTMLButtonElement>('[data-sub-depth]').forEach((b) => {
    b.addEventListener('click', () => {
      const d = Number(b.dataset.subDepth);
      if (Number.isFinite(d)) callbacks.onSetTargetDepth?.(d);
    });
  });
  const subSlider = pAp.querySelector('[data-f="subSlider"]') as HTMLInputElement;
  subSlider.addEventListener('input', () => callbacks.onSetTargetDepth?.(Number(subSlider.value)));

  deck.append(pNav, pProp, pEnv, pRadar, pAp);
  root.append(topbar, deck);
  container.append(toggleBtn, root);

  function setVisible(next: boolean): void {
    visible = next;
    root.hidden = !visible;
    toggleBtn.classList.toggle('is-active', visible);
    toggleBtn.textContent = visible ? '⚓ Hide Bridge HUD (D)' : '⚓ Drive Vessel (D)';
  }
  setVisible(visible);

  toggleBtn.addEventListener('click', () => {
    setVisible(!visible);
    callbacks.onToggleDriveMode?.(visible);
  });

  const onKeyDown = (e: KeyboardEvent): void => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    if ((e.key === 'd' || e.key === 'D') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Only toggle if user isn't actively steering with D when Drive Mode is already open;
      // Shift+D always toggles cleanly, and D opens Drive Mode when hidden.
      if (!visible || e.shiftKey) {
        setVisible(!visible);
        callbacks.onToggleDriveMode?.(visible);
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const q = <T extends Element = HTMLElement>(parent: Element, field: string): T =>
    parent.querySelector(`[data-f="${field}"]`) as T;

  function update(snap: HelmHudSnapshot): void {
    if (vesselSel.value !== snap.vesselId) vesselSel.value = snap.vesselId;
    if (snap.harbourId && harbourSel.value !== snap.harbourId) harbourSel.value = snap.harbourId;
    if (snap.weather.scenarioId && scenarioSel.value !== snap.weather.scenarioId) {
      scenarioSel.value = snap.weather.scenarioId;
    }

    for (const [id, b] of camBtns) b.classList.toggle('is-active', id === snap.cameraMode);

    ctrlPill.classList.toggle('is-ready', snap.controller.connected);
    ctrlPill.textContent = snap.controller.connected
      ? `🎮 Controller Ready`
      : '🎮 No Controller';
    ctrlPill.title = snap.controller.name || 'Connect an Xbox, PlayStation, or standard USB/Bluetooth gamepad';

    // Compass & Nav
    q(pNav, 'hdgBig').textContent = formatHeading(snap.headingDeg);
    q<SVGGElement>(pNav, 'compassRing').setAttribute('transform', `rotate(${-snap.headingDeg} 50 50)`);
    q<SVGGElement>(pNav, 'apBug').setAttribute('transform', `rotate(${snap.autopilot.targetHeadingDeg - snap.headingDeg} 50 50)`);
    q<SVGGElement>(pNav, 'windBarb').setAttribute('transform', `rotate(${snap.weather.trueWindDirDeg - snap.headingDeg} 50 50)`);
    q(pNav, 'cog').textContent = formatHeading(snap.cogDeg);
    q(pNav, 'rot').textContent = `${snap.rotDegPerMin >= 0 ? '+' : ''}${num(snap.rotDegPerMin, 1)}°/m`;
    q(pNav, 'stw').textContent = `${num(snap.stwKt, 1)} kt`;
    q(pNav, 'sog').textContent = `${num(snap.sogKt, 1)} kt`;

    const maxR = snap.maxRudderDeg ?? 35;
    const rudPct = Math.max(-1, Math.min(1, snap.rudderDeg / maxR));
    const rudFill = q(pNav, 'rudderFill');
    const dir = snap.rudderDeg < -0.5 ? 'PORT' : snap.rudderDeg > 0.5 ? 'STBD' : 'MID';
    q(pNav, 'rudderText').textContent = `RUDDER ${dir} ${Math.abs(snap.rudderDeg).toFixed(0)}°`;
    rudFill.classList.toggle('is-port', rudPct < -0.02);
    rudFill.classList.toggle('is-stbd', rudPct > 0.02);
    if (rudPct >= 0) {
      rudFill.style.left = '50%';
      rudFill.style.width = `${(rudPct * 50).toFixed(1)}%`;
    } else {
      const w = Math.abs(rudPct) * 50;
      rudFill.style.left = `${(50 - w).toFixed(1)}%`;
      rudFill.style.width = `${w.toFixed(1)}%`;
    }

    const thrRow = q(pNav, 'thrusterRow');
    thrRow.hidden = !snap.hasThrusters;
    q(pNav, 'thrusterText').textContent =
      snap.thrusterPortStbd === 0
        ? 'IDLE'
        : `${snap.thrusterPortStbd < 0 ? 'PORT' : 'STBD'} ${Math.round(Math.abs(snap.thrusterPortStbd) * 100)}%`;

    // Telegraph & Propulsion
    const tl = telegraphLabel(snap.telegraphOrder);
    q(pProp, 'eotActive').textContent = tl.short;
    for (const [ord, b] of eotBtns) b.classList.toggle('is-active', ord === snap.telegraphOrder);
    q(pProp, 'rpm').textContent = `${Math.round(snap.actualRpm)} / ${Math.round(snap.maxRpm)}`;
    q(pProp, 'thrust').textContent = `${Math.round(snap.thrustPct)}%`;
    q(pProp, 'thrustBar').style.width = `${Math.min(100, Math.abs(snap.thrustPct))}%`;

    const ps = snap.propulsionState;
    const propGrid = q(pProp, 'propGrid');
    const propActions = q(pProp, 'propActions');
    if (snap.propulsion === 'nuclear-pwr') {
      q(pProp, 'propTitle').textContent = 'Nuclear PWR Plant';
      propGrid.innerHTML = `
        <div class="ns-kv"><span class="k">Reactor</span><span class="v ns-mono ns-cyan">${num(ps.reactorThermalMw, 0)} MWt (${num(ps.reactorPowerPct, 0)}%)</span></div>
        <div class="ns-kv"><span class="k">Coolant</span><span class="v ns-mono">${num(ps.coolantTempC, 0)} °C</span></div>
        <div class="ns-kv"><span class="k">SG Press</span><span class="v ns-mono">${num(ps.steamGenPressureBar, 1)} bar</span></div>
        <div class="ns-kv"><span class="k">Range</span><span class="v ns-mono ns-green">UNLIMITED</span></div>
      `;
      propActions.innerHTML = '';
      const scramBtn = document.createElement('button');
      scramBtn.type = 'button';
      scramBtn.className = ps.scrammed ? 'ns-sm-btn is-on' : 'ns-sm-btn is-danger';
      scramBtn.textContent = ps.scrammed ? 'Restart Reactor' : 'SCRAM Reactor';
      scramBtn.addEventListener('click', () => callbacks.onReactorScramToggle?.());
      propActions.appendChild(scramBtn);
    } else if (snap.propulsion === 'steam-coal' || snap.propulsion === 'steam-oil') {
      q(pProp, 'propTitle').textContent = snap.propulsion === 'steam-coal' ? 'Coal-Fired Steam Plant' : 'Oil-Fired Steam Plant';
      const psi = ps.boilerPressurePsi ?? (ps.boilerPressureBar !== undefined ? ps.boilerPressureBar * 14.5038 : undefined);
      propGrid.innerHTML = `
        <div class="ns-kv"><span class="k">Boiler</span><span class="v ns-mono ns-amber">${num(ps.boilerPressureBar, 1)} bar / ${num(psi, 0)} psi</span></div>
        <div class="ns-kv"><span class="k">Steam Dem</span><span class="v ns-mono">${num(ps.steamDemandPct, 0)}%</span></div>
        <div class="ns-kv"><span class="k">Fuel</span><span class="v ns-mono">${num(ps.fuelRemainingTonnes, 0)} t</span></div>
        <div class="ns-kv"><span class="k">Burn</span><span class="v ns-mono">${num(ps.fuelBurnTonnesPerHr, 1)} t/h</span></div>
      `;
      propActions.innerHTML = '';
    } else {
      q(pProp, 'propTitle').textContent =
        snap.propulsion === 'gas-turbine'
          ? 'COGAG Gas Turbine Plant'
          : snap.propulsion === 'diesel-electric'
            ? 'Diesel-Electric Plant'
            : 'Marine Diesel Plant';
      propGrid.innerHTML = `
        <div class="ns-kv"><span class="k">Power</span><span class="v ns-mono ns-cyan">${num(ps.powerPct, 0)}%</span></div>
        <div class="ns-kv"><span class="k">Fuel</span><span class="v ns-mono">${num(ps.fuelRemainingTonnes, 1)} t</span></div>
        <div class="ns-kv"><span class="k">Burn</span><span class="v ns-mono">${num(ps.fuelBurnTonnesPerHr, 2)} t/h</span></div>
        <div class="ns-kv"><span class="k">Range</span><span class="v ns-mono">${num(ps.rangeNm, 0)} nm</span></div>
      `;
      propActions.innerHTML = '';
    }
    q(pProp, 'propNote').textContent = ps.note ?? '';

    // Echo Sounder & Weather
    const bathy = snap.bathymetry;
    q(pEnv, 'depth').textContent = `${num(bathy.waterDepthM, 1)} m (${num(metresToFathoms(bathy.waterDepthM), 1)} fm)`;
    q(pEnv, 'ukc').textContent = `${num(bathy.ukcM, 1)} m`;
    q(pEnv, 'seabed').textContent = bathy.seabedType || '—';
    q(pEnv, 'region').textContent = bathy.regionName || '—';

    const alarmSlot = q(pEnv, 'alarmSlot');
    if (bathy.crushDepthAlarm) {
      alarmSlot.innerHTML = '<span class="ns-alarm-badge is-crit">CRUSH DEPTH</span>';
    } else if (bathy.groundingAlarm) {
      alarmSlot.innerHTML = '<span class="ns-alarm-badge is-crit">GROUNDING</span>';
    } else if (bathy.shoalingAlarm) {
      alarmSlot.innerHTML = '<span class="ns-alarm-badge is-warn">SHOALING</span>';
    } else {
      alarmSlot.innerHTML = '';
    }

    const w = snap.weather;
    q(pEnv, 'twind').textContent = `${num(w.trueWindKt, 0)} kt @ ${formatHeading(w.trueWindDirDeg)}`;
    q(pEnv, 'awind').textContent = `${num(w.apparentWindKt, 0)} kt @ ${formatHeading(w.apparentWindDirDeg)}`;
    q(pEnv, 'bft').textContent = `Bft ${w.beaufort}`;
    q(pEnv, 'waves').textContent = `${num(w.waveHeightM, 1)} m / ${num(w.wavePeriodS, 0)} s`;
    q(pEnv, 'baro').textContent = `${num(w.pressureHpa, 0)} hPa`;
    q(pEnv, 'vis').textContent = `${num(w.visibilityNm, 1)} nm`;
    q(pEnv, 'inclin').textContent = `${num(w.rollDeg, 1)}° / ${num(w.pitchDeg, 1)}°`;

    // Radar PPI
    currentRange = snap.radar.rangeNm;
    radarRangeBtn.textContent = `${currentRange} nm`;
    const contactsGroup = q<SVGGElement>(pRadar, 'radarContacts');
    let visibleCount = 0;
    const parts: string[] = [];
    for (const c of snap.radar.contacts) {
      const p = projectRadarBlip(c.bearingDeg, c.rangeNm, currentRange, 54, 60, snap.headingDeg);
      if (!p.inRange) continue;
      visibleCount++;
      const color =
        c.kind === 'iceberg'
          ? '#6ee7ff'
          : c.kind === 'waypoint'
            ? '#ffe76b'
            : c.kind === 'port'
              ? '#c084fc'
              : c.kind === 'hazard'
                ? '#f85149'
                : '#4ade80';
      const cls = c.kind === 'iceberg' ? ' class="ns-ice-blip"' : '';
      const r = c.kind === 'iceberg' || c.kind === 'waypoint' ? 2.8 : 2.1;
      parts.push(`<circle${cls} cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="${color}"><title>${escapeHtml(c.label || c.id)} (${num(c.rangeNm, 1)} nm)</title></circle>`);
    }
    contactsGroup.innerHTML = parts.join('');
    q(pRadar, 'radarSummary').textContent = `${visibleCount} contact${visibleCount === 1 ? '' : 's'} in ${currentRange} nm`;

    // Autopilot & Submarine
    const ap = snap.autopilot;
    q(pAp, 'hdgHoldBtn').classList.toggle('is-on', ap.headingHold);
    q(pAp, 'spdHoldBtn').classList.toggle('is-on', ap.speedHold);
    q(pAp, 'anchorBtn').classList.toggle('is-on', ap.anchored);
    q(pAp, 'wpPickBtn').classList.toggle('is-on', Boolean(ap.clickToSetWaypoint));
    q(pAp, 'apHdg').textContent = formatHeading(ap.targetHeadingDeg);
    q(pAp, 'apSpd').textContent = `${num(ap.targetSpeedKt, 1)} kt`;
    q(pAp, 'wpName').textContent = ap.routeActive ? (ap.waypointName || 'Active WP') : 'None';
    q(pAp, 'wpEta').textContent = ap.routeActive
      ? `${num(ap.waypointDistNm, 1)} nm / ${formatEta(ap.etaHours)}`
      : '—';
    q(pAp, 'wpXte').textContent = ap.routeActive && ap.xteNm !== undefined ? `${num(ap.xteNm, 2)} nm` : '—';

    const subBlock = q(pAp, 'subBlock');
    subBlock.hidden = !snap.isSubmarine;
    if (snap.isSubmarine && snap.submarine) {
      q(pAp, 'subDepth').textContent = `${num(snap.submarine.depthM, 0)} m / ${num(snap.submarine.targetDepthM, 0)} m`;
      q(pAp, 'subDepthHoldBtn').classList.toggle('is-on', Boolean(ap.depthHold));
      subSlider.max = String(Math.max(300, Math.round(snap.submarine.crushDepthM)));
      subSlider.value = String(Math.round(snap.submarine.targetDepthM));
      q(pAp, 'subBallast').textContent = `${num(snap.submarine.ballastPct, 0)}%`;
      q(pAp, 'subPlanes').textContent = `${num(snap.submarine.divePlanesDeg, 1)}°`;
    }
  }

  function destroy(): void {
    window.removeEventListener('keydown', onKeyDown);
    toggleBtn.remove();
    root.remove();
  }

  return {
    update,
    setVisible,
    isVisible: () => visible,
    destroy,
  };
}

