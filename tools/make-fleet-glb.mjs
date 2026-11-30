#!/usr/bin/env node
/**
 * Procedural placeholder hulls for Nig-Sails.
 * Blender is not on this machine, and three.js GLTFExporter needs a browser
 * Blob/FileReader path that is unreliable here, so this writes glTF 2.0
 * binary directly. Proportions are recognisable, not surveyed metres.
 * Real dimensions to rebuild in Blender are listed in docs/MODELS-TODO.md.
 * Colours are flat livery hints. No logos or wordmarks.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'models');
mkdirSync(OUT, { recursive: true });

function box(cx, cy, cz, sx, sy, sz) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const p = [
    [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz], [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz], [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz],
  ];
  const faces = [
    [0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6],
    [0, 4, 5], [0, 5, 1], [3, 2, 6], [3, 6, 7],
    [0, 3, 7], [0, 7, 4], [1, 5, 6], [1, 6, 2],
  ];
  return { p, faces };
}

function mesh(parts) {
  const pos = [];
  const col = [];
  const idx = [];
  for (const part of parts) {
    const b = box(part[0], part[1], part[2], part[3], part[4], part[5]);
    const color = part[6];
    const base = pos.length / 3;
    for (const v of b.p) {
      pos.push(v[0], v[1], v[2]);
      col.push(color[0], color[1], color[2]);
    }
    for (const f of b.faces) idx.push(base + f[0], base + f[1], base + f[2]);
  }
  return { pos: Float32Array.from(pos), col: Float32Array.from(col), idx: Uint16Array.from(idx) };
}

function glb(parts) {
  const { pos, col, idx } = mesh(parts);
  const posBytes = Buffer.from(pos.buffer);
  const colBytes = Buffer.from(col.buffer);
  const idxBytes = Buffer.from(idx.buffer);
  const bin = Buffer.concat([posBytes, colBytes, idxBytes]);
  const posOff = 0;
  const colOff = posBytes.length;
  const idxOff = colOff + colBytes.length;
  const nPos = pos.length / 3;
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], pos[i + k]);
      max[k] = Math.max(max[k], pos[i + k]);
    }
  }
  const json = {
    asset: { version: '2.0', generator: 'nig-sails tools/make-fleet-glb.mjs' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0.05, roughnessFactor: 0.7 }, doubleSided: true }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: nPos, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5126, count: nPos, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: idx.length, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: posOff, byteLength: posBytes.length, target: 34962 },
      { buffer: 0, byteOffset: colOff, byteLength: colBytes.length, target: 34962 },
      { buffer: 0, byteOffset: idxOff, byteLength: idxBytes.length, target: 34963 },
    ],
    buffers: [{ byteLength: bin.length }],
  };
  const jsonBuf = Buffer.from(JSON.stringify(json));
  const jsonPad = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
  const binPad = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4, 0)]);
  const total = 12 + 8 + jsonPad.length + 8 + binPad.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonPad.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binPad.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jh, jsonPad, bh, binPad]);
}

const HULL = [0.15, 0.18, 0.22];
const WHITE = [0.92, 0.93, 0.9];
const BLACK = [0.08, 0.08, 0.09];
const RED = [0.65, 0.12, 0.1];
const BUFF = [0.72, 0.55, 0.28];
const GREY = [0.45, 0.48, 0.5];
const YELLOW = [0.85, 0.72, 0.15];
const ORANGE = [0.9, 0.4, 0.1];
const BLUE = [0.15, 0.28, 0.55];
const GREEN = [0.1, 0.35, 0.28];

/** parts: cx, cy, cz, sx, sy, sz, color. Length is X, up is Y, bow is +X. */
const SHIPS = {
  'harbour-tug': [
    [0, 0.3, 0, 3.2, 0.7, 1.3, YELLOW],
    [-0.7, 0.9, 0, 1.1, 0.7, 1.0, BLACK],
    [0.4, 0.85, 0, 0.35, 0.7, 0.35, BLACK],
  ],
  'ocean-tug': [
    [0, 0.35, 0, 5.2, 0.9, 1.5, RED],
    [-1.2, 1.1, 0, 1.6, 0.9, 1.2, WHITE],
    [0.6, 1.15, 0, 0.45, 0.9, 0.45, BLACK],
  ],
  pilot: [
    [0, 0.25, 0, 2.4, 0.5, 0.7, ORANGE],
    [-0.3, 0.7, 0, 0.7, 0.5, 0.55, WHITE],
  ],
  ferry: [
    [0, 0.4, 0, 6.5, 0.7, 2.2, WHITE],
    [0, 1.15, 0, 5.2, 0.8, 1.9, WHITE],
    [0, 1.8, 0, 2.2, 0.5, 1.4, BLUE],
  ],
  laker: [
    [0, 0.4, 0, 12, 0.8, 1.6, RED],
    [-4.2, 1.15, 0, 2.2, 0.9, 1.3, WHITE],
    [3.5, 0.95, 0, 1.4, 0.5, 1.2, GREY],
  ],
  icebreaker: [
    [0.4, 0.45, 0, 6.5, 1.0, 1.8, RED],
    [2.6, 0.7, 0, 1.6, 0.6, 1.2, RED],
    [-1.6, 1.2, 0, 2.0, 0.8, 1.4, WHITE],
  ],
  research: [
    [0, 0.4, 0, 5.5, 0.8, 1.3, WHITE],
    [-1.3, 1.15, 0, 1.8, 0.8, 1.1, BLUE],
    [1.2, 1.3, 0, 0.35, 1.2, 0.35, GREY],
  ],
  cruise: [
    [0, 0.5, 0, 10, 1.0, 1.8, WHITE],
    [0, 1.4, 0, 8.2, 0.8, 1.6, WHITE],
    [0, 2.1, 0, 6.0, 0.6, 1.4, WHITE],
    [3.2, 2.2, 0, 0.7, 0.9, 0.7, RED],
  ],
  sailboat: [
    [0, 0.2, 0, 2.2, 0.35, 0.55, WHITE],
    [0.1, 1.5, 0, 0.06, 2.4, 0.06, BUFF],
    [0.35, 1.4, 0, 0.5, 1.3, 0.04, WHITE],
  ],
  titanic: [
    [0, 0.45, 0, 10, 1.0, 1.5, BLACK],
    [-0.2, 1.25, 0, 6.5, 0.7, 1.2, WHITE],
    [-2.2, 1.9, 0, 0.45, 0.7, 0.45, BUFF],
    [-0.8, 1.9, 0, 0.45, 0.7, 0.45, BUFF],
    [0.6, 1.9, 0, 0.45, 0.7, 0.45, BUFF],
    [2.0, 1.9, 0, 0.45, 0.7, 0.45, BUFF],
  ],
  america: [
    [0, 0.45, 0, 8.5, 0.95, 1.4, BLACK],
    [0, 1.2, 0, 5.2, 0.7, 1.15, WHITE],
    [-1.2, 1.85, 0, 0.5, 0.7, 0.5, RED],
    [0.8, 1.85, 0, 0.5, 0.7, 0.5, RED],
  ],
  lusitania: [
    [0, 0.45, 0, 9.2, 1.0, 1.45, BLACK],
    [-0.2, 1.25, 0, 5.8, 0.7, 1.15, WHITE],
    [-2.0, 1.9, 0, 0.4, 0.75, 0.4, BUFF],
    [-0.7, 1.9, 0, 0.4, 0.75, 0.4, BUFF],
    [0.6, 1.9, 0, 0.4, 0.75, 0.4, BUFF],
    [1.9, 1.9, 0, 0.4, 0.75, 0.4, BUFF],
  ],
  'queen-mary': [
    [0, 0.5, 0, 11, 1.05, 1.55, BLACK],
    [0, 1.35, 0, 7.2, 0.75, 1.25, WHITE],
    [-1.6, 2.05, 0, 0.55, 0.8, 0.55, RED],
    [0.2, 2.05, 0, 0.55, 0.8, 0.55, RED],
    [2.0, 2.05, 0, 0.55, 0.8, 0.55, RED],
  ],
  qe2: [
    [0, 0.5, 0, 10.5, 1.0, 1.5, BLACK],
    [0.4, 1.35, 0, 7.0, 0.8, 1.3, WHITE],
    [3.4, 2.0, 0, 0.9, 0.9, 0.8, WHITE],
    [3.4, 2.6, 0, 0.7, 0.35, 0.6, RED],
  ],
  qm2: [
    [0, 0.55, 0, 12, 1.1, 1.6, BLACK],
    [0.3, 1.45, 0, 8.0, 0.85, 1.35, WHITE],
    [3.8, 2.15, 0, 1.0, 1.0, 0.9, RED],
  ],
  carrier: [
    [0, 0.35, 0, 12, 0.7, 2.4, GREY],
    [2.5, 1.15, 0.7, 1.4, 1.1, 0.7, GREY],
  ],
  burke: [
    [0, 0.35, 0, 7.2, 0.7, 1.1, GREY],
    [-0.4, 1.0, 0, 2.2, 0.7, 0.9, GREY],
    [0.2, 1.8, 0, 0.12, 1.2, 0.12, GREY],
  ],
  ticonderoga: [
    [0, 0.4, 0, 7.6, 0.8, 1.25, GREY],
    [0, 1.15, 0, 3.4, 0.8, 1.05, GREY],
    [-0.6, 1.8, 0, 0.5, 0.5, 0.8, GREY],
    [0.8, 1.8, 0, 0.5, 0.5, 0.8, GREY],
  ],
  iowa: [
    [0, 0.45, 0, 10.5, 0.9, 1.5, GREY],
    [-0.5, 1.15, 0, 3.0, 0.7, 1.1, GREY],
    [-3.2, 0.95, 0, 1.1, 0.45, 0.9, GREY],
    [0.4, 0.95, 0, 1.1, 0.45, 0.9, GREY],
    [3.4, 0.95, 0, 1.1, 0.45, 0.9, GREY],
  ],
  wasp: [
    [0, 0.4, 0, 9.5, 0.9, 1.8, GREY],
    [2.2, 1.2, 0.35, 2.0, 0.9, 0.8, GREY],
    [-2.5, 0.7, 0, 2.2, 0.35, 1.2, [0.25, 0.28, 0.3]],
  ],
  warship: [
    [0, 0.35, 0, 6.5, 0.7, 1.15, GREY],
    [-0.6, 1.0, 0, 2.0, 0.65, 0.9, GREY],
    [0.4, 1.55, 0, 0.1, 0.9, 0.1, GREY],
  ],
};

for (const [id, parts] of Object.entries(SHIPS)) {
  const buf = glb(parts);
  const file = join(OUT, `${id}.glb`);
  writeFileSync(file, buf);
  console.log(id, buf.length);
}
