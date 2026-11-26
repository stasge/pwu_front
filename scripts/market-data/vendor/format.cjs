// Copied unchanged from pw-admin-panel src/tools/elements/format.js (elements.data reader).
'use strict';
// elements.data (Perfect World, sELedit layout) reader/editor. Every field has a fixed size, so the
// file is never re-laid-out: edits patch bytes in place and untouched bytes round-trip exactly.

const FIXED = { int16: 2, int32: 4, int64: 8, float: 4, double: 8 };
const CONV_PATTERN = Buffer.from('facedata\\', 'latin1');
const CONV_TAIL = 72; // the list after TALK_PROC starts with count + ID + Name(64) before its first "facedata\" path
const MAX_VERSION = 190; // >= 191 adds per-list type/size headers; not needed for v145
const gbk = new TextDecoder('gbk');

// "ListName.TOKEN=Display name" lines of the original editor's list-names.ini
function parseListNames(text) {
  const out = {};
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = /^ListName\.([^=]+)=(.*)$/.exec(line);
    if (m) out[m[1].trim()] = m[2].trim();
  }
  return out;
}

function parseCfg(text, titles = {}) {
  const lines = text.split(/\r?\n/);
  let i = 0;
  const listCount = parseInt(lines[i++], 10);
  const conversationIndex = parseInt(lines[i++], 10);
  const lists = [];
  for (let n = 0; n < listCount; n++) {
    while (i < lines.length && lines[i] === '') i++;
    const name = lines[i++];
    const offset = lines[i++];
    const fields = lines[i++].split(';');
    const types = lines[i++].split(';');
    if (n !== conversationIndex && fields.length !== types.length) throw new Error(`cfg: field/type count mismatch in ${name}`);
    const token = name.replace(/^\d+ - /, '');
    lists.push({ name, title: titles[token] ?? token, offset: offset === 'AUTO' ? 'AUTO' : parseInt(offset, 10), fields, types });
  }
  return { conversationIndex, lists };
}

function parseType(t) {
  const [kind, n] = t.split(':');
  const size = n === undefined ? FIXED[kind] : Number(n);
  const ok = n === undefined ? kind in FIXED : ['byte', 'string', 'wstring'].includes(kind);
  if (!ok || !(size > 0)) throw new Error(`cfg: bad type ${t}`);
  return { kind, size };
}

function f32str(v) {
  if (!Number.isFinite(v)) return String(v);
  for (let p = 1; p <= 9; p++) {
    const s = v.toPrecision(p);
    if (Math.fround(+s) === v) return String(+s);
  }
  return String(v);
}

function decode(buf, o, f) {
  switch (f.kind) {
    case 'int16': return String(buf.readInt16LE(o));
    case 'int32': return String(buf.readInt32LE(o));
    case 'int64': return String(buf.readBigInt64LE(o));
    case 'float': return f32str(buf.readFloatLE(o));
    case 'double': return String(buf.readDoubleLE(o));
    case 'byte': return buf.subarray(o, o + f.size).toString('hex');
    case 'wstring': return buf.toString('utf16le', o, o + f.size).split('\0')[0];
    default: return gbk.decode(buf.subarray(o, o + f.size)).split('\0')[0];
  }
}

// shortcut: string:N fields accept ASCII only when edited (no GBK encoder in Node), unchanged GBK values are preserved
function encode(f, s) {
  const out = Buffer.alloc(f.size);
  const bad = (m) => { throw new RangeError(m); };
  switch (f.kind) {
    case 'int16':
    case 'int32': {
      if (!/^-?\d+$/.test(s)) bad('integer expected');
      const n = Number(s);
      const lim = 2 ** (f.size * 8 - 1);
      if (n < -lim || n >= lim) bad('out of range');
      if (f.size === 2) out.writeInt16LE(n); else out.writeInt32LE(n);
      break;
    }
    case 'int64': {
      if (!/^-?\d+$/.test(s)) bad('integer expected');
      const n = BigInt(s);
      if (BigInt.asIntN(64, n) !== n) bad('out of range');
      out.writeBigInt64LE(n);
      break;
    }
    case 'float':
    case 'double': {
      const n = s.trim() === '' ? NaN : Number(s);
      if (!Number.isFinite(n)) bad('number expected');
      if (f.kind === 'float') {
        if (!Number.isFinite(Math.fround(n))) bad('out of range');
        out.writeFloatLE(n);
      } else out.writeDoubleLE(n);
      break;
    }
    case 'byte': {
      const h = s.replace(/[\s:-]/g, '');
      if (!/^[0-9a-fA-F]*$/.test(h) || h.length !== f.size * 2) bad(`${f.size} bytes of hex expected`);
      Buffer.from(h, 'hex').copy(out);
      break;
    }
    case 'wstring': {
      if (s.includes('\0')) bad('NUL not allowed');
      const b = Buffer.from(s, 'utf16le');
      if (b.length > f.size - 2) bad(`max ${(f.size - 2) / 2} characters`);
      b.copy(out);
      break;
    }
    default: {
      if (!/^[\x01-\x7f]*$/.test(s)) bad('ASCII only');
      if (s.length > f.size - 1) bad(`max ${f.size - 1} characters`);
      out.write(s, 'latin1');
    }
  }
  return out;
}

class ElementsFile {
  // Every list is a sequence of items {b: current bytes, o: bytes on disk (null for new items), u: last user}.
  // Buffers are never mutated, so "pending" is simply the diff between items and base (the last saved state).
  constructor(buf, cfg) {
    this.buf = buf;
    this.version = buf.readInt16LE(0);
    this.signature = buf.readInt16LE(2);
    if (this.version > MAX_VERSION) throw new Error(`elements.data version ${this.version} is not supported (max ${MAX_VERSION})`);
    const towerIndex = 100; // NPC_WAR_TOWERBUILD_SERVICE for versions < 191
    let pos = 4;
    this.lists = cfg.lists.map((def, index) => {
      const L = {
        index, name: def.name, title: def.title, readonly: false, fields: [], items: [], base: [], prefix: null, blob: null, elemSize: 0,
        get count() { return this.readonly ? 1 : this.items.length; },
      };
      const start = pos;
      if (def.offset === 'AUTO') {
        if (index !== 20 && index !== towerIndex) throw new Error(`cfg: AUTO offset unsupported for list ${index}`);
        pos += (index === 20 ? 12 : 8) + buf.readInt32LE(pos + 4);
      } else pos += def.offset;
      L.prefix = buf.subarray(start, pos);
      if (index === cfg.conversationIndex) {
        const at = buf.indexOf(CONV_PATTERN, pos);
        if (at < 0) throw new Error('conversation list end marker not found');
        L.readonly = true;
        L.elemSize = at - CONV_TAIL - pos;
        L.blob = buf.subarray(pos, pos + L.elemSize);
        L.fields = [{ name: 'raw', kind: 'byte', size: L.elemSize, off: 0 }];
        pos += L.elemSize;
        return L;
      }
      let off = 0;
      L.fields = def.fields.map((name, k) => {
        const t = parseType(def.types[k]);
        const f = { name, ...t, off };
        off += t.size;
        return f;
      });
      L.elemSize = off;
      const count = buf.readInt32LE(pos);
      pos += 4;
      if (count < 0 || pos + count * off > buf.length) throw new Error(`schema mismatch in list ${index} ${def.name}`);
      for (let i = 0; i < count; i++) {
        const e = buf.subarray(pos + i * off, pos + (i + 1) * off);
        L.items.push({ b: e, o: e, u: '' });
      }
      L.base = L.items.slice();
      pos += count * off;
      return L;
    });
    this.end = pos;
    this.trailing = buf.length - pos;
    this.dirty = new Set(); // lists with structural or field edits
    this._names = new Map();
  }

  list(l) {
    const L = this.lists[l];
    if (!L) throw new RangeError('no such list');
    return L;
  }

  _editable(l, i) {
    const L = this.list(l);
    if (L.readonly) throw new RangeError('this list is read-only');
    if (i !== undefined && (!Number.isInteger(i) || i < 0 || i >= L.items.length)) throw new RangeError('no such item');
    return L;
  }

  _item(L, i) {
    if (L.readonly ? i !== 0 : !Number.isInteger(i) || i < 0 || i >= L.items.length) throw new RangeError('no such item');
  }

  _bytes(L, i) {
    return L.readonly ? L.blob : L.items[i].b;
  }

  _touch(L) {
    this.dirty.add(L.index);
    this._names.delete(L.index);
  }

  _idField(L) {
    return L.fields.find((f) => f.name === 'ID') ?? L.fields[0];
  }

  _label(L, b) {
    const idf = this._idField(L);
    const nf = L.fields.find((f) => f.name === 'Name');
    return { id: decode(b, idf.off, idf), name: nf ? decode(b, nf.off, nf) : '' };
  }

  summary() {
    return this.lists.map((L) => ({ index: L.index, name: L.name, title: L.title, count: L.count, readonly: L.readonly, fields: L.fields.length }));
  }

  names(l) {
    let n = this._names.get(l);
    if (!n) {
      const L = this.list(l);
      n = L.readonly ? [] : L.items.map((it) => this._label(L, it.b));
      this._names.set(l, n);
    }
    return n;
  }

  // Items of one list whose ID or Name contains q (case-insensitive); empty q matches all.
  items(l, q = '', offset = 0, limit = 100) {
    const L = this.list(l);
    if (L.readonly) return { total: 1, items: [{ index: 0, id: '', name: `(raw conversation data, ${L.elemSize} bytes)` }] };
    const needle = q.trim().toLowerCase();
    const hits = [];
    this.names(l).forEach((n, index) => {
      if (!needle || n.id.includes(needle) || n.name.toLowerCase().includes(needle)) hits.push({ index, ...n });
    });
    const items = hits.slice(offset, offset + limit).map((h) => {
      const it = L.items[h.index];
      return { ...h, edited: it.b !== it.o };
    });
    return { total: hits.length, items };
  }

  // Field values of one list that pass test(value, field): the given field names (all when null), up to limit cells as { index, field, value }
  scan(l, names, test, limit) {
    const L = this.list(l);
    if (L.readonly) return [];
    const fields = names ? L.fields.filter((f) => names.has(f.name)) : L.fields;
    const out = [];
    for (let i = 0; i < L.items.length && out.length < limit; i++) {
      const b = L.items[i].b;
      for (const f of fields) {
        const value = decode(b, f.off, f);
        if (test(value, f) && out.push({ index: i, field: f.name, value }) >= limit) break;
      }
    }
    return out;
  }

  search(q, limit = 100) {
    const needle = q.trim().toLowerCase();
    const out = [];
    if (!needle) return out;
    for (const L of this.lists) {
      if (L.readonly) continue;
      const names = this.names(L.index);
      for (let i = 0; i < names.length && out.length < limit; i++) {
        const n = names[i];
        if (n.id.includes(needle) || n.name.toLowerCase().includes(needle)) out.push({ list: L.index, listName: L.name, index: i, ...n });
      }
    }
    return out;
  }

  getItem(l, i) {
    const L = this.list(l);
    this._item(L, i);
    const b = this._bytes(L, i);
    const o = L.readonly ? b : L.items[i].o;
    return {
      list: l,
      listName: L.name,
      listTitle: L.title,
      index: i,
      readonly: L.readonly,
      isNew: !L.readonly && o === null,
      fields: L.fields.map((f) => ({
        name: f.name,
        type: ['byte', 'string', 'wstring'].includes(f.kind) ? `${f.kind}:${f.size}` : f.kind,
        value: decode(b, f.off, f),
        changed: o !== null && decode(b, f.off, f) !== decode(o, f.off, f),
      })),
    };
  }

  getValue(l, i, field) {
    const L = this.list(l);
    this._item(L, i);
    const f = L.fields.find((x) => x.name === field);
    if (!f) throw new RangeError(`unknown field ${field}`);
    return decode(this._bytes(L, i), f.off, f);
  }

  raw(l, i) {
    const L = this._editable(l, i);
    return Buffer.from(L.items[i].b);
  }

  // Applies {field: "text"} atomically (everything is validated before anything changes); true if anything changed.
  edit(l, i, changes, user = '') {
    const L = this._editable(l, i);
    const it = L.items[i];
    const next = Buffer.from(it.b);
    const idf = this._idField(L);
    let changed = false;
    for (const [name, val] of Object.entries(changes)) {
      const f = L.fields.find((x) => x.name === name);
      if (!f) throw new RangeError(`unknown field ${name}`);
      const str = String(val);
      if (decode(it.b, f.off, f) === str) continue; // keeps bytes after a string's NUL untouched
      let bytes;
      try { bytes = encode(f, str); } catch (e) { throw new RangeError(`${name}: ${e.message}`); }
      bytes.copy(next, f.off);
      const nw = decode(next, f.off, f);
      if (nw === decode(it.b, f.off, f)) { it.b.copy(next, f.off, f.off, f.off + f.size); continue; }
      if (f === idf && this.names(l).some((n, k) => k !== i && n.id === nw)) throw new RangeError(`${name}: ID ${nw} already exists in this list`);
      if (it.o && nw === decode(it.o, f.off, f)) it.o.copy(next, f.off, f.off, f.off + f.size);
      changed = true;
    }
    if (!changed) return false;
    it.b = it.o && next.equals(it.o) ? it.o : next;
    it.u = user;
    this._touch(L);
    return true;
  }

  // Appends a copy of item i with the next free ID (when the ID is an int32); returns the new index.
  clone(l, i, user = '') {
    const L = this._editable(l, i);
    const b = Buffer.from(L.items[i].b);
    const idf = this._idField(L);
    if (idf.kind === 'int32') {
      const max = this.names(l).reduce((m, n) => Math.max(m, Number(n.id)), 0);
      encode(idf, String(max + 1)).copy(b, idf.off);
    }
    L.items.push({ b, o: null, u: user });
    this._touch(L);
    return L.items.length - 1;
  }

  remove(l, i, user = '') {
    const L = this._editable(l, i);
    const [it] = L.items.splice(i, 1);
    it.u = user;
    this._touch(L);
  }

  insertAt(l, i, buf, user = '') {
    const L = this._editable(l);
    if (!Number.isInteger(i) || i < 0 || i > L.items.length) throw new RangeError('bad insert position');
    if (buf.length !== L.elemSize) throw new RangeError('item data has the wrong size');
    L.items.splice(i, 0, { b: Buffer.from(buf), o: null, u: user });
    this._touch(L);
  }

  // Where else an item's ID shows up as an int32 (other lists' non-ID fields): a hint, not proof.
  references(l, i, maxEntries = 30) {
    const L = this._editable(l, i);
    const idf = this._idField(L);
    if (idf.kind !== 'int32') return [];
    const id = L.items[i].b.readInt32LE(idf.off);
    if (id <= 0) return [];
    const out = [];
    for (const M of this.lists) {
      if (M.readonly) continue;
      const mid = this._idField(M);
      const fs = M.fields.filter((f) => f.kind === 'int32' && f !== mid);
      if (!fs.length) continue;
      const hits = new Map();
      M.items.forEach((it, k) => {
        if (M === L && k === i) return;
        for (const f of fs) {
          if (it.b.readInt32LE(f.off) !== id) continue;
          const h = hits.get(f.name) ?? { count: 0, samples: [] };
          h.count++;
          if (h.samples.length < 3) h.samples.push({ index: k, ...this._label(M, it.b) });
          hits.set(f.name, h);
        }
      });
      for (const [field, h] of hits) out.push({ list: M.index, listName: M.name, listTitle: M.title, field, ...h });
    }
    const idLike = (e) => (/(^|_)id(s)?(_|$)|goods|item|task|addon|recipe/i.test(e.field) ? 0 : 1);
    return out.sort((a, b) => idLike(a) - idLike(b)).slice(0, maxEntries); // ID-looking fields first; the rest is likely coincidence
  }

  // Undo one pending change as listed by pendingChanges(): {list, index, op?, field?}.
  restore(c) {
    const L = this._editable(c.list);
    if (c.op === 'add') {
      const it = L.items[c.index];
      if (!it || it.o !== null) throw new RangeError('no such new item');
      L.items.splice(c.index, 1);
      this._touch(L);
      return;
    }
    const it = L.base[c.index];
    if (!it) throw new RangeError('no such item');
    const at = L.items.indexOf(it);
    if (c.op === 'delete') {
      if (at >= 0) throw new RangeError('item is not deleted');
      const baseIdx = new Map(L.base.map((x, k) => [x, k]));
      let pos = 0;
      L.items.forEach((x, j) => { if (baseIdx.get(x) < c.index) pos = j + 1; });
      L.items.splice(pos, 0, it);
      this._touch(L);
      return;
    }
    if (at < 0) throw new RangeError('item is deleted: restore the delete first');
    const f = L.fields.find((x) => x.name === c.field);
    if (!f) throw new RangeError(`unknown field ${c.field}`);
    this.edit(c.list, at, { [c.field]: decode(it.o, f.off, f) });
  }

  // Diff against the last saved state, in the order a replay needs: per list field edits (saved
  // numbering), deletes (descending saved index), adds (ascending final index).
  pendingChanges() {
    const out = [];
    for (const l of [...this.dirty].sort((a, b) => a - b)) {
      const L = this.lists[l];
      const cur = new Set(L.items);
      const at = { list: l, listName: L.name };
      L.base.forEach((it, k) => {
        if (!cur.has(it) || it.b === it.o) return;
        const lab = this._label(L, it.b);
        for (const f of L.fields) {
          const old = decode(it.o, f.off, f);
          const nw = decode(it.b, f.off, f);
          if (old !== nw) out.push({ ...at, index: k, ...lab, field: f.name, old, new: nw, user: it.u });
        }
      });
      for (let k = L.base.length - 1; k >= 0; k--) {
        const it = L.base[k];
        if (!cur.has(it)) out.push({ ...at, op: 'delete', index: k, ...this._label(L, it.o), data: it.o.toString('hex'), user: it.u });
      }
      L.items.forEach((it, j) => {
        if (it.o === null) out.push({ ...at, op: 'add', index: j, ...this._label(L, it.b), data: it.b.toString('hex'), user: it.u });
      });
    }
    return out;
  }

  // Where a pendingChanges() entry lives in its list right now (field changes use saved numbering, which
  // shifts after deletes/adds); null for a deleted item, which no longer exists in the list.
  currentIndex(c) {
    const L = this.list(c.list);
    if (c.op === 'add') return c.index;
    if (c.op === 'delete') return null;
    const at = L.items.indexOf(L.base[c.index]);
    return at < 0 ? null : at;
  }

  // Index of the item with this ID in list l right now, or null (deleted, ID changed, no such list).
  indexOfId(l, id) {
    if (!this.lists[l] || this.lists[l].readonly) return null;
    const n = this.names(l);
    if (!n.ids) { n.ids = new Map(); n.forEach((x, i) => n.ids.has(String(x.id)) || n.ids.set(String(x.id), i)); } // cached with the names, dropped with them on edits
    return n.ids.get(String(id)) ?? null;
  }

  pendingCount() {
    return this.pendingChanges().length;
  }

  // discard() drops everything; discard(l, i) undoes edits of item i (or removes it if it is new).
  discard(l, i) {
    if (l === undefined) {
      for (const li of this.dirty) {
        const L = this.lists[li];
        for (const it of L.base) { it.b = it.o; it.u = ''; }
        L.items = L.base.slice();
        this._names.delete(li);
      }
      this.dirty.clear();
      return;
    }
    const L = this._editable(l, i);
    const it = L.items[i];
    if (it.o) { it.b = it.o; it.u = ''; } else L.items.splice(i, 1);
    this._touch(L);
  }

  // The file with only the pending changes of `users` applied (changes belong to the item's last editor), as a view with its
  // own pendingChanges()/serialize(). view.carry(next) puts everyone else's changes back on `next`, the re-parsed saved view.
  only(users) {
    const view = Object.create(this);
    const plan = new Map();
    view.lists = this.lists.map((L) => {
      if (!this.dirty.has(L.index)) return L;
      const cur = new Set(L.items);
      const baseIdx = new Map(L.base.map((x, k) => [x, k]));
      const seq = []; // items and deleted base items in file order
      let next = 0;
      const flush = (to) => { for (; next < to; next++) if (!cur.has(L.base[next])) seq.push(L.base[next]); };
      for (const it of L.items) {
        if (it.o !== null) { const k = baseIdx.get(it); flush(k); next = k + 1; }
        seq.push(it);
      }
      flush(L.base.length);
      const items = [];
      const base = [];
      const steps = [];
      for (const it of seq) {
        const isNew = it.o === null;
        const gone = !isNew && !cur.has(it);
        const use = users.has(it.u);
        if (isNew && !use) { steps.push({ it, skip: true }); continue; }
        const v = use ? it : { b: it.o, o: it.o, u: '' };
        if (!isNew) base.push(v);
        const keep = isNew || !(use && gone);
        if (keep) items.push(v);
        steps.push({ it, use, gone, isNew, pos: keep ? items.length - 1 : -1 });
      }
      plan.set(L.index, steps);
      return { ...L, items, base };
    });
    view.carry = (next) => {
      for (const [l, steps] of plan) {
        const N = next.lists[l];
        const out = [];
        for (const s of steps) {
          if (s.skip) { out.push({ b: s.it.b, o: null, u: s.it.u }); continue; }
          if (s.pos < 0) continue;
          const o = N.items[s.pos];
          if (!s.use && (s.it.b !== s.it.o || s.gone)) { if (s.it.b !== s.it.o) o.b = s.it.b; o.u = s.it.u; }
          if (!s.gone) out.push(o); // a deleted item the user did not select stays in base only, as a pending delete
        }
        N.items = out;
        next._touch(N);
      }
    };
    return view;
  }

  serialize() {
    const parts = [this.buf.subarray(0, 4)];
    for (const L of this.lists) {
      parts.push(L.prefix);
      if (L.readonly) { parts.push(L.blob); continue; }
      const count = Buffer.alloc(4);
      count.writeInt32LE(L.items.length);
      parts.push(count);
      for (const it of L.items) parts.push(it.b);
    }
    parts.push(this.buf.subarray(this.end));
    return Buffer.concat(parts);
  }
}

module.exports = { ElementsFile, parseCfg, parseListNames, parseType, encode, decode, f32str };
