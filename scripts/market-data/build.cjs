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
//   public/market-data/item-filter.json category, type, classes, levels, gender of every item for the market filters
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

// ---- market filters (item-filter.json): category, type and sub type names, classes, levels, gender of every catalog item
// id -> [category (index in cats), type + 1, sub type + 1 (indexes in names, 0: none), class mask, item level,
//        required character level, gender + 1 (fashion; 0: any)]; trailing zeros are cut
// Categories are groups of elements.data lists; a list missing here goes to 'other'.
const CATEGORIES = {
    weapon: ['WEAPON_ESSENCE'],
    armor: ['ARMOR_ESSENCE'],
    jewelry: ['DECORATION_ESSENCE'],
    fashion: ['FASHION_ESSENCE'],
    flyer: ['FLYSWORD_ESSENCE', 'WINGMANWING_ESSENCE'],
    skill: ['SKILLTOME_ESSENCE'],
    stone: ['STONE_ESSENCE'],
    refine: ['REFINE_TICKET_ESSENCE', 'SHARPENER_ESSENCE'],
    medicine: ['MEDICINE_ESSENCE'],
    pharmacy: ['SKILLMATTER_ESSENCE'],
    charm: ['AUTOHP_ESSENCE', 'AUTOMP_ESSENCE'],
    material: ['MATERIAL_ESSENCE', 'ELEMENT_ESSENCE', 'FACTION_MATERIAL_ESSENCE'],
    // TASKNORMALMATTER_ESSENCE has no types: its dungeon sets are picked by id below (DUNGEONS) and typed by dungeon,
    // the rest is 'other'
    boss: [],
    // materials of the "Предмети для роботи на ринку" type, moved here below
    reputation: [],
    dye: ['DYE_TICKET_ESSENCE'],
    tract: ['BIBLE_ESSENCE'],
    ammo: ['PROJECTILE_ESSENCE', 'TOSSMATTER_ESSENCE'],
    rune: ['DAMAGERUNE_ESSENCE', 'ARMORRUNE_ESSENCE'],
    pet: ['PET_EGG_ESSENCE', 'PET_FOOD_ESSENCE', 'PET_FACETICKET_ESSENCE'],
    goblin: ['GOBLIN_ESSENCE', 'GOBLIN_EQUIP_ESSENCE', 'GOBLIN_EXPPILL_ESSENCE'],
    firework: ['FIREWORKS_ESSENCE', 'FIREWORKS2_ESSENCE'],
    quest: ['TASKMATTER_ESSENCE', 'TASKDICE_ESSENCE'],
    other: [],
};
const cats = Object.keys(CATEGORIES);
const catOfToken = new Map();
cats.forEach((c, k) => CATEGORIES[c].forEach((t) => catOfToken.set(t, k)));
// skill books are sorted into sub types named after the classes; the bits are those of character_combo_id
const CLASS_BITS = { 'Воїн': 0, 'Чарівник': 1, 'Друїд': 3, 'Перевертень': 4, 'Лучник': 6, 'Жрець': 7 };
const ALL_CLASSES = 0xFFFF;
const EQUIPMENT = new Set(['weapon', 'armor', 'jewelry', 'fashion', 'flyer']);
// type names the filters show differently from elements.data (the owner's wording); stone sub types are named by
// what the stone gives (weapon / armour). These names are used by stones only, so they are renamed everywhere.
const FILTER_RENAMES = {
    "Походження п'яти елементів": 'Яшма',
    'Фізичний клас': 'Фіз. атака і захист',
    'Магічний клас': 'Маг. атака і захист',
    'Швидкісний клас': 'Влучність і ухилення',
    'Рівень ЖС': 'ЖС',
    'Рівень МЕ': 'МЕ',
    'Різне': 'Особливі',
    "Пов'язка": 'Зачіска',
    'Гроші дешевшають, ціни падають': 'ДК',
    'Жовтий матеріал': 'Форми/Матеріали для вмінь',
    'Таємничий матеріал': 'Матеріали для вмінь',
    'Медичні матеріали': 'Трава',
    'Основні матеріали': 'Сировина/Ресурси',
    'Нові матеріали для виробництва': 'Ресурси Міста Сліз Неба',
    'Напівготове обладнання': 'Заготовки',
    'Поліпшення сили атаки': 'Фіз атака',
    'Поліпшення магічної сили': 'Маг атака',
    'Поліпшення захисту': 'Фіз захист',
    'Поліпшення заслону': 'Маг захист',
    ...Object.fromEntries(Array.from({ length: 10 }, (_, k) => [`Спеціальні товари Рів.${k + 1}`, `Рівень ${k + 1}`])),
};
const filterNames = [];
const filterNameIndex = new Map();
const nameRef = (text) => {
    const raw = String(text ?? '').trim();
    const name = FILTER_RENAMES[raw] ?? raw;
    if (!name) return 0;
    if (!filterNameIndex.has(name)) { filterNameIndex.set(name, filterNames.length); filterNames.push(name); }
    return filterNameIndex.get(name) + 1;
};
// renames of names that other lists use too: only in the given type list
const LIST_RENAMES = {
    FASHION_MAJOR_TYPE: { 'Чоботи': 'Взуття' }, // "Чоботи" is also a material sub type (boot forms)
};
// type list of a record: "<X>_MAJOR_TYPE" by id_major_type, "<X>_SUB_TYPE" (or GOBLIN_EQUIP_TYPE) by id_sub_type / id_type
const typeName = (t, field, i, l) => {
    const id = value(l, i, field);
    if (!id || id === '0') return 0;
    const base = t.replace('_ESSENCE', '');
    const lists = field === 'id_major_type' ? [`${base}_MAJOR_TYPE`] : [`${base}_SUB_TYPE`, `${base}_TYPE`];
    for (const name of lists) {
        const tl = listOf(name);
        const at = tl >= 0 ? elements.indexOfId(tl, id) : null;
        if (at === null) continue;
        const raw = String(value(tl, at, 'Name') ?? '').trim();
        return nameRef(LIST_RENAMES[name]?.[raw] ?? raw);
    }
    return 0;
};
// dungeon resources of TASKNORMALMATTER_ESSENCE by dungeon (ids are consecutive in elements.data; the owner named the sets):
// category 'boss', the dungeon is the type
const DUNGEONS = [
    // Клинок Цінь Тяня .. Дух Неба та Землі, Відомості про Бездушних
    ['Храм Сутінків', (id) => (id >= 15227 && id <= 15311) || (id >= 13632 && id <= 13637)],
    // Ціла шкіра дракона .. Уламки печатки снігового бога; нефрити інею й морозу (уламки, фрагменти, цілі)
    ['Місто Інея', (id) => (id >= 16576 && id <= 16636) || [16306, 16312, 16313, 16319, 16320, 16325].includes(id)],
    // камені пов'язаних душ, кристали, есенції, кремені; Природна квінтесенція, Затверділі ...
    ['Таємничий Місяць', (id) => (id >= 16443 && id <= 16468) || (id >= 16545 && id <= 16548)],
];
const filterItems = {};
cfg.lists.forEach((list, l) => {
    const t = token(l);
    if (!list.fields.includes('proc_type') || elements.list(l).readonly || NOT_ITEMS.has(t)) return;
    const has = (f) => list.fields.includes(f);
    const listCat = catOfToken.get(t) ?? cats.indexOf('other');
    elements.names(l).forEach((n, i) => {
        const id = String(n.id);
        if (!(id in items) || id in filterItems) return;
        const num = (f) => (has(f) ? Number(value(l, i, f)) || 0 : 0);
        let type = 0;
        let sub = 0;
        if (has('id_major_type')) {
            type = typeName(t, 'id_major_type', i, l);
            sub = typeName(t, 'id_sub_type', i, l);
        } else if (has('id_sub_type')) {
            type = typeName(t, 'id_sub_type', i, l);
        } else if (has('id_type')) {
            type = typeName(t, 'id_type', i, l);
        }
        // refining: the refine lists are its materials; the armour of the "Заточка" type is the refining item itself
        let cat = listCat;
        if (t === 'TASKNORMALMATTER_ESSENCE') {
            const set = DUNGEONS.find(([, has]) => has(Number(id)));
            if (set) {
                cat = cats.indexOf('boss');
                type = nameRef(set[0]);
            }
        }
        if (cats[cat] === 'refine') {
            type = nameRef('Матеріали');
            sub = 0;
        } else if (t === 'ARMOR_ESSENCE' && filterNames[type - 1] === 'Заточка') {
            cat = cats.indexOf('refine');
            sub = 0;
        } else if (t === 'MATERIAL_ESSENCE' && filterNames[type - 1] === 'Предмети для роботи на ринку') {
            // reputation items: a category of their own, without types
            cat = cats.indexOf('reputation');
            type = 0;
            sub = 0;
        }
        let mask = 0;
        if (EQUIPMENT.has(cats[cat])) mask = num('character_combo_id') || ALL_CLASSES;
        if (cats[cat] === 'skill') {
            const bit = CLASS_BITS[filterNames[type - 1]];
            mask = bit === undefined ? 0 : 1 << bit;
        }
        const level = num('level');
        const reqLevel = num('require_level') || num('require_player_level_min') || num('req_goblin_level');
        const gender = t === 'FASHION_ESSENCE' ? num('gender') + 1 : 0;
        const row = [cat, type, sub, mask, level, reqLevel, gender];
        while (row.length > 1 && row[row.length - 1] === 0) row.pop();
        filterItems[id] = row;
    });
});
const filterInfo = JSON.stringify({ cats, names: filterNames, items: filterItems });
fs.writeFileSync(path.join(OUT, 'item-filter.json'), filterInfo);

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

// ---- items with a page on db.valor.in.ua (https://github.com/dmytro-vorobei/valor-pw-database):
// it makes /item/{id} for these lists (getItemByIdRoutes), skipping weapons, armor and jewelry of a few
// service major types (SKIP_TYPE_IDS). Kept as [from, to] id ranges of catalog items.
const DB_LISTS = ['WEAPON', 'ARMOR', 'DECORATION', 'TASKMATTER', 'TASKNORMALMATTER', 'STONE', 'ELEMENT', 'MATERIAL',
    'TASKDICE', 'SKILLTOME', 'FLYSWORD', 'MEDICINE', 'AUTOHP', 'AUTOMP', 'FASHION', 'PET', 'PET_EGG', 'PET_FOOD',
    'DOUBLE_EXP', 'TRANSMITSCROLL', 'REFINE_TICKET', 'SKILLMATTER', 'REVIVESCROLL', 'BIBLE', 'FACEPILL', 'DAMAGERUNE',
    'FIREWORKS'].map((t) => `${t}_ESSENCE`);
const DB_SKIP_MAJOR = new Set(['291', '23749', '25333', '21213']);
const dbIds = new Set();
for (const t of DB_LISTS) {
    const l = listOf(t);
    if (l < 0) continue;
    const typed = cfg.lists[l].fields.includes('id_major_type') && ['WEAPON_ESSENCE', 'ARMOR_ESSENCE', 'DECORATION_ESSENCE'].includes(t);
    elements.names(l).forEach((n, i) => {
        const id = String(n.id);
        if (!(id in items)) return;
        if (typed && DB_SKIP_MAJOR.has(String(value(l, i, 'id_major_type')))) return;
        dbIds.add(Number(id));
    });
}
const db = [];
for (const id of [...dbIds].sort((x, y) => x - y)) {
    const last = db[db.length - 1];
    if (last && last[1] === id - 1) last[1] = id;
    else db.push([id, id]);
}

const json = JSON.stringify({ tile: [tw, th], cols: SHEET_COLS, perSheet, items, db });
hash.update(json);
hash.update(info);
hash.update(filterInfo);
const v = hash.digest('hex').slice(0, 10);
fs.writeFileSync(path.join(OUT, 'items.json'), JSON.stringify({ v, tile: [tw, th], cols: SHEET_COLS, perSheet, items, db }));

console.log(`${count} items, ${usedTiles.size} icons in ${sheets} sheets -> ${path.relative(process.cwd(), OUT)} (v=${v})`);
