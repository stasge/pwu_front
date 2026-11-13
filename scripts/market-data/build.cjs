'use strict';
// Item names and icons for the market page (public/market-data/; not public/market: that would clash with the /market page route).
//
// Put into scripts/market-data/source/ (not committed):
//   elements.data          - from the server (/home/gamed/config/elements.data)
//   iconlist_ivtrm.dds     - from the game client (surfaces/iconset), or an already converted iconlist_ivtrm.png
//   iconlist_ivtrm.txt     - from the game client (surfaces/iconset)
// Then: node scripts/market-data/build.cjs
//
// Output:
//   public/market-data/items.json       { v, tile, cols, perSheet, items: { "<id>": ["<name>", <icon> | null] } }
//   public/market-data/icons/<n>.png    icon sheets of cols x cols tiles; icon k is tile k % perSheet of sheet floor(k / perSheet)
// Only the tiles some item uses are kept, so the page loads just the sheets of the items it shows.
//
// Items are the records of every elements.data list with a proc_type field (as the admin panel's item search);
// the icon is the record's file_icon, else the icon of its sub type template one list up (as the original editor does).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ElementsFile, parseCfg } = require('./vendor/format.cjs');
const { decodeDds, encodePng, parseLayout } = require('./vendor/icons.cjs');

const SOURCE = path.join(__dirname, 'source');
const OUT = path.join(__dirname, '..', '..', 'public', 'market-data');
const SHEET_COLS = 16; // 16 x 16 tiles per sheet (512 x 512 px for 32 px icons)

const need = (name) => {
    const file = path.join(SOURCE, name);
    if (!fs.existsSync(file)) throw new Error(`missing ${path.relative(process.cwd(), file)}`);
    return file;
};
const optional = (...names) => names.map((n) => path.join(SOURCE, n)).find((f) => fs.existsSync(f));

// ---- icon atlas
const layout = parseLayout(fs.readFileSync(need('iconlist_ivtrm.txt')));
const atlasFile = optional('iconlist_ivtrm.dds', 'iconlist_ivtrm.png');
if (!atlasFile) throw new Error('missing scripts/market-data/source/iconlist_ivtrm.dds');
if (atlasFile.endsWith('.png')) throw new Error('a .png atlas is not supported here, use iconlist_ivtrm.dds');
const atlas = decodeDds(fs.readFileSync(atlasFile));
const atlasCols = Math.floor(atlas.w / layout.tw);
const tileByName = new Map();
layout.names.forEach((n, i) => tileByName.has(n.toLowerCase()) || tileByName.set(n.toLowerCase(), i));
const tileOf = (file) => {
    const name = String(file ?? '').trim().replace(/"/g, '').split(/[\\/]/).pop().toLowerCase();
    return /\.(dds|tga)$/.test(name) ? tileByName.get(name) ?? null : null;
};

// ---- elements.data
const cfg = parseCfg(fs.readFileSync(path.join(__dirname, 'vendor', 'PW_1.5.3_v145.cfg'), 'utf8'));
const elements = new ElementsFile(fs.readFileSync(need('elements.data')), cfg);
const value = (l, i, f) => { try { return elements.getValue(l, i, f); } catch { return null; } };

const iconOf = (l, i, depth = 0) => {
    if (depth > 2 || !cfg.lists[l] || elements.list(l).readonly) return null;
    const fields = cfg.lists[l].fields;
    const field = ['file_icon', 'file_icon1'].find((x) => fields.includes(x));
    const own = field ? tileOf(value(l, i, field)) : null;
    if (own !== null) return own;
    const sub = fields.includes('id_sub_type') && l > 0 ? value(l, i, 'id_sub_type') : null;
    const at = sub && sub !== '0' ? elements.indexOfId(l - 1, sub) : null;
    return at !== null ? iconOf(l - 1, at, depth + 1) : null;
};

const items = {};
const usedTiles = new Map(); // atlas tile -> packed icon number
let count = 0;
cfg.lists.forEach((list, l) => {
    if (!list.fields.includes('proc_type') || elements.list(l).readonly) return;
    elements.names(l).forEach((n, i) => {
        const id = String(n.id);
        const name = n.name.trim();
        if (id in items || !name || id === '0') return;
        const tile = iconOf(l, i);
        let icon = null;
        if (tile !== null && tile < atlasCols * Math.floor(atlas.h / layout.th)) {
            if (!usedTiles.has(tile)) usedTiles.set(tile, usedTiles.size);
            icon = usedTiles.get(tile);
        }
        items[id] = [name, icon];
        count++;
    });
});

// ---- icon sheets
const tw = layout.tw;
const th = layout.th;
const perSheet = SHEET_COLS * SHEET_COLS;
const sheets = Math.ceil(usedTiles.size / perSheet);
fs.rmSync(path.join(OUT, 'icons'), { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'icons'), { recursive: true });
const hash = crypto.createHash('sha1');
const tiles = [...usedTiles.entries()].sort((a, b) => a[1] - b[1]);
for (let s = 0; s < sheets; s++) {
    const part = tiles.slice(s * perSheet, (s + 1) * perSheet);
    const rows = Math.ceil(part.length / SHEET_COLS);
    const w = SHEET_COLS * tw;
    const h = rows * th;
    const rgba = Buffer.alloc(w * h * 4);
    part.forEach(([tile], k) => {
        const sx = (tile % atlasCols) * tw;
        const sy = Math.floor(tile / atlasCols) * th;
        const dx = (k % SHEET_COLS) * tw;
        const dy = Math.floor(k / SHEET_COLS) * th;
        for (let y = 0; y < th; y++) {
            atlas.rgba.copy(rgba, ((dy + y) * w + dx) * 4, ((sy + y) * atlas.w + sx) * 4, ((sy + y) * atlas.w + sx + tw) * 4);
        }
    });
    const png = encodePng(w, h, rgba);
    hash.update(png);
    fs.writeFileSync(path.join(OUT, 'icons', `${s}.png`), png);
}

const json = JSON.stringify({ tile: [tw, th], cols: SHEET_COLS, perSheet, items });
hash.update(json);
const v = hash.digest('hex').slice(0, 10);
fs.writeFileSync(path.join(OUT, 'items.json'), JSON.stringify({ v, tile: [tw, th], cols: SHEET_COLS, perSheet, items }));

console.log(`${count} items, ${usedTiles.size} icons in ${sheets} sheets -> ${path.relative(process.cwd(), OUT)} (v=${v})`);
