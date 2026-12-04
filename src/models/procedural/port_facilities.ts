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
