import { mkdirSync, writeFileSync } from 'node:fs';

const directory = new URL('../public/avatars/', import.meta.url);
mkdirSync(directory, { recursive: true });
const colors = {
  porcelain: [0.86, 0.91, 0.99], metal: [0.57, 0.68, 0.82], joint: [0.13, 0.19, 0.31],
  glass: [0.075, 0.16, 0.31], glow: [0.28, 0.84, 0.98], sun: [1, 0.74, 0.17],
  suit: [0.2, 0.36, 0.82], shoes: [0.16, 0.26, 0.46], edge: [0.25, 0.43, 0.66],
};

function character(kind) {
  const groups = new Map();
  function surface(role, color, center, paint, rotate, rows, cols, flip) {
    const key = role + ':' + color;
    if (!groups.has(key)) groups.set(key, { role, color, points: [], indices: [] });
    const geometry = groups.get(key);
    const offset = geometry.points.length / 3;
    const [sin, cos] = [Math.sin(rotate), Math.cos(rotate)];
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        const [x, y, z] = paint(row / rows, col / cols);
        geometry.points.push(center[0] + x * cos - y * sin, center[1] + x * sin + y * cos, center[2] + z);
      }
    }
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const a = offset + row * (cols + 1) + col;
        const b = a + 1, c = a + cols + 1, d = c + 1;
        geometry.indices.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
      }
    }
  }

  function oval(role, color, center, scale, rotate = 0, rows = 8, cols = 14) {
    surface(role, color, center, (v, u) => {
      const lat = v * Math.PI, lon = u * Math.PI * 2;
      return [scale[0] * Math.sin(lat) * Math.cos(lon), scale[1] * Math.cos(lat), scale[2] * Math.sin(lat) * Math.sin(lon)];
    }, rotate, rows, cols, false);
  }

  function box(role, color, center, half, radius, rotate = 0) {
    for (let axis = 0; axis < 3; axis++) {
      const uAxis = (axis + 1) % 3, vAxis = (axis + 2) % 3;
      for (const sign of [-1, 1]) surface(role, color, center, (v, u) => {
        const point = [0, 0, 0];
        point[axis] = sign * half[axis]; point[uAxis] = (2 * u - 1) * half[uAxis]; point[vAxis] = (2 * v - 1) * half[vAxis];
        const core = point.map((value, index) => Math.max(radius - half[index], Math.min(half[index] - radius, value)));
        const delta = point.map((value, index) => value - core[index]);
        const length = Math.hypot(...delta);
        return core.map((value, index) => value + radius * delta[index] / length);
      }, rotate, 6, 6, sign < 0);
    }
  }

  const robot = kind === 'robot';
  oval('body', 'joint', [0, 1.03, 0], [0.35, 0.18, 0.26]);
  box('suit', 'suit', [0, 1.42, 0], [0.44, 0.37, 0.285], 0.2);
  box('body', 'porcelain', [0, 1.47, 0.24], [0.27, 0.25, 0.09], 0.075);
  box('body', 'glass', [0, 1.47, 0.324], [0.13, 0.086, 0.024], 0.02);
  for (const x of [-0.07, 0, 0.07]) oval('body', x === 0 ? 'sun' : 'glow', [x, 1.47, 0.348], [0.022, 0.022, 0.012], 0, 5, 10);
  oval('body', 'edge', [0, 1.86, 0], [0.235, 0.13, 0.21]);
  for (const side of [-1, 1]) {
    oval('body', 'metal', [side * 0.44, 1.56, 0], [0.19, 0.17, 0.19]);
    oval('suit', 'suit', [side * 0.55, 1.31, 0], [0.145, 0.27, 0.145], side * 0.28);
    oval('body', 'joint', [side * 0.61, 1.12, 0.012], [0.125, 0.12, 0.128]);
    oval('body', 'porcelain', [side * 0.65, 0.97, 0.055], [0.123, 0.17, 0.135]);
    oval('suit', 'suit', [side * 0.215, 0.76, 0], [0.17, 0.28, 0.17]);
    oval('body', 'metal', [side * 0.23, 0.55, 0.036], [0.155, 0.13, 0.155]);
    box('shoes', 'shoes', [side * 0.239, 0.29, 0.035], [0.178, 0.258, 0.17], 0.1);
    box('shoes', 'shoes', [side * 0.239, 0.126, 0.12], [0.185, 0.102, 0.245], 0.085);
    box('body', 'joint', [side * 0.239, 0.055, 0.14], [0.185, 0.046, 0.24], 0.041);
  }

  if (robot) {
    box('body', 'porcelain', [0, 2.22, 0], [0.49, 0.395, 0.37], 0.19);
    box('body', 'edge', [0, 2.21, 0.314], [0.405, 0.29, 0.106], 0.103);
    box('body', 'glass', [0, 2.21, 0.391], [0.37, 0.248, 0.055], 0.054);
    for (const side of [-1, 1]) {
      oval('body', 'sun', [side * 0.474, 2.21, 0.012], [0.10, 0.158, 0.15]);
      oval('body', 'glow', [side * 0.133, 2.23, 0.443], [0.058, 0.093, 0.025]);
    }
    box('body', 'metal', [0, 2.075, 0.431], [0.065, 0.027, 0.016], 0.015);
  } else {
    oval('body', 'porcelain', [0, 2.235, 0], [0.49, 0.43, 0.415], 0, 12, 18);
    oval('body', 'sun', [0, 2.215, 0.24], [0.424, 0.335, 0.251], 0, 10, 18);
    oval('body', 'glass', [0, 2.23, 0.278], [0.391, 0.3, 0.244], 0, 11, 20);
    oval('body', 'edge', [-0.105, 2.357, 0.468], [0.143, 0.045, 0.033], 0.19);
  }

  oval('hat=antenna', 'joint', [0.22, 2.69, 0], [0.065, 0.15, 0.065], -0.18, 5, 10);
  oval('hat=antenna', 'sun', [0.247, 2.83, 0], [0.095, 0.095, 0.095], 0, 7, 12);
  oval('hat=cap', 'suit', [0, 2.57, 0.018], [0.465, 0.17, 0.37]);
  oval('hat=cap', 'sun', [0, 2.56, 0.28], [0.414, 0.065, 0.31]);
  box('accessory=pack', 'edge', [0, 1.47, -0.346], [0.34, 0.334, 0.155], 0.11);
  for (const side of [-1, 1]) {
    oval('accessory=pack', 'sun', [side * 0.33, 1.45, -0.27], [0.105, 0.26, 0.115]);
    box('accessory=pack', 'metal', [side * 0.31, 1.42, 0.213], [0.042, 0.253, 0.055], 0.04);
  }
  oval('accessory=badge', 'sun', [0.215, 1.62, 0.327], [0.095, 0.095, 0.024]);
  oval('accessory=badge', 'glass', [0.215, 1.62, 0.35], [0.047, 0.047, 0.014]);

  const document = {
    asset: { version: '2.0', generator: 'MARS IT School original avatar geometry' }, scene: 0,
    scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [],
  };
  const chunks = [];
  let offset = 0;
  function append(data, target) {
    const index = document.bufferViews.length;
    document.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length, target });
    const padding = (4 - data.length % 4) % 4;
    chunks.push(data, Buffer.alloc(padding));
    offset += data.length + padding;
    return index;
  }

  for (const geometry of groups.values()) {
    const vertices = Float32Array.from(geometry.points);
    const indices = Uint16Array.from(geometry.indices);
    const positions = append(Buffer.from(vertices.buffer), 34962);
    const faces = append(Buffer.from(indices.buffer), 34963);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let index = 0; index < vertices.length; index++) {
      min[index % 3] = Math.min(min[index % 3], vertices[index]);
      max[index % 3] = Math.max(max[index % 3], vertices[index]);
    }
    const attribute = document.accessors.push({ bufferView: positions, componentType: 5126, count: vertices.length / 3, type: 'VEC3', min, max }) - 1;
    const indexAccessor = document.accessors.push({ bufferView: faces, componentType: 5123, count: indices.length, type: 'SCALAR' }) - 1;
    const material = document.materials.push({ pbrMetallicRoughness: { baseColorFactor: [...colors[geometry.color], 1], metallicFactor: 0, roughnessFactor: 0.65 } }) - 1;
    const mesh = document.meshes.push({ primitives: [{ attributes: { POSITION: attribute }, indices: indexAccessor, material }] }) - 1;
    document.scenes[0].nodes.push(document.nodes.push({ name: geometry.role, mesh }) - 1);
  }
  document.buffers.push({ byteLength: offset });
  const metadata = Buffer.from(JSON.stringify(document));
  const json = Buffer.concat([metadata, Buffer.alloc((4 - metadata.length % 4) % 4, 0x20)]);
  const bin = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('glTF'); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + json.length + bin.length, 8);
  const part = (kind, contents) => {
    const header = Buffer.alloc(8);
    header.writeUInt32LE(contents.length); header.writeUInt32LE(kind, 4);
    return Buffer.concat([header, contents]);
  };
  writeFileSync(new URL(kind + '.glb', directory), Buffer.concat([header, part(0x4e4f534a, json), part(0x004e4942, bin)]));
}

for (const kind of ['robot', 'astronaut']) character(kind);

