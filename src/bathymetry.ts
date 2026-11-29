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

/**
 * GetCapabilities Name is emodnet:mean_multicolour ("Mean depth in multi colour").
 * Published extent is European waters (about 73°W–45°E, 6°N–90°N), not a world grid.
 * Docs: https://emodnet.ec.europa.eu/en/bathymetry
 */
export function emodnetBathyWms(): WmsLayer {
  return {
    id: 'emodnet-bathy',
    url: ENDPOINTS.emodnetBathyWms,
    layers: 'emodnet:mean_multicolour',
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

/**
 * NOAA NCEI Coastal Relief Model as a key-free WMS.
 * Confirmed 2026-11-29: GetCapabilities on ENDPOINTS.noaaBathyWms lists layer CRM_mosaic.
 * The interactive viewer (ENDPOINTS.noaaNcei) uses the same NCEI ImageServer family.
 * Not Cesium ion, not a paid NOAA endpoint. main.ts is left for a later hook.
 */
export function noaaBathyWms(): WmsLayer {
  return {
    id: 'noaa-bathy',
    url: ENDPOINTS.noaaBathyWms,
    layers: 'CRM_mosaic',
    credit: 'NOAA NCEI Coastal Relief Model (US public domain)',
    enabled: false,
  };
}
