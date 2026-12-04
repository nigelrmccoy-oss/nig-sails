import * as THREE from 'three';

// Shared materials
const concrete = new THREE.MeshStandardMaterial({
  color: 0x808080,
  roughness: 0.7,
  metalness: 0.1,
});

const steel = new THREE.MeshStandardMaterial({
  color: 0xc0c0c0,
  roughness: 0.3,
  metalness: 0.8,
});

const paintedBrick = new THREE.MeshStandardMaterial({
  color: 0xa04020,
  roughness: 0.6,
  metalness: 0.0,
});

const water = new THREE.MeshStandardMaterial({
  color: 0x4080c0,
  roughness: 0.2,
  metalness: 0.1,
});

const glass = new THREE.MeshStandardMaterial({
  color: 0x202040,
  roughness: 0.1,
  metalness: 0.8,
  transparent: true,
  opacity: 0.3,
});

// Container colors
const containerColors = [
  0xff6600, // orange
  0x0066ff, // blue
  0x00cc00, // green
  0xffcc00, // yellow
  0xcc0066, // purple
  0x666666, // grey
];

// Node names for the port facilities
export const PORT_FACILITIES_NODES = [
  'sts_crane',
  'container_stack',
  'quay',
  'bulk_loader',
  'tank_cluster',
  'breakwater_light',
] as const;

export type PortFacilityNode = typeof PORT_FACILITIES_NODES[number];

export function buildPortFacilities(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'port_facilities';

  // Build each facility
  root.add(buildStsCrane());
  root.add(buildContainerStack());
  root.add(buildQuay());
  root.add(buildBulkLoader());
  root.add(buildTankCluster());
  root.add(buildBreakwaterLight());

  return root;
}

function buildStsCrane(): THREE.Group {
  const crane = new THREE.Group();
  crane.name = 'sts_crane';

  // Crane legs (2 legs)
  const legWidth = 8;
  const legDepth = 8;
  const legHeight = 60;
  const legGeometry = new THREE.BoxGeometry(legWidth, legHeight, legDepth);
  const leg1 = new THREE.Mesh(legGeometry, steel);
  leg1.position.set(-20, legHeight / 2, 0);
  crane.add(leg1);

  const leg2 = new THREE.Mesh(legGeometry, steel);
  leg2.position.set(20, legHeight / 2, 0);
  crane.add(leg2);

  // Cross beam connecting legs
  const crossBeamWidth = 6;
  const crossBeamDepth = 6;
  const crossBeamLength = 40;
  const crossBeamGeometry = new THREE.BoxGeometry(crossBeamLength, crossBeamWidth, crossBeamDepth);
  const crossBeam = new THREE.Mesh(crossBeamGeometry, steel);
  crossBeam.position.set(0, legHeight, 0);
  crane.add(crossBeam);

  // A-frame mast
  const mastHeight = 50;
  const mastWidth = 6;
  const mastGeometry = new THREE.ConeGeometry(mastWidth, mastHeight, 4);
  mastGeometry.rotateX(Math.PI / 2);
  const mast = new THREE.Mesh(mastGeometry, steel);
  mast.position.set(0, legHeight + mastHeight / 2, 0);
  crane.add(mast);

  // Boom (65m outreach)
  const boomLength = 65;
  const boomWidth = 4;
  const boomDepth = 4;
  const boomGeometry = new THREE.BoxGeometry(boomLength, boomWidth, boomDepth);
  const boom = new THREE.Mesh(boomGeometry, steel);
  boom.name = 'boom';
  boom.position.set(0, legHeight + mastHeight, boomLength / 2);
  boom.rotation.z = Math.PI / 4; // Angle the boom downward slightly
  crane.add(boom);

  // Operator cab
  const cabSize = 4;
  const cabGeometry = new THREE.BoxGeometry(cabSize, cabSize, cabSize);
  const cab = new THREE.Mesh(cabGeometry, glass);
  cab.position.set(0, legHeight + mastHeight - 10, -10);
  crane.add(cab);

  return crane;
}

function buildContainerStack(): THREE.Group {
  const stack = new THREE.Group();
  stack.name = 'container_stack';

  const containerWidth = 6.06;
  const containerHeight = 2.59;
  const containerDepth = 12.03;
  const spacing = 0.1;

  // Create container geometry once
  const containerGeometry = new THREE.BoxGeometry(
    containerWidth,
    containerHeight,
    containerDepth
  );

  // Create 6x20x4 stack
  for (let x = 0; x < 6; x++) {
    for (let z = 0; z < 20; z++) {
      for (let y = 0; y < 4; y++) {
        const container = new THREE.Mesh(
          containerGeometry,
          new THREE.MeshStandardMaterial({
            color: containerColors[x % containerColors.length],
            roughness: 0.5,
            metalness: 0.2,
          })
        );

        // Position containers with spacing
        container.position.set(
          (x * (containerWidth + spacing)) - (5 * (containerWidth + spacing)) / 2,
          y * (containerHeight + spacing),
          (z * (containerDepth + spacing)) - (19 * (containerDepth + spacing)) / 2
        );

        stack.add(container);
      }
    }
  }

  return stack;
}

function buildBulkLoader(): THREE.Group {
  const loader = new THREE.Group();
  loader.name = 'bulk_loader';

  // Main structure (30m tall, 20m wide, 15m deep)
  const structureWidth = 20;
  const structureDepth = 15;
  const structureHeight = 30;
  const structureGeometry = new THREE.BoxGeometry(structureWidth, structureHeight, structureDepth);
  const structure = new THREE.Mesh(structureGeometry, steel);
  loader.add(structure);

  // Conveyor gantry (40m long, 10m wide, 5m high)
  const gantryLength = 40;
  const gantryWidth = 10;
  const gantryHeight = 5;
  const gantryGeometry = new THREE.BoxGeometry(gantryLength, gantryHeight, gantryWidth);
  const gantry = new THREE.Mesh(gantryGeometry, steel);
  gantry.position.set(0, structureHeight + gantryHeight / 2, 0);
  loader.add(gantry);

  // Conveyor belt
  const beltGeometry = new THREE.BoxGeometry(gantryLength, 0.5, gantryWidth - 1);
  const belt = new THREE.Mesh(beltGeometry, new THREE.MeshStandardMaterial({
    color: 0x808080,
    roughness: 0.8,
    metalness: 0.1,
  }));
  belt.position.set(0, structureHeight + gantryHeight / 2 - 0.25, 0);
  loader.add(belt);

  // Operator cab
  const cabSize = 4;
  const cabGeometry = new THREE.BoxGeometry(cabSize, cabSize, cabSize);
  const cab = new THREE.Mesh(cabGeometry, glass);
  cab.position.set(0, structureHeight + gantryHeight + cabSize / 2, -structureDepth / 2 - cabSize / 2);
  loader.add(cab);

  return loader;
}

function buildTankCluster(): THREE.Group {
  const cluster = new THREE.Group();
  cluster.name = 'tank_cluster';

  // 6 tanks in a 2x3 grid
  const tankRadius = 15;
  const tankHeight = 20;
  const tankSpacing = 5;

  // Create tank geometry once
  const tankGeometry = new THREE.CylinderGeometry(tankRadius, tankRadius, tankHeight, 32);
  tankGeometry.rotateX(Math.PI / 2);

  // Create 6 tanks
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const tank = new THREE.Mesh(tankGeometry, new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.3,
        metalness: 0.1,
      }));

      // Position tanks in grid
      tank.position.set(
        (col - 1) * (tankRadius * 2 + tankSpacing),
        tankHeight / 2,
        row * (tankRadius * 2 + tankSpacing)
      );

      cluster.add(tank);

      // Add bund wall around each tank
      const bundWidth = 2;
      const bundHeight = 1;
      const bundGeometry = new THREE.BoxGeometry(
        tankRadius * 2 + bundWidth * 2,
        bundHeight,
        tankRadius * 2 + bundWidth * 2
      );
      const bund = new THREE.Mesh(bundGeometry, concrete);
      bund.position.set(
        (col - 1) * (tankRadius * 2 + tankSpacing),
        bundHeight / 2,
        row * (tankRadius * 2 + tankSpacing)
      );
      cluster.add(bund);
    }
  }

  return cluster;
}

function buildBreakwaterLight(): THREE.Group {
  const light = new THREE.Group();
  light.name = 'breakwater_light';

  // Rubble mound base (50m diameter, 10m height)
  const moundRadius = 25;
  const moundHeight = 10;
  const moundGeometry = new THREE.ConeGeometry(moundRadius, moundHeight, 32);
  moundGeometry.rotateX(Math.PI);
  const mound = new THREE.Mesh(moundGeometry, new THREE.MeshStandardMaterial({
    color: 0x606060,
    roughness: 0.9,
    metalness: 0.0,
  }));
  light.add(mound);

  // Light tower (15m tall, 3m diameter)
  const towerHeight = 15;
  const towerRadius = 1.5;
  const towerGeometry = new THREE.CylinderGeometry(towerRadius, towerRadius, towerHeight, 16);
  const tower = new THREE.Mesh(towerGeometry, paintedBrick);
  tower.position.set(0, moundHeight + towerHeight / 2, 0);
  light.add(tower);

  // Lantern room (5m diameter, 4m tall)
  const lanternRadius = 2.5;
  const lanternHeight = 4;
  const lanternGeometry = new THREE.CylinderGeometry(lanternRadius, lanternRadius, lanternHeight, 16);
  const lantern = new THREE.Mesh(lanternGeometry, glass);
  lantern.position.set(0, moundHeight + towerHeight + lanternHeight / 2, 0);
  light.add(lantern);

  // Lamp inside lantern
  const lampGeometry = new THREE.SphereGeometry(0.8, 16, 16);
  const lamp = new THREE.Mesh(lampGeometry, new THREE.MeshStandardMaterial({
    color: 0xffff00,
    emissive: 0xffff00,
    emissiveIntensity: 2,
    roughness: 0.1,
    metalness: 0.8,
  }));
  lamp.position.set(0, moundHeight + towerHeight + lanternHeight - 0.5, 0);
  light.add(lamp);

  return light;
}

function buildQuay(): THREE.Group {
  const quay = new THREE.Group();
  quay.name = 'quay';

  // Main quay wall (400m long, 10m wide, 15m high)
  const wallLength = 400;
  const wallWidth = 10;
  const wallHeight = 15;
  const wallGeometry = new THREE.BoxGeometry(wallLength, wallHeight, wallWidth);
  const wall = new THREE.Mesh(wallGeometry, concrete);
  quay.add(wall);

  // Add bollards (every 20m)
  const bollardGeometry = new THREE.CylinderGeometry(0.5, 0.5, 2, 16);
  bollardGeometry.rotateX(Math.PI / 2);
  for (let i = 0; i <= wallLength; i += 20) {
    const bollard = new THREE.Mesh(bollardGeometry, steel);
    bollard.position.set(i - wallLength / 2, 0, wallWidth / 2 + 0.5);
    quay.add(bollard);
  }

  // Add fenders (every 10m)
  const fenderGeometry = new THREE.CylinderGeometry(1, 1, 3, 16);
  fenderGeometry.rotateX(Math.PI / 2);
  for (let i = 0; i <= wallLength; i += 10) {
    const fender = new THREE.Mesh(fenderGeometry, new THREE.MeshStandardMaterial({
      color: 0xff0000,
      roughness: 0.5,
      metalness: 0.0,
    }));
    fender.position.set(i - wallLength / 2, wallHeight / 2, wallWidth / 2 + 1.5);
    quay.add(fender);
  }

  return quay;
}
