import { GAMEPAD_BINDINGS } from './gamepadHelm.ts';

export type NavalGuideTabId = 'controls' | 'fleet' | 'glossary' | 'charts' | 'storms';

export interface NavalGuideGlossaryEntry {
  readonly term: string;
  readonly definition: string;
  readonly category: 'navigation' | 'hull' | 'propulsion' | 'weather' | 'submarine' | 'rules';
}

export interface NavalGuideSection {
  readonly id: NavalGuideTabId;
  readonly title: string;
  readonly summary: string;
}

export const NAVAL_GUIDE_SECTIONS: readonly NavalGuideSection[] = [
  { id: 'controls', title: 'Helm & Controls', summary: 'Setting a destination & following a track via the Nav Chart Plotter (N), keyboard helm shortcuts, and full Xbox / PlayStation / 8BitDo game controller bindings.' },
  { id: 'fleet', title: 'Fleet & Propulsion', summary: 'All 8 vessel classes and how steam, diesel, gas-turbine, nuclear PWR, and submarine diving behave.' },
  { id: 'glossary', title: 'Naval Terminology', summary: '36 essential nautical terms from UKC and Squat to COLREGs and Crush Depth.' },
  { id: 'charts', title: 'Harbour Charts & Buoyage', summary: 'OpenSeaMap seamarks, GEBCO/NOAA bathymetry, IALA Region A vs B, and COLREGs lights.' },
  { id: 'storms', title: 'Historic Storm Survival', summary: 'Seamanship tactics for all 7 storm and trial scenarios.' },
] as const;

export const KEYBOARD_BINDINGS: readonly { readonly keys: string; readonly action: string }[] = [
  { keys: 'D / Shift+D', action: 'Open or hide the Bridge Helm HUD (Drive Mode)' },
  { keys: 'W / S or ↑ / ↓', action: 'Step Engine Order Telegraph ahead / astern' },
  { keys: 'A / D or ← / →', action: 'Apply Port / Starboard rudder helm' },
  { keys: 'Q / E', action: 'Port / Starboard bow & stern thrusters (harbour manoeuvring)' },
  { keys: 'X', action: 'Emergency All Stop + Rudder Amidships (0°)' },
  { keys: 'R / F', action: 'Submarine Dive deeper / Surface shallower' },
  { keys: 'P', action: 'Submarine toggle Periscope Depth (18 m) / Surface (0 m)' },
  { keys: 'C', action: 'Cycle Camera Mode (Follow → Bridge → Chart → Free Globe)' },
  { keys: 'N', action: 'Open / Close the ECDIS Nav Chart Plotter pop-up (set destination & plot tracks)' },
  { keys: 'H or ?', action: 'Open / Close this Naval Help Guide' },
  { keys: 'Esc', action: 'Close open modal or guide overlay' },
] as const;

export const FLEET_GUIDE_CARDS: readonly {
  readonly className: string;
  readonly examples: string;
  readonly propulsion: string;
  readonly handling: string;
}[] = [
  {
    className: 'Small Boats',
    examples: 'Harbour Launch, Pilot Boat, Offshore Cruiser',
    propulsion: 'Marine Diesel / Twin Outboards',
    handling: 'Instant throttle response, tight turning circle, shallow draft (< 2 m), high leeway in crosswinds.',
  },
  {
    className: 'Tugboats',
    examples: 'ASD Harbour Tug (Azimuth Stern Drive)',
    propulsion: 'Twin Marine Diesel + 360° Thrusters',
    handling: 'High bollard pull, extreme low-speed agility, strong lateral thrusters for tight harbour berthing.',
  },
  {
    className: 'Lake Freighters',
    examples: 'SS Edmund Fitzgerald, 1,000-ft Great Lakes Laker',
    propulsion: 'Oil-Fired Steam Turbine / Twin Medium-Speed Diesel',
    handling: 'Long, narrow Seawaymax hull with heavy momentum, slow stopping distance, and pronounced shallow-water squat in rivers and Whitefish Bay.',
  },
  {
    className: 'RMS Titanic',
    examples: 'Olympic-Class Royal Mail Steamer (1912)',
    propulsion: 'Coal-Fired Scotch Boilers + Twin Reciprocating + Center Low-Pressure Parsons Turbine',
    handling: 'Authentic historical quirk: the center turbine only drives AHEAD — going Full Astern stops the center screw and reverses only the wing propellers, reducing rudder wash and slowing turns.',
  },
  {
    className: 'Cunard Liners',
    examples: 'RMS Queen Mary 2, RMS Lusitania',
    propulsion: 'Diesel-Electric + Gas Turbine Azipods (QM2) / Coal-Fired Steam Turbines (Lusitania)',
    handling: 'QM2 combines 30 kt ocean-crossing speed with azipod & triple bow-thruster precision; Lusitania requires long boiler-pressure anticipation.',
  },
  {
    className: 'Warships',
    examples: 'Arleigh Burke-Class DDG, HMCS Halifax-Class Frigate',
    propulsion: 'COGAG Gas Turbines (LM2500) / CODOG',
    handling: 'Rapid gas-turbine spool-up, 30+ kt flank speed, crisp twin-rudder high-speed turns with noticeable outward heel.',
  },
  {
    className: 'Nuclear Aircraft Carriers',
    examples: 'USS Gerald R. Ford (CVN-78)',
    propulsion: 'Twin A1B Nuclear Pressurized Water Reactors (PWR)',
    handling: '100,000-tonne displacement with unlimited range, immense thermal power reserve, wide turning radius, and a Reactor SCRAM/Restart safety control.',
  },
  {
    className: 'Submarines',
    examples: 'Virginia-Class SSN, Ohio-Class SSBN',
    propulsion: 'Nuclear PWR + Pump-Jet / Skewed Screw + Main Ballast Tanks & Hydroplanes',
    handling: '3D depth control via ballast tanks and bow/stern dive planes. Stay above Test Depth (240–300 m) and well clear of Crush Depth; use 18 m for Periscope Depth.',
  },
] as const;

export const NAVAL_GLOSSARY: readonly NavalGuideGlossaryEntry[] = [
  { term: 'Port', definition: 'Left side of the vessel when facing forward (red navigation light at night).', category: 'hull' },
  { term: 'Starboard', definition: 'Right side of the vessel when facing forward (green navigation light at night).', category: 'hull' },
  { term: 'Bow', definition: 'The forward-most part of the hull.', category: 'hull' },
  { term: 'Stern', definition: 'The aft-most (rear) part of the hull.', category: 'hull' },
  { term: 'Amidships', definition: 'The middle section of the ship, or rudder centered at 0°.', category: 'hull' },
  { term: 'Beam', definition: 'Maximum width of the vessel’s hull.', category: 'hull' },
  { term: 'Draft (Draught)', definition: 'Vertical distance from the waterline down to the lowest point of the keel.', category: 'hull' },
  { term: 'Freeboard', definition: 'Vertical distance from the waterline up to the main weather deck.', category: 'hull' },
  { term: 'Under-Keel Clearance (UKC)', definition: 'Water depth minus vessel draft (and squat). Falling to 0 m means grounding.', category: 'navigation' },
  { term: 'Knot (kt)', definition: 'Speed of one nautical mile per hour (1.852 km/h or 0.5144 m/s).', category: 'navigation' },
  { term: 'Nautical Mile (nm)', definition: '1,852 metres — one minute of arc of latitude on the Earth.', category: 'navigation' },
  { term: 'Fathom (fm)', definition: 'Traditional nautical depth unit equal to 6 feet or 1.8288 metres.', category: 'navigation' },
  { term: 'Heading (HDG)', definition: 'True compass direction the bow is pointing (000°–359°).', category: 'navigation' },
  { term: 'Course Over Ground (COG)', definition: 'Actual direction of travel across the seabed after wind leeway and current.', category: 'navigation' },
  { term: 'Speed Through Water (STW)', definition: 'Vessel speed measured relative to the surrounding water.', category: 'navigation' },
  { term: 'Speed Over Ground (SOG)', definition: 'Vessel speed relative to the Earth’s surface (GPS speed).', category: 'navigation' },
  { term: 'Leeway', definition: 'Sideways drift caused by wind pushing on the hull and superstructure.', category: 'weather' },
  { term: 'Rate of Turn (ROT)', definition: 'Angular turning speed of the ship in degrees per minute (°/min).', category: 'navigation' },
  { term: 'Squat', definition: 'Hydrodynamic sinkage and trim change in shallow water that reduces UKC as speed increases.', category: 'hull' },
  { term: 'Beaufort Scale', definition: 'Empirical scale from Force 0 (Calm) to Force 12 (Hurricane, ≥64 kt) linking wind speed to sea state.', category: 'weather' },
  { term: 'Rhumb Line', definition: 'A line of constant compass bearing; straight on a Mercator chart, slightly longer than a Great Circle.', category: 'navigation' },
  { term: 'Great Circle', definition: 'The shortest distance between two points on a sphere; heading continuously changes across longitudes.', category: 'navigation' },
  { term: 'Cross-Track Error (XTE)', definition: 'Perpendicular distance in nautical miles left or right of the planned waypoint leg.', category: 'navigation' },
  { term: 'Engine Order Telegraph (EOT)', definition: 'Bridge-to-engine-room order ladder from Full Astern through Stop to Flank Ahead.', category: 'propulsion' },
  { term: 'COLREGs', definition: 'International Regulations for Preventing Collisions at Sea — right-of-way, lights, and sound signals.', category: 'rules' },
  { term: 'Periscope Depth', definition: 'Shallow submerged depth (~18 m) allowing periscope, radar mast, and snorkel use while hidden.', category: 'submarine' },
  { term: 'Test Depth', definition: 'Maximum certified routine operating depth for a submarine’s pressure hull.', category: 'submarine' },
  { term: 'Crush Depth', definition: 'Structural failure depth where hydrostatic pressure collapses the pressure hull.', category: 'submarine' },
  { term: 'Heave / Pitch / Roll', definition: 'Three seakeeping motions: vertical bounce (heave), bow-up/down (pitch), and side-to-side heel (roll).', category: 'weather' },
  { term: 'Broaching', definition: 'Sudden involuntary yaw into a wave trough in following seas, risking capsize.', category: 'weather' },
  { term: 'Synchronous Rolling', definition: 'Dangerous resonant rolling when wave encounter period matches the ship’s natural roll period.', category: 'weather' },
  { term: 'Deadweight Tonnage (DWT)', definition: 'Total weight of cargo, fuel, ballast, crew, and stores a ship can safely carry.', category: 'hull' },
  { term: 'Bollard Pull', definition: 'Static towing force a tugboat can exert at zero speed, measured in tonnes-force.', category: 'propulsion' },
  { term: 'Azipod', definition: 'Steerable 360° electric propulsion pod mounted beneath the stern, eliminating conventional rudders.', category: 'propulsion' },
  { term: 'Cavitation', definition: 'Formation and collapse of vapour bubbles on fast-spinning propeller blades, causing noise and thrust loss.', category: 'propulsion' },
  { term: 'SCRAM', definition: 'Emergency rapid insertion of control rods to shut down a nuclear reactor immediately.', category: 'propulsion' },
] as const;

export const STORM_SURVIVAL_GUIDES: readonly {
  readonly scenario: string;
  readonly region: string;
  readonly advice: string;
}[] = [
  {
    scenario: 'Gale of November 1975 (SS Edmund Fitzgerald)',
    region: 'Lake Superior / Whitefish Bay',
    advice: 'Reduce speed early to limit shallow-water squat over Six Fathom Shoal and Caribou Island. Watch for steep, short-period freshwater wave trains ("Three Sisters") and keep 30–40° bow angle into the seas to protect deck hatches.',
  },
  {
    scenario: 'RMS Titanic Icefield (April 1912)',
    region: 'Grand Banks, North Atlantic',
    advice: 'Blinking cyan radar blips mark bergs in calm, moonless visibility. Cut speed well before entering the icefield: Titanic’s non-reversing center turbine means Full Astern actually reduces rudder authority compared to hard-over helm at moderate speed.',
  },
  {
    scenario: 'The Perfect Storm (October 1991)',
    region: 'Northwest Atlantic / Sable Island',
    advice: 'In 10–15 m confused swells from the hurricane-nor’easter merger, heave-to at Slow/Half Ahead with the bow 30–45° off the dominant wave train. Avoid beam seas and monitor roll angle on the inclinometer.',
  },
  {
    scenario: 'Typhoon Cobra (December 1944)',
    region: 'Philippine Sea',
    advice: 'Avoid the dangerous right-front semicircle of the typhoon track. If roll angles climb past 25°, alter course 20–30° immediately to break synchronous rolling, especially on light-ballast destroyers.',
  },
  {
    scenario: 'Great Storm of 1913 ("White Hurricane")',
    region: 'Lake Huron',
    advice: 'Sustained 60+ kt backing winds build steep lee-shore breakers. Keep generous sea room off the Ontario shore, monitor barometric pressure drops, and use Heading Hold only when hand-steering isn’t required to meet crests.',
  },
  {
    scenario: 'Queen Mary 2 North Atlantic Winter Gale',
    region: 'North Atlantic Track',
    advice: 'Use QM2’s deep ocean-liner bow and reserve speed to maintain steerageway without slamming the forefoot. Ease from 28 kt down to 16–20 kt if pitch exceeds 6°.',
  },
  {
    scenario: 'Calm Harbour Trials',
    region: 'World Ports & Sea Trials',
    advice: 'Ideal for practicing berthing, turning circles, bow/stern thrusters (LB/RB or Q/E), autopilot waypoint routes, and submarine ballast dives before entering heavy weather.',
  },
] as const;

let activeGuide: {
  backdrop: HTMLElement;
  open: (tab?: NavalGuideTabId) => void;
  close: () => void;
  isOpen: () => boolean;
} | null = null;

function esc(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderTabBody(tab: NavalGuideTabId, filterText: string): string {
  if (tab === 'controls') {
    const kbRows = KEYBOARD_BINDINGS.map(
      (k) => `<tr><td class="ns-mono ns-cyan">${esc(k.keys)}</td><td>${esc(k.action)}</td></tr>`,
    ).join('');
    const gpRows = GAMEPAD_BINDINGS.map(
      (b) =>
        `<tr><td><strong>${esc(b.input)}</strong></td><td class="ns-mono">${esc(b.xbox)}</td><td class="ns-mono">${esc(b.playstation)}</td><td>${esc(b.action)}${b.submarineNote ? `<br/><span class="ns-amber">Submarine: ${esc(b.submarineNote)}</span>` : ''}</td></tr>`,
    ).join('');
    return `
      <h3>Setting a Destination &amp; Following a Track (All Boats)</h3>
      <div class="ns-guide-cards">
        <div class="ns-guide-card">
          <strong>Option 1: ECDIS Nav Chart Plotter (N key or 🗺️ Nav Chart)</strong>
          1. Press <strong>N</strong> (or click <strong>🗺️ Nav Chart</strong> in the Bridge HUD) to open the 2D nautical chart.<br/>
          2. Pick any of the 20 world harbours in <em>Plot to Harbour</em> and click <strong>Set Destination</strong>, or click directly on open water / harbour diamonds on the OpenSeaMap chart to plot multi-leg waypoints.<br/>
          3. Check the Route Legs table for true bearings, distances, seabed depths (shoal/land warnings), and leg ETAs, adjust your cruise speed slider, and click <strong>▶ Engage Route &amp; Speed</strong> — your vessel will steer leg-by-leg automatically.
        </div>
        <div class="ns-guide-card">
          <strong>Option 2: Quick Globe Click-to-Plot &amp; Autopilot Holds</strong>
          1. Switch to <strong>Chart</strong> or <strong>Free</strong> camera (<strong>C</strong> key) and click <strong>Set Waypoint</strong> in the Autopilot panel, then click the water on the 3D globe to drop waypoints.<br/>
          2. Use <strong>HDG HOLD</strong> to hold a compass course, <strong>SPD HOLD</strong> to hold target knots (adjusting the Engine Order Telegraph automatically), and <strong>DEPTH HOLD</strong> on submarines to hold ordered depth or Periscope Depth (18 m).
        </div>
      </div>
      <h3>Game Controller (Xbox / PlayStation / 8BitDo / Standard)</h3>
      <p>Plug in or pair any standard controller and press any button to activate. The HUD pill turns green (<strong>🎮 Controller Ready</strong>) automatically.</p>
      <table class="ns-guide-table">
        <thead><tr><th>Control</th><th>Xbox</th><th>PlayStation</th><th>Bridge Function</th></tr></thead>
        <tbody>${gpRows}</tbody>
      </table>
      <h3>Keyboard Helm Shortcuts</h3>
      <table class="ns-guide-table">
        <thead><tr><th>Key</th><th>Function</th></tr></thead>
        <tbody>${kbRows}</tbody>
      </table>
    `;
  }

  if (tab === 'fleet') {
    const cards = FLEET_GUIDE_CARDS.map(
      (c) => `
        <div class="ns-guide-card">
          <strong>${esc(c.className)}</strong>
          <div style="font-size:0.78rem;color:#7ee3f2;margin-bottom:0.25rem">${esc(c.examples)}</div>
          <div style="font-size:0.78rem;color:#e3b341;margin-bottom:0.3rem">Propulsion: ${esc(c.propulsion)}</div>
          <div style="font-size:0.8rem;color:#d1e1ed">${esc(c.handling)}</div>
        </div>`,
    ).join('');
    return `
      <h3>All 8 Drivable Vessel Classes &amp; Propulsion Plants</h3>
      <div class="ns-guide-cards">${cards}</div>
    `;
  }

  if (tab === 'glossary') {
    const q = filterText.trim().toLowerCase();
    const filtered = q
      ? NAVAL_GLOSSARY.filter(
          (g) => g.term.toLowerCase().includes(q) || g.definition.toLowerCase().includes(q) || g.category.includes(q),
        )
      : NAVAL_GLOSSARY;
    const items = filtered
      .map(
        (g) => `<div class="ns-glossary-item"><dt>${esc(g.term)}</dt><dd>${esc(g.definition)}</dd></div>`,
      )
      .join('');
    return `
      <h3>Naval Terminology &amp; Seamanship Glossary (${filtered.length} / ${NAVAL_GLOSSARY.length})</h3>
      <div class="ns-glossary-list">${items || '<p>No matching nautical terms.</p>'}</div>
    `;
  }

  if (tab === 'charts') {
    return `
      <h3>Harbour Charts, Bathymetry &amp; Seamarks</h3>
      <div class="ns-guide-cards">
        <div class="ns-guide-card">
          <strong>OpenSeaMap &amp; Bathymetry Layers</strong>
          Enable <em>OpenSeaMap Seamarks</em> for channel buoys, lights, and harbour beacons, and <em>GEBCO / EMODnet / NOAA</em> bathymetry for seabed depth contours. Always cross-check Echo Sounder UKC when entering unfamiliar harbours.
        </div>
        <div class="ns-guide-card">
          <strong>IALA Region B ("Red Right Returning")</strong>
          Used in North America, the Great Lakes, South America, Japan, Korea, and the Philippines. Keep <strong>Red</strong> starboard-hand conical/nun buoys on your right when returning from sea; <strong>Green</strong> port-hand cans on your left.
        </div>
        <div class="ns-guide-card">
          <strong>IALA Region A (Europe, UK, Rest of World)</strong>
          Lateral buoy colours are reversed: keep <strong>Green</strong> buoys on your starboard side and <strong>Red</strong> buoys on your port side when entering harbour from seaward.
        </div>
        <div class="ns-guide-card">
          <strong>Cardinal &amp; Safe-Water Marks</strong>
          Yellow-and-black <em>Cardinal Marks</em> (N/E/S/W) point toward the safest navigable water via double-cone topmarks and clock-face flash groups (3=E, 6+LFl=S, 9=W, continuous=N). Red-and-white vertical stripes mark <em>Safe Water</em> (mid-channel/fairway).
        </div>
        <div class="ns-guide-card">
          <strong>COLREGs Navigation Lights</strong>
          Port sidelight is <strong>Red (112.5°)</strong>, Starboard is <strong>Green (112.5°)</strong>, Stern is <strong>White (135°)</strong>, and Masthead is <strong>White (225°)</strong>. Vessels ≥50 m show two masthead lights (forward lower than aft). Submarines on the surface display a flashing amber beacon.
        </div>
      </div>
    `;
  }

  const stormCards = STORM_SURVIVAL_GUIDES.map(
    (s) => `
      <div class="ns-guide-card">
        <strong>${esc(s.scenario)}</strong>
        <div style="font-size:0.76rem;color:#7ee3f2;margin-bottom:0.25rem">${esc(s.region)}</div>
        <div style="font-size:0.8rem;color:#d1e1ed">${esc(s.advice)}</div>
      </div>`,
  ).join('');
  return `
    <h3>Historic Storm &amp; Sea-Trial Seamanship</h3>
    <p>General heavy-weather rule: maintain just enough speed for rudder control, keep steep waves 30–45° off the bow, watch your inclinometer for resonant rolling, and leave ample sea room off lee shores.</p>
    <div class="ns-guide-cards">${stormCards}</div>
  `;
}

export function mountNavalGuide(): {
  open: (tab?: NavalGuideTabId) => void;
  close: () => void;
  isOpen: () => boolean;
  destroy: () => void;
} {
  if (activeGuide) {
    return {
      open: activeGuide.open,
      close: activeGuide.close,
      isOpen: activeGuide.isOpen,
      destroy: () => {
        activeGuide?.backdrop.remove();
        activeGuide = null;
      },
    };
  }

  let currentTab: NavalGuideTabId = 'controls';
  let searchQuery = '';

  const backdrop = document.createElement('div');
  backdrop.className = 'ns-guide-backdrop';
  backdrop.hidden = true;

  const modal = document.createElement('div');
  modal.className = 'ns-guide-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Nig-Sails Naval Help Guide');

  const header = document.createElement('div');
  header.className = 'ns-guide-header';
  const title = document.createElement('h2');
  title.textContent = '⚓ Nig-Sails — Naval Bridge & Seamanship Guide';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ns-sm-btn';
  closeBtn.textContent = 'Close (Esc)';
  header.append(title, closeBtn);

  const tabBar = document.createElement('div');
  tabBar.className = 'ns-guide-tabs';

  const body = document.createElement('div');
  body.className = 'ns-guide-body';

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'ns-guide-search';
  searchInput.placeholder = 'Search nautical terms (e.g., UKC, squat, COLREGs, crush depth)...';

  const contentSlot = document.createElement('div');
  body.append(searchInput, contentSlot);

  const tabButtons = new Map<NavalGuideTabId, HTMLButtonElement>();
  for (const sec of NAVAL_GUIDE_SECTIONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ns-guide-tab';
    b.textContent = sec.title;
    b.addEventListener('click', () => {
      currentTab = sec.id;
      render();
    });
    tabBar.appendChild(b);
    tabButtons.set(sec.id, b);
  }

  function render(): void {
    for (const [id, b] of tabButtons) b.classList.toggle('is-active', id === currentTab);
    searchInput.hidden = currentTab !== 'glossary';
    contentSlot.innerHTML = renderTabBody(currentTab, searchQuery);
  }

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    if (currentTab === 'glossary') {
      contentSlot.innerHTML = renderTabBody('glossary', searchQuery);
    }
  });

  function open(tab?: NavalGuideTabId): void {
    if (tab) currentTab = tab;
    render();
    backdrop.hidden = false;
  }

  function close(): void {
    backdrop.hidden = true;
  }

  function isOpen(): boolean {
    return !backdrop.hidden;
  }

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  const onKeyDown = (e: KeyboardEvent): void => {
    const t = e.target as HTMLElement | null;
    const inField = Boolean(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'));
    if (e.key === 'Escape' && isOpen()) {
      close();
      return;
    }
    if (inField) return;
    if (e.key === 'h' || e.key === 'H' || e.key === '?') {
      if (isOpen()) close();
      else open();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  modal.append(header, tabBar, body);
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  activeGuide = { backdrop, open, close, isOpen };
  render();

  return {
    open,
    close,
    isOpen,
    destroy: () => {
      window.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
      activeGuide = null;
    },
  };
}

export function openNavalGuide(tab?: NavalGuideTabId): void {
  if (!activeGuide && typeof document !== 'undefined') mountNavalGuide();
  activeGuide?.open(tab);
}

export function closeNavalGuide(): void {
  activeGuide?.close();
}

export function isNavalGuideOpen(): boolean {
  return activeGuide ? activeGuide.isOpen() : false;
}

