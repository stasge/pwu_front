// Copied from pw-admin-panel src/tools/elements/icons.js (DDS decoder, PNG encoder, icon list parser); HttpError replaced by a local class.
'use strict';
// Item icons, as in the original editor: the game's icon atlas (iconlist_ivtrm.dds, DXT1/3/5) plus its layout file (iconlist_ivtrm.txt:
// tile width, tile height, rows, columns, then one icon file name per tile, GBK). The admin uploads both once; the atlas is converted to
// a PNG the browser can show and tiles are cut with CSS, so nothing else is decoded per icon.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

const gbk = new TextDecoder('gbk');

// 565 -> [r, g, b]
const rgb565 = (c) => [((c >> 11) & 31) * 255 / 31, ((c >> 5) & 63) * 255 / 63, (c & 31) * 255 / 31].map(Math.round);

function colorBlock(buf, o, out, ox, oy, w, alpha, dxt1) {
  const c0 = buf.readUInt16LE(o);
  const c1 = buf.readUInt16LE(o + 2);
  const p = [rgb565(c0), rgb565(c1)];
  const four = !dxt1 || c0 > c1; // DXT3/5 always use the 4-colour mode
  p.push(four ? p[0].map((v, k) => Math.round((2 * v + p[1][k]) / 3)) : p[0].map((v, k) => Math.round((v + p[1][k]) / 2)));
  p.push(four ? p[0].map((v, k) => Math.round((v + 2 * p[1][k]) / 3)) : [0, 0, 0]);
  const bits = buf.readUInt32LE(o + 4);
  for (let i = 0; i < 16; i++) {
    const [r, g, b] = p[(bits >> (2 * i)) & 3];
    const at = ((oy + (i >> 2)) * w + ox + (i & 3)) * 4;
    out[at] = r; out[at + 1] = g; out[at + 2] = b;
    out[at + 3] = alpha ? alpha[i] : dxt1 && !four && ((bits >> (2 * i)) & 3) === 3 ? 0 : 255;
  }
}

function alphaDxt5(buf, o) {
  const a0 = buf[o];
  const a1 = buf[o + 1];
  const t = [a0, a1];
  if (a0 > a1) for (let k = 1; k <= 6; k++) t.push(Math.round(((7 - k) * a0 + k * a1) / 7));
  else { for (let k = 1; k <= 4; k++) t.push(Math.round(((5 - k) * a0 + k * a1) / 5)); t.push(0, 255); }
  const bits = buf.readUIntLE(o + 2, 6);
  return Array.from({ length: 16 }, (_, i) => t[Math.floor(bits / 8 ** i) & 7]);
}

// first mip level of a DXT1/DXT3/DXT5 .dds -> { w, h, rgba }
function decodeDds(buf) {
  if (buf.length < 128 || buf.toString('latin1', 0, 4) !== 'DDS ') throw new HttpError(400, 'not a .dds file');
  const h = buf.readUInt32LE(12);
  const w = buf.readUInt32LE(16);
  const fourcc = buf.toString('latin1', 84, 88);
  const bpp = buf.readUInt32LE(88);
  if (fourcc === '\0\0\0\0' && (bpp === 32 || bpp === 24)) { // uncompressed RGB(A): channels picked by the header's bit masks
    if (!w || !h || w * h > 64e6 || buf.length < 128 + w * h * (bpp / 8)) throw new HttpError(400, 'bad .dds size');
    const shift = (m) => (m ? 31 - Math.clz32(m & -m) : 0);
    const masks = [92, 96, 100, 104].map((p) => buf.readUInt32LE(p)); // R, G, B, A
    const out = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const v = bpp === 32 ? buf.readUInt32LE(128 + i * 4) : buf.readUIntLE(128 + i * 3, 3);
      for (let k = 0; k < 3; k++) out[i * 4 + k] = (v & masks[k]) >>> shift(masks[k]);
      out[i * 4 + 3] = masks[3] ? (v & masks[3]) >>> shift(masks[3]) : 255;
    }
    return { w, h, rgba: out };
  }
  if (!['DXT1', 'DXT3', 'DXT5'].includes(fourcc)) throw new HttpError(400, `unsupported .dds format ${JSON.stringify(fourcc)} (need DXT1, DXT3 or DXT5)`);
  const size = fourcc === 'DXT1' ? 8 : 16;
  if (!w || !h || w % 4 || h % 4 || w * h > 64e6 || buf.length < 128 + (w / 4) * (h / 4) * size) throw new HttpError(400, 'bad .dds size');
  const out = Buffer.alloc(w * h * 4);
  let o = 128;
  for (let y = 0; y < h; y += 4) {
    for (let x = 0; x < w; x += 4, o += size) {
      if (fourcc === 'DXT1') colorBlock(buf, o, out, x, y, w, null, true);
      else if (fourcc === 'DXT5') colorBlock(buf, o + 8, out, x, y, w, alphaDxt5(buf, o), false);
      else colorBlock(buf, o + 8, out, x, y, w, Array.from({ length: 16 }, (_, i) => ((buf[o + (i >> 1)] >> ((i & 1) * 4)) & 15) * 17), false);
    }
  }
  return { w, h, rgba: out };
}

function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); // filter byte 0 at the start of each row
  const chunk = (type, data) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0);
    b.write(type, 4, 'latin1');
    data.copy(b, 8);
    b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 3 })), chunk('IEND', Buffer.alloc(0))]);
}

// "32\r\n32\r\n63\r\n128\r\nunknown.dds\r\n..." -> { tw, th, rows, cols, names }
function parseLayout(buf) {
  const lines = [];
  let from = 0;
  for (let i = 0; i <= buf.length; i++) {
    if (i === buf.length || buf[i] === 10) { lines.push(gbk.decode(buf.subarray(from, i)).replace(/\r$/, '')); from = i + 1; }
  }
  const [tw, th, rows, cols] = lines.slice(0, 4).map(Number);
  if (![tw, th, rows, cols].every((n) => Number.isInteger(n) && n > 0 && n < 100000)) throw new HttpError(400, 'bad icon list: the first 4 lines must be tile width, tile height, rows, columns');
  const names = lines.slice(4);
  while (names.length && names[names.length - 1] === '') names.pop();
  return { tw, th, rows, cols, names };
}

class Icons {
  constructor(dir) {
    this.dir = dir;
    this.layoutFile = path.join(dir, 'iconlist.txt');
    this.atlasFile = path.join(dir, 'atlas.png');
    this.load();
  }

  load() {
    this.layout = null;
    this.index = new Map(); // lower-case file name -> tile number (the first of equal names wins, like the original)
    if (!fs.existsSync(this.layoutFile) || !fs.existsSync(this.atlasFile)) return;
    this.layout = parseLayout(fs.readFileSync(this.layoutFile));
    this.layout.names.forEach((n, i) => this.index.has(n.toLowerCase()) || this.index.set(n.toLowerCase(), i));
    this.version = Math.floor(fs.statSync(this.atlasFile).mtimeMs);
    const head = fs.readFileSync(this.atlasFile).subarray(0, 24); // PNG IHDR: width and height. The list's row count can be lower than what fits in the atlas (63 rows in a 2048 px atlas)
    this.size = [head.readUInt32BE(16), head.readUInt32BE(20)];
  }

  // stores one uploaded file by its extension: .txt layout, .dds or .png atlas
  save(name, buf) {
    const ext = path.extname(name).toLowerCase();
    fs.mkdirSync(this.dir, { recursive: true });
    if (ext === '.txt') { parseLayout(buf); fs.writeFileSync(this.layoutFile, buf); }
    else if (ext === '.dds') { const d = decodeDds(buf); fs.writeFileSync(this.atlasFile, encodePng(d.w, d.h, d.rgba)); }
    else if (ext === '.png') { if (buf.toString('latin1', 1, 4) !== 'PNG') throw new HttpError(400, 'not a .png file'); fs.writeFileSync(this.atlasFile, buf); }
    else throw new HttpError(400, 'upload iconlist_ivtrm.txt and iconlist_ivtrm.dds (or .png)');
    this.load();
    return this.info();
  }

  info() {
    const L = this.layout;
    return L ? { loaded: true, tile: [L.tw, L.th], size: this.size, cols: L.cols, rows: L.rows, count: L.names.length, v: this.version } : { loaded: false, hasLayout: fs.existsSync(this.layoutFile), hasAtlas: fs.existsSync(this.atlasFile) };
  }

  // tile number of an icon path such as "Weapons\\sword.dds", or null
  find(file) {
    const name = String(file ?? '').trim().replace(/"/g, '').split(/[\\/]/).pop().toLowerCase();
    return /\.(dds|tga)$/.test(name) ? this.index.get(name) ?? null : null;
  }
}

module.exports = { Icons, decodeDds, encodePng, parseLayout };
