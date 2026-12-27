/**
 * Authentic naval & maritime fleet catalog for Nig-Sails.
 * Covers 8 vessel classes (13 vessels): small boats, tugboats, lake freighters,
 * Titanic, Cunard liners, warships, nuclear aircraft carriers, and submarines.
 */

export type VesselClass =
  | 'small-boat'
  | 'tugboat'
  | 'lake-freighter'
  | 'titanic'
  | 'cunard'
  | 'warship'
  | 'aircraft-carrier'
  | 'submarine';

export type PropulsionType =
  | 'steam-coal'
  | 'steam-oil'
  | 'diesel'
  | 'diesel-electric'
  | 'gas-turbine'
  | 'nuclear-pwr';

export type HullStyle =
  | 'launch'
  | 'sloop'
  | 'tug'
  | 'laker'
  | 'titanic'
  | 'qm2'
  | 'lusitania'
  | 'destroyer'
  | 'frigate'
  | 'carrier'
  | 'submarine';

export interface VesselClassInfo {
  id: VesselClass;
  label: string;
  description: string;
}

export const VESSEL_CLASSES: readonly VesselClassInfo[] = [
  { id: 'small-boat', label: 'Small Boats', description: 'Harbour launches and coastal sailing craft with agile handling.' },
  { id: 'tugboat', label: 'Tugboats', description: 'High-bollard-pull Azimuth Stern Drive harbour tugs.' },
  { id: 'lake-freighter', label: 'Lake Freighters', description: 'Great Lakes bulk carriers built for heavy fresh-water swells.' },
  { id: 'titanic', label: 'Titanic', description: 'Olympic-class coal-fired express liner with triple-screw machinery.' },
  { id: 'cunard', label: 'Cunard Ships', description: 'Historic and modern North Atlantic Cunard ocean liners.' },
  { id: 'warship', label: 'Warships', description: 'Gas-turbine guided-missile destroyers and multi-role frigates.' },
  { id: 'aircraft-carrier', label: 'Nuclear Aircraft Carriers', description: 'Supercarriers powered by twin pressurized-water nuclear reactors.' },
  { id: 'submarine', label: 'Submarines', description: 'Nuclear-powered attack and ballistic-missile submarines.' },
] as const;

export interface VesselSpec {
  id: string;
  name: string;
  vesselClass: VesselClass;
  hullStyle: HullStyle;
  /** Optional GLB model id in public/models/ for 3D rendering */
  modelId?: string;
  lengthM: number;
  beamM: number;
  draftM: number;
  displacementT: number;
  propulsionType: PropulsionType;
  powerLabel: string;
  maxSpeedKt: number;
  submergedMaxSpeedKt?: number;
  /** Fraction of ahead thrust available astern (0..1) */
  asternFactor: number;
  /** Authentic Olympic-class quirk: center LP Parsons turbine cannot reverse astern */
  centerTurbineNonReversing?: boolean;
  /** Max steady turn rate in deg/s at service speed */
  turnRateDegPerSec: number;
  rudderMaxDeg: number;
  /** Lateral bow thruster force in kN (0 if none) */
  bowThrusterKn: number;
  /** Lateral stern thruster / azimuth pod force in kN (0 if none) */
  sternThrusterKn: number;
  shaftCount: number;
  maxRpm: number;
  isSubmarine: boolean;
  periscopeDepthM?: number;
  testDepthM?: number;
  crushDepthM?: number;
  /** Fuel capacity in metric tonnes (Infinity for nuclear) */
  fuelCapacityT: number;
  /** Fuel burn at full power in metric tonnes/hour (0 for nuclear) */
  burnRateAtFullTPerHr: number;
  /** Rated thermal output in MWt for nuclear PWR vessels */
  reactorMaxMwt?: number;
  /** Working boiler pressure in bar for steam vessels */
  boilerMaxBar?: number;
  summary: string;
  historicalNote: string;
}

export const VESSELS: readonly VesselSpec[] = [
  // 1. Small Boats
  {
    id: 'harbour-launch',
    name: 'Harbour Launch',
    vesselClass: 'small-boat',
    hullStyle: 'launch',
    modelId: 'pilot',
    lengthM: 12.0,
    beamM: 3.8,
    draftM: 1.1,
    displacementT: 12,
    propulsionType: 'diesel',
    powerLabel: 'Twin 260 hp marine diesels',
    maxSpeedKt: 18.0,
    asternFactor: 0.72,
    turnRateDegPerSec: 11.5,
    rudderMaxDeg: 38,
    bowThrusterKn: 6,
    sternThrusterKn: 0,
    shaftCount: 2,
    maxRpm: 2400,
    isSubmarine: false,
    fuelCapacityT: 1.2,
    burnRateAtFullTPerHr: 0.085,
    summary: '12 m nimble diesel harbour pilot & utility launch with crisp twin-screw handling.',
    historicalNote: 'Modeled on modern North Atlantic pilot launches built for rough harbour approaches and quick boarding runs.',
  },
  {
    id: 'coastal-sloop',
    name: 'Coastal Sloop',
    vesselClass: 'small-boat',
    hullStyle: 'sloop',
    modelId: 'sailboat',
    lengthM: 13.0,
    beamM: 4.0,
    draftM: 2.0,
    displacementT: 10.5,
    propulsionType: 'diesel',
    powerLabel: '55 hp auxiliary diesel (sail-assisted)',
    maxSpeedKt: 8.5,
    asternFactor: 0.6,
    turnRateDegPerSec: 9.0,
    rudderMaxDeg: 40,
    bowThrusterKn: 3,
    sternThrusterKn: 0,
    shaftCount: 1,
    maxRpm: 3000,
    isSubmarine: false,
    fuelCapacityT: 0.32,
    burnRateAtFullTPerHr: 0.008,
    summary: '13 m fin-keel coastal sloop under auxiliary diesel with deep rudder bite and tender roll.',
    historicalNote: 'Classic offshore cruising sloop proportioning: modest hull speed under power with long-range fuel economy.',
  },

  // 2. Tugboats
  {
    id: 'asd-tug',
    name: 'ASD Harbour Tug',
    vesselClass: 'tugboat',
    hullStyle: 'tug',
    modelId: 'harbour-tug',
    lengthM: 32.0,
    beamM: 12.2,
    draftM: 5.4,
    displacementT: 780,
    propulsionType: 'diesel',
    powerLabel: 'Twin 3,350 hp diesels + 360° Z-drive ASD thrusters (85 t bollard pull)',
    maxSpeedKt: 13.5,
    asternFactor: 0.95,
    turnRateDegPerSec: 12.0,
    rudderMaxDeg: 45,
    bowThrusterKn: 140,
    sternThrusterKn: 260,
    shaftCount: 2,
    maxRpm: 1000,
    isSubmarine: false,
    fuelCapacityT: 185,
    burnRateAtFullTPerHr: 1.05,
    summary: '32 m Azimuth Stern Drive harbour tug with 85 t bollard pull and extreme pivot rate.',
    historicalNote: 'ASD tugs vector full thrust through 360° rotatable Kort nozzles, enabling near-instant pivoting and ship-assist escort work.',
  },

  // 3. Lake Freighters
  {
    id: 'edmund-fitzgerald',
    name: 'SS Edmund Fitzgerald',
    vesselClass: 'lake-freighter',
    hullStyle: 'laker',
    modelId: 'laker',
    lengthM: 222.2,
    beamM: 22.9,
    draftM: 8.3,
    displacementT: 26000,
    propulsionType: 'steam-oil',
    powerLabel: 'Westinghouse cross-compound steam turbine (7,500 shp), 2 oil-fired boilers',
    maxSpeedKt: 14.0,
    asternFactor: 0.65,
    turnRateDegPerSec: 1.15,
    rudderMaxDeg: 35,
    bowThrusterKn: 90,
    sternThrusterKn: 0,
    shaftCount: 1,
    maxRpm: 105,
    isSubmarine: false,
    fuelCapacityT: 900,
    burnRateAtFullTPerHr: 2.3,
    boilerMaxBar: 32,
    summary: '222.2 m Great Lakes ore carrier (13,632 GRT) with oil-fired steam turbine and long stopping distance.',
    historicalNote: 'Launched in 1958 as the largest ship on the Great Lakes; converted from coal to oil-fired boilers in 1971–72 and lost in the November 10, 1975 Lake Superior gale.',
  },
  {
    id: 'paul-tregurtha',
    name: 'MV Paul R. Tregurtha',
    vesselClass: 'lake-freighter',
    hullStyle: 'laker',
    modelId: 'laker',
    lengthM: 308.9,
    beamM: 32.0,
    draftM: 8.8,
    displacementT: 78000,
    propulsionType: 'diesel',
    powerLabel: 'Twin medium-speed diesels (17,120 bhp), twin controllable-pitch screws',
    maxSpeedKt: 15.0,
    asternFactor: 0.78,
    turnRateDegPerSec: 0.95,
    rudderMaxDeg: 35,
    bowThrusterKn: 165,
    sternThrusterKn: 120,
    shaftCount: 2,
    maxRpm: 120,
    isSubmarine: false,
    fuelCapacityT: 1400,
    burnRateAtFullTPerHr: 3.1,
    summary: '308.9 m (1,013.5 ft) "Queen of the Lakes" super-laker with twin diesels and bow/stern thrusters.',
    historicalNote: 'The longest vessel operating on the Great Lakes, carrying up to 68,000 long tons of taconite or coal through the Poe Lock at Sault Ste. Marie.',
  },

  // 4. Titanic
  {
    id: 'rms-titanic',
    name: 'RMS Titanic',
    vesselClass: 'titanic',
    hullStyle: 'titanic',
    modelId: 'titanic',
    lengthM: 269.1,
    beamM: 28.2,
    draftM: 10.5,
    displacementT: 52310,
    propulsionType: 'steam-coal',
    powerLabel: '2× 4-cyl triple-expansion steam + 1× Parsons LP center turbine (46,000 ihp), 29 Scotch boilers',
    maxSpeedKt: 23.0,
    asternFactor: 0.58,
    centerTurbineNonReversing: true,
    turnRateDegPerSec: 0.82,
    rudderMaxDeg: 35,
    bowThrusterKn: 0,
    sternThrusterKn: 0,
    shaftCount: 3,
    maxRpm: 77,
    isSubmarine: false,
    fuelCapacityT: 6611,
    burnRateAtFullTPerHr: 27.1,
    boilerMaxBar: 14.8,
    summary: '269.1 m White Star liner (46,328 GRT): coal-fired steam, non-reversing center turbine, sluggish rudder.',
    historicalNote: 'Her low-pressure Parsons center turbine was driven by exhaust steam from the wing reciprocating engines and could not run astern—cutting astern power and removing prop-wash directly ahead of the single rudder.',
  },

  // 5. Cunard Ships
  {
    id: 'queen-mary-2',
    name: 'RMS Queen Mary 2',
    vesselClass: 'cunard',
    hullStyle: 'qm2',
    modelId: 'qm2',
    lengthM: 345.0,
    beamM: 41.0,
    draftM: 10.3,
    displacementT: 79287,
    propulsionType: 'diesel-electric',
    powerLabel: '4× Wärtsilä diesels + 2× GE LM2500+ gas turbines (117 MW), 4× Mermaid azimuth pods + 3 bow thrusters',
    maxSpeedKt: 30.0,
    asternFactor: 0.9,
    turnRateDegPerSec: 1.55,
    rudderMaxDeg: 35,
    bowThrusterKn: 420,
    sternThrusterKn: 360,
    shaftCount: 4,
    maxRpm: 165,
    isSubmarine: false,
    fuelCapacityT: 3900,
    burnRateAtFullTPerHr: 18.5,
    summary: '345 m Cunard flagship ocean liner with CODLAG diesel-electric pods, 3 bow thrusters, and 30 kt speed.',
    historicalNote: 'The world’s only true transatlantic ocean liner in regular service, engineered with a heavy North Atlantic bow and four 21.5 MW Mermaid pods (two fixed, two azimuthing).',
  },
  {
    id: 'rms-lusitania',
    name: 'RMS Lusitania',
    vesselClass: 'cunard',
    hullStyle: 'lusitania',
    modelId: 'lusitania',
    lengthM: 239.9,
    beamM: 26.7,
    draftM: 10.2,
    displacementT: 44060,
    propulsionType: 'steam-coal',
    powerLabel: 'Quadruple-screw Parsons direct-drive steam turbines (68,000 shp), 25 Scotch boilers',
    maxSpeedKt: 25.5,
    asternFactor: 0.62,
    turnRateDegPerSec: 1.1,
    rudderMaxDeg: 35,
    bowThrusterKn: 0,
    sternThrusterKn: 0,
    shaftCount: 4,
    maxRpm: 190,
    isSubmarine: false,
    fuelCapacityT: 6000,
    burnRateAtFullTPerHr: 40.0,
    boilerMaxBar: 13.4,
    summary: '239.9 m Blue Riband Cunard express liner with quadruple-screw Parsons steam turbines.',
    historicalNote: 'Entered service in 1907 as the first quadruple-screw turbine superliner, capturing the Blue Riband at over 25 knots while burning nearly 1,000 tonnes of coal per day.',
  },

  // 6. Warships
  {
    id: 'arleigh-burke',
    name: 'USS Arleigh Burke (DDG-51)',
    vesselClass: 'warship',
    hullStyle: 'destroyer',
    modelId: 'burke',
    lengthM: 155.3,
    beamM: 20.1,
    draftM: 9.4,
    displacementT: 9200,
    propulsionType: 'gas-turbine',
    powerLabel: '4× GE LM2500 COGAG gas turbines (100,000 shp), twin CPP shafts & twin rudders',
    maxSpeedKt: 31.0,
    asternFactor: 0.85,
    turnRateDegPerSec: 3.4,
    rudderMaxDeg: 35,
    bowThrusterKn: 0,
    sternThrusterKn: 0,
    shaftCount: 2,
    maxRpm: 168,
    isSubmarine: false,
    fuelCapacityT: 1450,
    burnRateAtFullTPerHr: 19.5,
    summary: '155.3 m Aegis guided-missile destroyer with rapid COGAG gas-turbine spool-up and crisp twin-rudder turns.',
    historicalNote: 'Lead ship of the world’s longest-running destroyer class; four LM2500 aero-derivative gas turbines deliver explosive acceleration and high-speed tactical maneuvering.',
  },
  {
    id: 'hmcs-halifax',
    name: 'HMCS Halifax (FFH-330)',
    vesselClass: 'warship',
    hullStyle: 'frigate',
    modelId: 'warship',
    lengthM: 134.2,
    beamM: 16.5,
    draftM: 7.1,
    displacementT: 4770,
    propulsionType: 'gas-turbine',
    powerLabel: 'CODOG: 2× GE LM2500 gas turbines (47,500 shp) + 1× SEMT Pielstick cruise diesel',
    maxSpeedKt: 29.0,
    asternFactor: 0.82,
    turnRateDegPerSec: 3.8,
    rudderMaxDeg: 35,
    bowThrusterKn: 0,
    sternThrusterKn: 0,
    shaftCount: 2,
    maxRpm: 185,
    isSubmarine: false,
    fuelCapacityT: 620,
    burnRateAtFullTPerHr: 10.2,
    summary: '134.2 m Royal Canadian Navy Halifax-class patrol frigate with agile CODOG propulsion.',
    historicalNote: 'Built in Saint John, NB and homeported in Halifax, NS; designed for North Atlantic anti-submarine warfare and rough-weather endurance.',
  },

  // 7. Nuclear Aircraft Carrier
  {
    id: 'uss-ford',
    name: 'USS Gerald R. Ford (CVN-78)',
    vesselClass: 'aircraft-carrier',
    hullStyle: 'carrier',
    modelId: 'carrier',
    lengthM: 333.0,
    beamM: 78.0,
    draftM: 12.0,
    displacementT: 100000,
    propulsionType: 'nuclear-pwr',
    powerLabel: '2× Bechtel A1B PWR nuclear reactors (700 MWt), 4 shafts (~280,000 shp)',
    maxSpeedKt: 32.0,
    asternFactor: 0.72,
    turnRateDegPerSec: 1.05,
    rudderMaxDeg: 35,
    bowThrusterKn: 0,
    sternThrusterKn: 0,
    shaftCount: 4,
    maxRpm: 195,
    isSubmarine: false,
    fuelCapacityT: Infinity,
    burnRateAtFullTPerHr: 0,
    reactorMaxMwt: 700,
    boilerMaxBar: 68,
    summary: '333 m, 100,000 t nuclear supercarrier with twin A1B reactors, unlimited range, and immense momentum.',
    historicalNote: 'Lead ship of the Ford class; twin A1B pressurized-water reactors deliver virtually unlimited global range at 30+ knots for 25+ years between refuelings.',
  },

  // 8. Submarines
  {
    id: 'virginia-ssn',
    name: 'USS Virginia (SSN-774)',
    vesselClass: 'submarine',
    hullStyle: 'submarine',
    lengthM: 114.9,
    beamM: 10.4,
    draftM: 9.3,
    displacementT: 7900,
    propulsionType: 'nuclear-pwr',
    powerLabel: 'S9G PWR nuclear reactor (210 MWt), shrouded pump-jet propulsor',
    maxSpeedKt: 25.0,
    submergedMaxSpeedKt: 34.0,
    asternFactor: 0.75,
    turnRateDegPerSec: 4.2,
    rudderMaxDeg: 35,
    bowThrusterKn: 35,
    sternThrusterKn: 0,
    shaftCount: 1,
    maxRpm: 240,
    isSubmarine: true,
    periscopeDepthM: 18,
    testDepthM: 240,
    crushDepthM: 480,
    fuelCapacityT: Infinity,
    burnRateAtFullTPerHr: 0,
    reactorMaxMwt: 210,
    boilerMaxBar: 62,
    summary: '114.9 m nuclear fast-attack submarine: 25 kt surfaced / 34 kt submerged, 240 m test depth, pump-jet.',
    historicalNote: 'Designed for both open-ocean and littoral operations with a life-of-ship S9G reactor core and quiet shrouded pump-jet propulsor.',
  },
  {
    id: 'ohio-ssbn',
    name: 'USS Ohio (SSBN-726)',
    vesselClass: 'submarine',
    hullStyle: 'submarine',
    lengthM: 170.0,
    beamM: 12.8,
    draftM: 10.8,
    displacementT: 18750,
    propulsionType: 'nuclear-pwr',
    powerLabel: 'S8G PWR nuclear reactor (220 MWt), single 7-blade low-cavitation screw',
    maxSpeedKt: 18.0,
    submergedMaxSpeedKt: 25.0,
    asternFactor: 0.7,
    turnRateDegPerSec: 2.3,
    rudderMaxDeg: 35,
    bowThrusterKn: 45,
    sternThrusterKn: 0,
    shaftCount: 1,
    maxRpm: 160,
    isSubmarine: true,
    periscopeDepthM: 20,
    testDepthM: 240,
    crushDepthM: 450,
    fuelCapacityT: Infinity,
    burnRateAtFullTPerHr: 0,
    reactorMaxMwt: 220,
    boilerMaxBar: 60,
    summary: '170 m nuclear strategic submarine (18,750 t submerged) with quiet natural-circulation S8G reactor.',
    historicalNote: 'Largest submarines ever built for the U.S. Navy; the S8G reactor can run at low power on natural convection without main coolant pumps for extreme acoustic stealth.',
  },
] as const;

const VESSEL_BY_ID = new Map<string, VesselSpec>(VESSELS.map((v) => [v.id, v]));

export function findVessel(id: string): VesselSpec | undefined {
  return VESSEL_BY_ID.get(id);
}

export function getVessel(id: string): VesselSpec {
  const v = VESSEL_BY_ID.get(id);
  if (!v) {
    throw new Error(`Unknown vessel id: "${id}"`);
  }
  return v;
}
