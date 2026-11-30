/** Map AIS ship types and names to low-poly GLB models. No trademark logos. */

export type ShipModelId =
  | 'container-cosco'
  | 'container-maersk'
  | 'lpg'
  | 'tanker'
  | 'fishing'
  | 'cargo'
  | 'harbour-tug'
  | 'ocean-tug'
  | 'pilot'
  | 'ferry'
  | 'laker'
  | 'icebreaker'
  | 'research'
  | 'cruise'
  | 'sailboat'
  | 'titanic'
  | 'america'
  | 'lusitania'
  | 'queen-mary'
  | 'qe2'
  | 'qm2'
  | 'carrier'
  | 'burke'
  | 'ticonderoga'
  | 'iowa'
  | 'wasp'
  | 'warship';

export const SHIP_MODELS: Record<ShipModelId, { file: string; label: string }> = {
  'container-cosco': { file: '/models/container-cosco.glb', label: 'Container (COSCO-style colours, no logo)' },
  'container-maersk': { file: '/models/container-maersk.glb', label: 'Container (Maersk-style colours, no logo)' },
  lpg: { file: '/models/lpg.glb', label: 'LPG carrier' },
  tanker: { file: '/models/tanker.glb', label: 'Oil tanker' },
  fishing: { file: '/models/fishing.glb', label: 'Fishing vessel' },
  cargo: { file: '/models/cargo.glb', label: 'Generic cargo' },
  'harbour-tug': { file: '/models/harbour-tug.glb', label: 'Harbour tug (placeholder)' },
  'ocean-tug': { file: '/models/ocean-tug.glb', label: 'Ocean tug (placeholder)' },
  pilot: { file: '/models/pilot.glb', label: 'Pilot boat (placeholder)' },
  ferry: { file: '/models/ferry.glb', label: 'Ferry (placeholder)' },
  laker: { file: '/models/laker.glb', label: 'Great Lakes laker (placeholder)' },
  icebreaker: { file: '/models/icebreaker.glb', label: 'Icebreaker (placeholder)' },
  research: { file: '/models/research.glb', label: 'Research vessel (placeholder)' },
  cruise: { file: '/models/cruise.glb', label: 'Cruise ship (placeholder)' },
  sailboat: { file: '/models/sailboat.glb', label: 'Sailboat (placeholder)' },
  titanic: { file: '/models/titanic.glb', label: 'Four-funnel liner placeholder (heritage)' },
  america: { file: '/models/america.glb', label: 'Two-funnel liner placeholder (heritage)' },
  lusitania: { file: '/models/lusitania.glb', label: 'Four-funnel Cunard placeholder (heritage)' },
  'queen-mary': { file: '/models/queen-mary.glb', label: 'Three-funnel liner placeholder (heritage)' },
  qe2: { file: '/models/qe2.glb', label: 'QE2-style liner placeholder (heritage)' },
  qm2: { file: '/models/qm2.glb', label: 'QM2-style liner placeholder (heritage)' },
  carrier: { file: '/models/carrier.glb', label: 'Aircraft carrier placeholder' },
  burke: { file: '/models/burke.glb', label: 'Destroyer placeholder' },
  ticonderoga: { file: '/models/ticonderoga.glb', label: 'Cruiser placeholder' },
  iowa: { file: '/models/iowa.glb', label: 'Battleship placeholder (heritage)' },
  wasp: { file: '/models/wasp.glb', label: 'Amphibious ship placeholder' },
  warship: { file: '/models/warship.glb', label: 'Generic warship (AIS type 35)' },
};

const BOX = /\b(CONTAINER|CONTAINERSCHIP|BOXSHIP)\b/;

/** ITU / AIS ship type, then a few name hints. Type 35 is always the generic warship. */
export function modelForAis(type: number | null | undefined, name?: string): ShipModelId {
  const n = (name || '').toUpperCase();
  if (type === 35) return 'warship';
  if (/\bTITANIC\b/.test(n)) return 'titanic';
  if (/\bLUSITANIA\b/.test(n)) return 'lusitania';
  if (/\bQUEEN\s*MARY\s*2\b|\bQM2\b/.test(n)) return 'qm2';
  if (/\bQUEEN\s*ELIZABETH\s*2\b|\bQE2\b/.test(n)) return 'qe2';
  if (/\bQUEEN\s*MARY\b/.test(n)) return 'queen-mary';
  if (/\bSS\s*AMERICA\b|\bAMERICAN\s*STAR\b/.test(n)) return 'america';
  if (/\b(NIMITZ|FORD-CLASS|AIRCRAFT\s*CARRIER)\b/.test(n)) return 'carrier';
  if (/\b(ARLEIGH\s*BURKE|BURKE)\b/.test(n)) return 'burke';
  if (/\bTICONDEROGA\b/.test(n)) return 'ticonderoga';
  if (/\b(IOWA|MISSOURI)\b/.test(n)) return 'iowa';
  if (/\bWASP\b/.test(n)) return 'wasp';
  if (type === 36 || /\b(SAILBOAT|YACHT|SLOOP)\b/.test(n)) return 'sailboat';
  if (type != null && type >= 30 && type < 40) return 'fishing';
  if (type === 84 || /\b(LPG|LNG|GAS\s*CARRIER|VLGC)\b/.test(n)) return 'lpg';
  if (type != null && type >= 80 && type < 90) return 'tanker';
  if (type === 50 || /\bPILOT\b/.test(n)) return 'pilot';
  if (type === 52 || /\bTUG\b/.test(n)) return /\bOCEAN\b/.test(n) ? 'ocean-tug' : 'harbour-tug';
  if (/\bICEBREAKER\b/.test(n)) return 'icebreaker';
  if (/\b(LAKER|GREAT\s*LAKES)\b/.test(n)) return 'laker';
  if (/\bRESEARCH\b/.test(n)) return 'research';
  if (/\bCRUISE\b/.test(n)) return 'cruise';
  if (/\bFERRY\b/.test(n) || (type != null && type >= 60 && type < 70)) return 'ferry';
  if (/\bMAERSK\b/.test(n)) return 'container-maersk';
  if (/\bCOSCO\b/.test(n)) return 'container-cosco';
  if (/\b(EVERGREEN|MSC|HMM|HAPAG|CMA\s*CGM)\b/.test(n)) return 'container-cosco';
  if (BOX.test(n)) return 'container-cosco';
  if (type != null && type >= 70 && type < 80 && BOX.test(n)) return 'container-cosco';
  return 'cargo';
}

export function modelUrl(id: ShipModelId): string {
  return SHIP_MODELS[id].file;
}
