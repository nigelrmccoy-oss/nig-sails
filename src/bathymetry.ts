/** Bathymetry imagery descriptors. Wired to Cesium in main.ts. */
import { ENDPOINTS } from './endpoints.ts';

export type WmsLayer = {
  id: string;
  url: string;
  layers: string;
  credit: string;
  enabled: boolean;
};

/**
 * Layer name confirmed from GetCapabilities on https://wms.gebco.net/mapserv
 * (Name GEBCO_LATEST, shaded-relief grid). Docs:
 * https://www.gebco.net/data-products/gebco-web-services/web-map-service
 * If that service is down, leave this name; do not invent another.
 */
export function gebcoWms(): WmsLayer {
  return {
    id: 'gebco',
    url: ENDPOINTS.gebcoWms,
    layers: 'GEBCO_LATEST',
    credit: 'GEBCO Compilation Group (public domain)',
    enabled: true,
  };
}

export function emodnetBathyWms(): WmsLayer {
  return {
    id: 'emodnet-bathy',
    url: ENDPOINTS.emodnetBathyWms,
    layers: 'mean_multicolour',
    credit: 'EMODnet Bathymetry (CC BY 4.0)',
    enabled: false,
  };
}

export function noaaBathyInfo(): { id: string; url: string; credit: string } {
  return {
    id: 'noaa-bathy',
    url: ENDPOINTS.noaaNcei,
    credit: 'NOAA NCEI bathymetry (US public domain)',
  };
}
