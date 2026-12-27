/** Layer registry used by the rail and by tests. */

export type LayerId =
  | 'gebco'
  | 'emodnet-bathy'
  | 'noaa-bathy'
  | 'openseamap'
  | 'ports'
  | 'lights'
  | 'lanes'
  | 'density'
  | 'borders'
  | 'eez'
  | 'wrecks'
  | 'cables'
  | 'research'
  | 'webcams'
  | 'buoys'
  | 'currents'
  | 'weather'
  | 'ais';

export type LayerDef = {
  id: LayerId;
  label: string;
  group: 'bathymetry' | 'nautical' | 'traffic' | 'boundaries' | 'heritage' | 'science' | 'live';
  defaultOn: boolean;
  status: 'live' | 'baked' | 'stub';
  source: string;
};

export const LAYERS: LayerDef[] = [
  { id: 'gebco', label: 'GEBCO bathymetry', group: 'bathymetry', defaultOn: true, status: 'live', source: 'GEBCO WMS GEBCO_LATEST (public domain)' },
  { id: 'emodnet-bathy', label: 'EMODnet bathymetry', group: 'bathymetry', defaultOn: false, status: 'live', source: 'EMODnet Bathymetry WMS emodnet:mean_multicolour (CC BY 4.0)' },
  { id: 'noaa-bathy', label: 'NOAA coastal DEM', group: 'bathymetry', defaultOn: false, status: 'live', source: 'NOAA NCEI Coastal Relief Model WMS CRM_mosaic (US public domain)' },
  { id: 'openseamap', label: 'Harbour charts (OpenSeaMap)', group: 'nautical', defaultOn: true, status: 'live', source: 'OpenSeaMap seamark overlay tiles (ODbL)' },
  { id: 'ports', label: 'Ports (WPI large harbours)', group: 'nautical', defaultOn: true, status: 'baked', source: 'NGA World Port Index via HDX (public domain)' },
  { id: 'lights', label: 'Lights & buoys', group: 'nautical', defaultOn: false, status: 'baked', source: 'OpenSeaMap / OSM lighthouses (ODbL)' },
  { id: 'lanes', label: 'Shipping lanes', group: 'traffic', defaultOn: true, status: 'baked', source: 'Major corridors (ESTIMATE centerlines)' },
  { id: 'density', label: 'Traffic density', group: 'traffic', defaultOn: false, status: 'live', source: 'EMODnet vessel density WMS vesseldensity_allavg (CC BY 4.0)' },
  { id: 'borders', label: 'Country borders', group: 'boundaries', defaultOn: true, status: 'baked', source: 'Natural Earth 110m (public domain)' },
  { id: 'eez', label: 'Maritime EEZ', group: 'boundaries', defaultOn: false, status: 'live', source: 'Marine Regions WMS layer eez (VLIZ)' },
  { id: 'wrecks', label: 'Shipwrecks', group: 'heritage', defaultOn: true, status: 'baked', source: 'Wikidata / NOAA AWOIS (fixture)' },
  { id: 'cables', label: 'Undersea cables', group: 'heritage', defaultOn: true, status: 'baked', source: 'Open layers only; historic routes ESTIMATE. No TeleGeography.' },
  { id: 'research', label: 'ROV / research sites', group: 'science', defaultOn: true, status: 'baked', source: 'NOAA OE, SOI, MBARI, ONC, OET' },
  { id: 'webcams', label: 'Undersea webcams', group: 'science', defaultOn: true, status: 'baked', source: 'Public livestream pages (link out)' },
  { id: 'buoys', label: 'NDBC buoys', group: 'live', defaultOn: true, status: 'baked', source: 'NOAA NDBC realtime2 text on click' },
  { id: 'currents', label: 'Surface currents', group: 'live', defaultOn: false, status: 'live', source: 'Open-Meteo Marine ocean_current_velocity/direction (CC BY 4.0)' },
  { id: 'weather', label: 'Marine weather', group: 'live', defaultOn: false, status: 'live', source: 'Open-Meteo Marine wave/swell/wind (CC BY 4.0)' },
  { id: 'ais', label: 'Live ships (AIS)', group: 'live', defaultOn: true, status: 'live', source: 'AISStream (user key) / Digitraffic (CC BY 4.0) / Kystverket (NLOD) / demo' },
];

export function defaultEnabled(): Record<LayerId, boolean> {
  const out = {} as Record<LayerId, boolean>;
  for (const l of LAYERS) out[l.id] = l.defaultOn;
  return out;
}
