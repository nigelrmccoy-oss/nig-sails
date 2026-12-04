import * as THREE from 'three';

// Materials (shared across the station)
const concrete = new THREE.MeshStandardMaterial({
  color: 0x999999,
  roughness: 0.8,
  metalness: 0.1,
});

const steel = new THREE.MeshStandardMaterial({
  color: 0xcccccc,
  roughness: 0.5,
  metalness: 0.8,
});

const paintedBrick = new THREE.MeshStandardMaterial({
  color: 0xc03021,
  roughness: 0.7,
  metalness: 0.2,
});

const water = new THREE.MeshStandardMaterial({
  color: 0x40a0d0,
  roughness: 0.3,
  metalness: 0.1,
});

const glass = new THREE.MeshStandardMaterial({
  color: 0x202030,
  roughness: 0.1,
  metalness: 0.8,
  transparent: true,
  opacity: 0.6,
});

// Reusable geometries
const handrailPostGeometry = new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8);
const handrailRailGeometry = new THREE.CylinderGeometry(0.02, 0.02, 1, 8);
const lampPostGeometry = new THREE.CylinderGeometry(0.08, 0.08, 3, 16);
const lampShadeGeometry = new THREE.ConeGeometry(0.3, 0.6, 16);
lampShadeGeometry.rotateX(Math.PI);

const windowFrameGeometry = new THREE.BoxGeometry(0.2, 0.2, 0.1);
const windowGlassGeometry = new THREE.BoxGeometry(0.18, 0.18, 0.08);

const ductMarkerGeometry = new THREE.ConeGeometry(0.15, 0.3, 8);
ductMarkerGeometry.rotateX(Math.PI);

const hvacUnitGeometry = new THREE.BoxGeometry(2, 1.5, 2);
const generatorEnclosureGeometry = new THREE.BoxGeometry(4, 3, 4);
const fuelTankGeometry = new THREE.CylinderGeometry(2, 2, 3, 16);
fuelTankGeometry.rotateX(Math.PI / 2);

const fencePostGeometry = new THREE.CylinderGeometry(0.1, 0.1, 2, 8);
const fenceRailGeometry = new THREE.CylinderGeometry(0.03, 0.03, 1, 8);

const manholeCoverGeometry = new THREE.CylinderGeometry(0.8, 0.8, 0.1, 16);

function buildHandrail(length: number, height: number = 1): THREE.Group {
  const group = new THREE.Group();
  const segments = Math.ceil(length);
  const spacing = length / segments;

  for (let i = 0; i <= segments; i++) {
    const post = new THREE.Mesh(handrailPostGeometry, steel);
    post.position.set(i * spacing - length / 2, height / 2, 0);
    group.add(post);

    if (i > 0) {
      const rail = new THREE.Mesh(handrailRailGeometry, steel);
      rail.position.set(i * spacing - spacing / 2 - length / 2, height, 0);
      group.add(rail);
    }
  }

  return group;
}

function buildLampPost(): THREE.Group {
  const group = new THREE.Group();
  const post = new THREE.Mesh(lampPostGeometry, steel);
  post.position.y = 1.5;
  group.add(post);

  const shade = new THREE.Mesh(lampShadeGeometry, glass);
  shade.position.y = 2.8;
  group.add(shade);

  return group;
}

function buildWindow(width: number, height: number): THREE.Group {
  const group = new THREE.Group();

  // Frame
  const frame = new THREE.Mesh(windowFrameGeometry, steel);
  frame.scale.set(width, height, 1);
  group.add(frame);

  // Glass
  const glassMesh = new THREE.Mesh(windowGlassGeometry, glass);
  glassMesh.scale.set(width, height, 1);
  glassMesh.position.z = 0.04;
  group.add(glassMesh);

  return group;
}

function buildDuctMarker(): THREE.Group {
  const group = new THREE.Group();
  const marker = new THREE.Mesh(ductMarkerGeometry, concrete);
  marker.position.y = 0.15;
  group.add(marker);
  return group;
}

function buildHVACUnit(): THREE.Group {
  const group = new THREE.Group();
  const unit = new THREE.Mesh(hvacUnitGeometry, steel);
  unit.position.y = 0.75;
  group.add(unit);
  return group;
}

function buildGeneratorEnclosure(): THREE.Group {
  const group = new THREE.Group();
  const enclosure = new THREE.Mesh(generatorEnclosureGeometry, steel);
  enclosure.position.y = 1.5;
  group.add(enclosure);
  return group;
}

function buildFuelTank(): THREE.Group {
  const group = new THREE.Group();
  const tank = new THREE.Mesh(fuelTankGeometry, steel);
  tank.position.y = 1.5;
  group.add(tank);
  return group;
}

function buildFence(length: number, height: number = 1.5): THREE.Group {
  const group = new THREE.Group();
  const segments = Math.ceil(length);
  const spacing = length / segments;

  for (let i = 0; i <= segments; i++) {
    const post = new THREE.Mesh(fencePostGeometry, steel);
    post.position.set(i * spacing - length / 2, height / 2, 0);
    group.add(post);

    if (i > 0) {
      const rail = new THREE.Mesh(fenceRailGeometry, steel);
      rail.position.set(i * spacing - spacing / 2 - length / 2, height, 0);
      group.add(rail);
    }
  }

  return group;
}

function buildManholeCover(): THREE.Group {
  const group = new THREE.Group();
  const cover = new THREE.Mesh(manholeCoverGeometry, concrete);
  cover.position.y = 0.05;
  group.add(cover);
  return group;
}

export function buildCableLandingStation(): THREE.Group {
  const station = new THREE.Group();
  station.name = 'cable_landing_station';

  // Headworks building (30x20x6m)
  const headworks = new THREE.Group();
  headworks.name = 'headworks';

  // Main structure
  const buildingWidth = 30;
  const buildingDepth = 20;
  const buildingHeight = 6;
  const buildingGeometry = new THREE.BoxGeometry(buildingWidth, buildingHeight, buildingDepth);
  const building = new THREE.Mesh(buildingGeometry, concrete);
  headworks.add(building);

  // Roof
  const roofGeometry = new THREE.BoxGeometry(buildingWidth, 0.5, buildingDepth);
  const roof = new THREE.Mesh(roofGeometry, paintedBrick);
  roof.position.y = buildingHeight / 2 + 0.25;
  headworks.add(roof);

  // Windows (4 rows, 6 columns)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      const window = buildWindow(2.5, 2);
      window.position.set(
        -buildingWidth / 2 + 5 + col * 5,
        buildingHeight / 2 - 2.5,
        buildingDepth / 2 - 2.5 - row * 3
      );
      headworks.add(window);
    }
  }

  // Rooftop HVAC units (4 units)
  for (let i = 0; i < 4; i++) {
    const hvac = buildHVACUnit();
    hvac.position.set(
      -buildingWidth / 2 + 5 + i * 7,
      buildingHeight + 0.75,
      buildingDepth / 2 - 2
    );
    headworks.add(hvac);
  }

  station.add(headworks);

  // Generator enclosure (4x3x4m)
  const generator = new THREE.Group();
  generator.name = 'generator';

  const enclosure = buildGeneratorEnclosure();
  enclosure.position.set(15, 0, -15);
  generator.add(enclosure);

  station.add(generator);

  // Fuel tank (diameter 4m, height 3m)
  const fuelTank = new THREE.Group();
  fuelTank.name = 'fuel_tank';

  const tank = buildFuelTank();
  tank.position.set(20, 0, -15);
  fuelTank.add(tank);

  station.add(fuelTank);

  // Fenced lot (40x30m)
  const fencedLot = new THREE.Group();
  fencedLot.name = 'fenced_lot';

  // Fence perimeter
  const fence1 = buildFence(40, 1.5);
  fence1.position.set(0, 0, -15);
  fencedLot.add(fence1);

  const fence2 = buildFence(40, 1.5);
  fence2.position.set(0, 0, 15);
  fencedLot.add(fence2);

  const fence3 = buildFence(30, 1.5);
  fence3.rotation.y = Math.PI / 2;
  fence3.position.set(20, 0, 0);
  fencedLot.add(fence3);

  const fence4 = buildFence(30, 1.5);
  fence4.rotation.y = Math.PI / 2;
  fence4.position.set(-20, 0, 0);
  fencedLot.add(fence4);

  // Gate
  const gateWidth = 4;
  const gate = new THREE.Group();
  gate.position.set(20, 0, -15);
  fencedLot.add(gate);

  station.add(fencedLot);

  // Duct route (100m to waterline)
  const ductRoute = new THREE.Group();
  ductRoute.name = 'duct_route';

  const ductLength = 100;
  const ductWidth = 0.5;
  const ductHeight = 0.3;

  // Duct trench
  const ductGeometry = new THREE.BoxGeometry(ductLength, ductHeight, ductWidth);
  const duct = new THREE.Mesh(ductGeometry, concrete);
  duct.position.set(0, -0.15, -20);
  ductRoute.add(duct);

  // Marker posts every 10m
  for (let i = 0; i <= ductLength; i += 10) {
    const marker = buildDuctMarker();
    marker.position.set(i - ductLength / 2, 0, -20);
    ductRoute.add(marker);
  }

  station.add(ductRoute);

  // Beach manhole cover
  const manhole = new THREE.Group();
  manhole.name = 'manhole';

  const cover = buildManholeCover();
  cover.position.set(0, 0, -20);
  manhole.add(cover);

  station.add(manhole);

  return station;
}

export const CABLE_LANDING_STATION_NODES = [
  'cable_landing_station',
  'headworks',
  'generator',
  'fuel_tank',
  'fenced_lot',
  'duct_route',
  'manhole',
] as const;
