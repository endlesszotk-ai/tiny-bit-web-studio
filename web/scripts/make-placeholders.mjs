import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const SIZES = {
  barrel: [14, 18],
  bench: [30, 16],
  blacksmith_forge_anim: [384, 54],
  bush_flowers_pink: [22, 16],
  bush_green: [20, 16],
  campfire: [144, 26],
  cat_idle_left: [80, 16],
  cat_idle_right: [80, 16],
  cat_walk_left: [80, 16],
  cat_walk_right: [80, 16],
  chair_right: [16, 24],
  chair_up: [16, 24],
  chapel: [72, 120],
  chapel_night: [72, 120],
  crate: [16, 18],
  crate_small: [12, 14],
  fence_h: [16, 16],
  flag_banner: [132, 36],
  flowers_mixed: [16, 14],
  flowers_red: [16, 14],
  flowers_white_yellow: [16, 14],
  fountain_anim: [324, 50],
  ground_tileset: [256, 96],
  house_large_blue: [68, 66],
  house_large_red: [68, 66],
  inn: [94, 102],
  inn_night: [94, 102],
  lamp_post: [48, 34],
  laundry_line: [300, 32],
  mailbox: [10, 20],
  notice_board: [30, 30],
  shop_bakery: [52, 62],
  shop_potions: [52, 62],
  stump: [18, 14],
  table_round: [32, 26],
  tree_oak: [40, 52],
  tree_pine: [30, 54],
  tree_round_autumn: [40, 52],
  tree_round_blossom: [40, 52],
  water_tileset_animated: [256, 64],
  well: [32, 40],
};

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y += 1) {
    const dst = y * (1 + stride);
    raw[dst] = 0; // filter type None
    rgba.copy(raw, dst + 1, y * stride, (y + 1) * stride);
  }

  const idat = deflateSync(raw);
  return Buffer.concat([
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function pickFillColor(name) {
  if (name.endsWith('_night')) {
    return [56, 68, 92, 255];
  }
  if (name.includes('ground') || name.includes('bush') || name.includes('tree')) {
    return [96, 152, 88, 255];
  }
  if (name.includes('water') || name.includes('fountain')) {
    return [72, 136, 196, 255];
  }
  if (
    name.includes('house') ||
    name.includes('inn') ||
    name.includes('shop') ||
    name.includes('chapel') ||
    name.includes('forge')
  ) {
    return [186, 108, 82, 255];
  }
  return [214, 168, 88, 255];
}

function darken(color) {
  return [
    Math.floor(color[0] * 0.72),
    Math.floor(color[1] * 0.72),
    Math.floor(color[2] * 0.72),
    color[3],
  ];
}

function buildImage(name, width, height) {
  const isTileset = name.includes('tileset');
  const margin = !isTileset && (width < 32 || height < 32) ? 2 : 0;
  const innerWidth = width - margin * 2;
  const innerHeight = height - margin * 2;
  const fill = pickFillColor(name);
  const border = darken(fill);

  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    if (y < margin || y >= height - margin) {
      continue;
    }
    const ly = y - margin;
    for (let x = 0; x < width; x += 1) {
      if (x < margin || x >= width - margin) {
        continue;
      }
      const lx = x - margin;
      const isBorder =
        !isTileset &&
        (lx % 16 === 0 ||
          lx % 16 === 15 ||
          ly % 16 === 0 ||
          ly % 16 === 15 ||
          lx === innerWidth - 1 ||
          ly === innerHeight - 1);
      const color = isBorder ? border : fill;
      const offset = (y * width + x) * 4;
      rgba[offset] = color[0];
      rgba[offset + 1] = color[1];
      rgba[offset + 2] = color[2];
      rgba[offset + 3] = color[3];
    }
  }
  return encodePng(width, height, rgba);
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(scriptDir, '..', 'public', 'lab', 'town', 'art', 'sv');
mkdirSync(outDir, { recursive: true });

for (const [name, [width, height]] of Object.entries(SIZES)) {
  const png = buildImage(name, width, height);
  writeFileSync(join(outDir, `${name}.png`), png);
}
