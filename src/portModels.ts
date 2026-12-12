import * as Cesium from 'cesium';
import { allPorts } from './ports.ts';
import { allSites } from './research.ts';
import { cablesCollection } from './cables.ts';

/** Place port facility models near port locations */
export function placePortModels(viewer: Cesium.Viewer): void {
  const ports = allPorts();
  for (const port of ports) {
    const position = Cesium.Cartesian3.fromDegrees(port.lon, port.lat, 0);
    const entity = viewer.entities.add({
      name: `${port.id}-port`,
      position: position,
      model: {
        uri: '/models/procedural/port_facilities.glb',
        minimumPixelSize: 32,
        maximumScale: 20000,
        scale: 1,
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
      },
      description: 'Illustrative layout, not the real port plan',
      distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 15000),
    } as any);
    // Store reference to entity for potential future updates
    (entity as any).portId = port.id;
  }
}

/** Place cable landing station models at cable landing points */
export function placeCableLandingStations(viewer: Cesium.Viewer): void {
  const cables = cablesCollection();
  for (const feature of cables.features) {
    const props = feature.properties;
    const isLanding = props?.isLanding === true;
    if (!isLanding) continue;

    const coords = feature.geometry?.type === 'Point'
      ? (feature.geometry as any).coordinates
      : null;
    if (!coords || coords.length < 2) continue;

    const [lon, lat] = coords;
    const position = Cesium.Cartesian3.fromDegrees(lon, lat, 0);
    const entity = viewer.entities.add({
      name: `${feature.id}-landing`,
      position: position,
      model: {
        uri: '/models/procedural/cable_landing_station.glb',
        minimumPixelSize: 16,
        maximumScale: 10000,
        scale: 0.5,
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
      },
      description: 'Cable landing station (illustrative)',
      distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 15000),
    } as any);
    (entity as any).cableId = feature.id;
  }
}

/** Place research vessel models at research sites */
export function placeResearchVessels(viewer: Cesium.Viewer): void {
  const sites = allSites();
  for (const site of sites) {
    const position = Cesium.Cartesian3.fromDegrees(site.lon, site.lat, 0);
    const entity = viewer.entities.add({
      name: `${site.id}-research`,
      position: position,
      model: {
        uri: '/models/research_vessel.glb',
        minimumPixelSize: 24,
        maximumScale: 15000,
        scale: 1,
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
      },
      description: 'Research vessel (illustrative)',
      distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 15000),
    } as any);
    (entity as any).siteId = site.id;
  }
}
