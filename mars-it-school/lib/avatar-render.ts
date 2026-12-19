import type { StudentAvatar } from './student-avatar';

type Part = { role: string; rgb: number[]; positions: Float32Array; indices: Uint16Array };
type AvatarDocument = {
  nodes: { name: string; mesh: number }[];
  meshes: { primitives: { attributes: { POSITION: number }; indices: number; material: number }[] }[];
  materials: { pbrMetallicRoughness: { baseColorFactor: number[] } }[];
  accessors: { bufferView: number; count: number }[];
  bufferViews: { byteOffset: number }[];
};

export function parseAvatar(buffer: ArrayBuffer): Part[] {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) throw new Error('Invalid avatar GLB');
  const jsonBytes = view.getUint32(12, true);
  const document = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonBytes))) as AvatarDocument;
  const binOffset = 28 + jsonBytes;
  return document.nodes.map(node => {
    const primitive = document.meshes[node.mesh].primitives[0];
    const position = document.accessors[primitive.attributes.POSITION];
    const faces = document.accessors[primitive.indices];
    return {
      role: node.name,
      rgb: document.materials[primitive.material].pbrMetallicRoughness.baseColorFactor.slice(0, 3),
      positions: new Float32Array(buffer, binOffset + document.bufferViews[position.bufferView].byteOffset, position.count * 3),
      indices: new Uint16Array(buffer, binOffset + document.bufferViews[faces.bufferView].byteOffset, faces.count),
    };
  });
}

const backgrounds = {
  space: [17, 29, 55], dawn: [255, 226, 170], ice: [203, 223, 249], orbit: [41, 68, 143], aurora: [28, 72, 65],
};
const suits = { cobalt: [0.19, 0.37, 0.84], amber: [0.94, 0.62, 0.14], mint: [0.19, 0.67, 0.53], violet:[0.58, 0.31, 0.83] };
const shoes = { ink: [0.16, 0.26, 0.46], cream: [0.9, 0.9, 0.84], scarlet: [0.75, 0.22, 0.27] };

export function drawAvatar(parts: Part[], avatar: StudentAvatar, angle: number, size: number, portrait = false) {
  const pixels = new Uint8ClampedArray(size * size * 4);
  const depth = new Float32Array(size * size);
  depth.fill(-Infinity);
  const background = backgrounds[avatar.background];
  for (let y = 0, cursor = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++, cursor += 4) {
      const u = x / size;
      const soft = Math.max(0, 1 - 1.4 * Math.hypot(u - 0.43, v - 0.32));
      const halo = Math.abs(Math.hypot(u - 0.5, v - 0.48) - 0.37) < 0.003 ? 7 : 0;
      const shadow = portrait ? 0 : Math.max(0, 1 - Math.hypot((u - 0.5) * 4, (v - 0.88) * 22)) * 38;
      const shift = soft * 31 + halo - shadow;
      pixels[cursor] = background[0] + shift;
      pixels[cursor + 1] = background[1] + shift;
      pixels[cursor + 2] = background[2] + shift;
      pixels[cursor + 3] = 255;
    }
  }
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const pitchSin = 0.145, pitchCos = Math.sqrt(1 - pitchSin ** 2);
  const scale = size * (portrait ? 0.64 : 0.294);
  const centerY = portrait ? 2.19 : 1.42;
  for (const part of parts) {
    if (part.role.startsWith('hat=') && part.role.slice(4) !== avatar.hat) continue;
    const gold=avatar.accessory==='goldbadge'&&part.role==='accessory=badge';
    if (part.role.startsWith('accessory=') && part.role.slice(10) !== avatar.accessory && !gold) continue;
    const color = part.role === 'suit' ? suits[avatar.suit] : part.role === 'shoes' ? shoes[avatar.shoes]
      : gold ? [1,0.69,0.17] : part.role === 'hat=cap' && part.rgb[2] > part.rgb[0] ? suits[avatar.suit] : part.rgb;
    const p = new Float32Array(part.positions.length);
    for (let j = 0; j < p.length; j += 3) {
      const x = part.positions[j], y = part.positions[j + 1] - centerY, z = part.positions[j + 2];
      const rotated = z * cos - x * sin;
      p[j] = size * 0.5 + (x * cos + z * sin) * scale;
      p[j + 1] = size * 0.5 - (y * pitchCos - rotated * pitchSin) * scale;
      p[j + 2] = (rotated * pitchCos + y * pitchSin) * scale;
    }
    for (let j = 0; j < part.indices.length; j += 3) {
      const a = part.indices[j] * 3, b = part.indices[j + 1] * 3, c = part.indices[j + 2] * 3;
      const ax = p[a], ay = p[a + 1], az = p[a + 2];
      const bx = p[b] - ax, by = p[b + 1] - ay, bz = p[b + 2] - az;
      const cx = p[c] - ax, cy = p[c + 1] - ay, cz = p[c + 2] - az;
      const area = bx * cy - by * cx;
      if (area > -0.04) continue;
      const nx = bz * cy - by * cz, ny = bz * cx - bx * cz, nz = -area;
      const norm = Math.hypot(nx, ny, nz);
      const lamp = Math.max(0, (-0.40 * nx + 0.55 * ny + 0.72 * nz) / norm);
      const rim = Math.max(0, (0.82 * nx + 0.2 * ny + 0.31 * nz) / norm);
      const specular = lamp ** 16 * (color[0] < 0.14 ? 67 : 21);
      const light = 0.48 + lamp * 0.48 + rim * 0.13;
      const red = color[0] * light * 255 + specular;
      const green = color[1] * light * 255 + specular;
      const blue = color[2] * light * 255 + specular;
      const left = Math.max(0, Math.floor(Math.min(ax, p[b], p[c])));
      const right = Math.min(size - 1, Math.ceil(Math.max(ax, p[b], p[c])));
      const top = Math.max(0, Math.floor(Math.min(ay, p[b + 1], p[c + 1])));
      const bottom = Math.min(size - 1, Math.ceil(Math.max(ay, p[b + 1], p[c + 1])));
      for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
        const u = ((x + 0.5 - ax) * cy - (y + 0.5 - ay) * cx) / area;
        const v = ((y + 0.5 - ay) * bx - (x + 0.5 - ax) * by) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = az + u * bz + v * cz;
        const index = y * size + x;
        if (z <= depth[index]) continue;
        depth[index] = z;
        pixels[index * 4] = red;
        pixels[index * 4 + 1] = green;
        pixels[index * 4 + 2] = blue;
      }
    }
  }
  return pixels;
}
