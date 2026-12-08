'use strict';
// Item names and icons for the market page (public/market-data/; not public/market: that would clash with the /market page route).
//
// Put into scripts/market-data/source/ (not committed):
//   elements.data          - from the server (/home/gamed/config/elements.data)
//   iconlist_ivtrm.dds     - from the game client (surfaces/iconset), or an already converted iconlist_ivtrm.png
//   iconlist_ivtrm.txt     - from the game client (surfaces/iconset)
//   item_color.txt         - optional, from the game client (configs): item name colours for the market tooltip
// Then: node scripts/market-data/build.cjs
//
// Output:
//   public/market-data/items.json       { v, tile, cols, perSheet, items: { "<id>": ["<name>", <icon> | null, <name colour index>?] } }
//   public/market-data/item-info.json   equipment kinds, sub types, levels, name colours, stone and addon names, addon texts
//                                       (scripts/market-data/text/addons.ts, skillStr.ts) for the market tooltip
//   public/market-data/icons/<n>.png    icon sheets of cols x cols tiles; icon k is tile k % perSheet of sheet floor(k / perSheet)
// Only the tiles some item uses are kept, so the page loads just the sheets of the items it shows.
//
// Items are the records of every elements.data list with a proc_type field (as the admin panel's item search),
// except RECIPE_ESSENCE: recipes are not items, and their ids overlap the real items' (3368 is both a recipe
// "10-11 матеріалів для парних мечів" and the stone "Небесний божественний камінь"); the icon is the record's file_icon, else the icon of its sub type template one list up (as the original editor does).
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

// item name colours from the client's item_color.txt ("<id><TAB><colour index>" per line), optional;
// like the client, a repeated id is ignored; 0 (white) and missing ids are left out
const colorOf = new Map();
const colorFile = optional('item_color.txt');
if (colorFile) {
    for (const line of fs.readFileSync(colorFile, 'latin1').split(/\r?\n/)) {
        const m = /^\s*(\d+)\s+(\d+)/.exec(line);
        if (m && !colorOf.has(m[1])) colorOf.set(m[1], Number(m[2]));
    }
}

const items = {};
const usedTiles = new Map(); // atlas tile -> packed icon number
let count = 0;
const NOT_ITEMS = new Set(['RECIPE_ESSENCE']);
cfg.lists.forEach((list, l) => {
    if (!list.fields.includes('proc_type') || elements.list(l).readonly || NOT_ITEMS.has(list.name.replace(/^\d+\s*-\s*/, ''))) return;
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
        const color = colorOf.get(id);
        items[id] = color ? [name, icon, color] : [name, icon];
        count++;
    });
});

// ---- item copy details (market tooltip): kind, class mask, sub type, level of equipment; name colours; stone and addon names
const token = (l) => cfg.lists[l].name.replace(/^\d+\s*-\s*/, '');
const listOf = (t) => cfg.lists.findIndex((x, l) => token(l) === t);
const KINDS = { WEAPON_ESSENCE: 'w', ARMOR_ESSENCE: 'a', DECORATION_ESSENCE: 'd', FASHION_ESSENCE: 'f' };
// id -> [kind, class mask, sub type (index in subs, -1: none), template level, required strength, agility, energy,
//        short range of a ranged weapon (0: none), ammo type (index in subs, -1: none)]; trailing zeros are cut
const kinds = {};
const subs = [];
const subIndex = new Map();
const str = (text) => {
    const name = String(text ?? '').trim();
    if (!name) return -1;
    if (!subIndex.has(name)) { subIndex.set(name, subs.length); subs.push(name); }
    return subIndex.get(name);
};
const ammoList = listOf('PROJECTILE_TYPE');
for (const [t, k] of Object.entries(KINDS)) {
    const l = listOf(t);
    if (l < 0) continue;
    const subList = listOf(t.replace('_ESSENCE', '_SUB_TYPE'));
    elements.names(l).forEach((n, i) => {
        const id = String(n.id);
        if (id === '0' || id in kinds) return;
        const mask = Number(value(l, i, 'character_combo_id')) || 0;
        const subId = value(l, i, 'id_sub_type');
        const at = subList >= 0 && subId ? elements.indexOfId(subList, subId) : null;
        const sub = at !== null ? str(value(subList, at, 'Name')) : -1;
        const num = (f) => Number(value(l, i, f)) || 0;
        // ranged weapon (short_range_mode 0): the sub type's short range and the ammo it takes
        const ranged = k === 'w' && num('short_range_mode') === 0;
        const shortRange = ranged && at !== null ? Number(value(subList, at, 'attack_short_range')) || 0 : 0;
        const ammoId = k === 'w' ? num('require_projectile') : 0;
        const ammoAt = ammoId && ammoList >= 0 ? elements.indexOfId(ammoList, String(ammoId)) : null;
        const ammo = ammoAt !== null ? str(value(ammoList, ammoAt, 'Name')) : -1;
        const row = [k, mask, sub, num('level'), num('require_strength'), num('require_agility'), num('require_energy'), shortRange, ammo];
        while (row.length > 2 && (row[row.length - 1] === 0 || row[row.length - 1] === -1)) row.pop();
        kinds[id] = row;
        // the name colour of equipment not listed in item_color.txt (or listed as 0) is its template's fixed_props
        if (!colorOf.get(id) && num('fixed_props')) colorOf.set(id, num('fixed_props'));
    });
}
const colors = {};
for (const id of Object.keys(kinds)) if (colorOf.get(id)) colors[id] = colorOf.get(id);
// equipment coloured by fixed_props gets the colour in the catalog too
for (const id of Object.keys(kinds)) if (colorOf.get(id) && items[id] && !items[id][2]) items[id][2] = colorOf.get(id);
const stones = {};
const stoneList = listOf('STONE_ESSENCE');
if (stoneList >= 0) elements.names(stoneList).forEach((n, i) => {
    stones[n.id] = [n.name.trim(), String(value(stoneList, i, 'weapon_desc') ?? '').trim(), String(value(stoneList, i, 'armor_desc') ?? '').trim()];
});
const addons = {};
const addonList = listOf('EQUIPMENT_ADDON');
if (addonList >= 0) elements.names(addonList).forEach((n) => { const name = n.name.trim(); if (name) addons[n.id] = name; });
// game texts of addons (id -> line as the game shows it) and skill names, scripts/market-data/text/*.ts
const readTexts = (name) => {
    const map = {};
    for (const line of fs.readFileSync(path.join(__dirname, 'text', name), 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*(\d+)\s*:\s*"(.*)"\s*,?\s*(\/\/.*)?$/);
        if (m) map[m[1]] = m[2].replace(/\\(.)/g, '$1').trim();
    }
    return map;
};
const addonTexts = readTexts('addons.ts');
const skillNames = readTexts('skillStr.ts');
// skill addons (type 55) the texts miss: the skill's name by its id (param1)
const addonTypes = require('../../src/market/addon-types.json');
if (addonList >= 0) elements.names(addonList).forEach((n, i) => {
    const id = String(n.id);
    if (addonTypes[id] !== 55 || addonTexts[id]) return;
    const skill = skillNames[String(Number(value(addonList, i, 'param1')) || '')];
    if (skill) addonTexts[id] = skill;
});
const info = JSON.stringify({ kinds, subs, colors, stones, addons, addonTexts });
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'item-info.json'), info);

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
hash.update(info);
const v = hash.digest('hex').slice(0, 10);
fs.writeFileSync(path.join(OUT, 'items.json'), JSON.stringify({ v, tile: [tw, th], cols: SHEET_COLS, perSheet, items }));

console.log(`${count} items, ${usedTiles.size} icons in ${sheets} sheets -> ${path.relative(process.cwd(), OUT)} (v=${v})`);
