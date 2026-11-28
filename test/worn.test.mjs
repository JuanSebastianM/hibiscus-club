// Run with `node --test` from the repository root (Node 18+, no packages).
// Dressed dolls in high resolution (round 3, dist/worn.js, dist/worn-data.js, art/build_worn.py): the art,
// masks and no-arm side views on disk at the size the data says, the registration of each doll's new base
// to the old one, every outfit worn in all four views (the flat outfit path is gone), and the stand-in
// picture when one cannot load.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const read = name => readFileSync(new URL(name, dist), 'utf8');
const VIEWS = ['front', 'left', 'right', 'back'];
// block C2: bodies redrawn by the image model, fitted to the base at import (art/build_worn.py REDRAWN)
const REDRAWN = ['aqua-velour-tracksuit', 'baby-tee-cargo', 'black-flares-set', 'butterfly-satin-skirt', 'green-hibiscus-sundress',
  'lilac-satin-bow-dress', 'pink-velour-cargo', 'sarong-swimsuit', 'sequin-halter-dress', 'tankini-board-shorts',
  'puffer-vest-slip-dress', 'plaid-knit-vest-set', 'hoodie-dress-leg-warmers', 'denim-overall-dress'];
// block C3: their no-arm deliveries are not used (the puppet rebuilds the garment behind the arm)
const NOARM_UNUSED = ['puffer-vest-slip-dress', 'plaid-knit-vest-set', 'hoodie-dress-leg-warmers'];
// worn art there but not on by default (the puppet's side walk is not clean yet)
const NOT_DEFAULT = [];
const PILOT = ['tennis-dress', 'denim-jacket-skirt', 'crochet-cover-up', 'hibiscus-flares', ...REDRAWN];
// Little Me: the two Gemini outfits taken (the GPT base reduced to 512 x 1024, shipped at 1 px per doll px)
const LITTLE = ['ballet-wrap-set', 'beach-poncho', 'bear-onesie', 'denim-overalls', 'dino-romper', 'lilac-cord-pinafore',
  'mint-cardigan-dress', 'pink-gingham-bow-dress', 'rainbow-tutu-tee', 'raincoat-set', 'rash-guard-set', 'ruffle-swimsuit',
  'star-pajamas', 'tulle-party-dress', 'yellow-dot-dress'];
// Little Me outfits with worn art that stay on the old path by default (none)
const LITTLE_NOT_DEFAULT = [];
const OUTFITS = { adult: PILOT, little: LITTLE };
const HEIGHT = { adult: 873, little: 863 };

/* Every outfit of a doll in the catalog (items written inline and the second wardrobe's WORN_OUTFITS). */
function CATALOG_ADULT_OUTFITS(doll = 'adult') {
  const c = read('catalog.js'), ids = new Set();
  for (const m of c.matchAll(new RegExp(`\\{id:'([a-z-]+)',category:'outfit',dolls:\\['${doll}'\\]`, 'g'))) ids.add(m[1]);
  const worn = c.match(/^const WORN_OUTFITS=\[.*\];$/m)[0];
  for (const m of worn.matchAll(new RegExp(`\\['([a-z-]+)','${doll}'\\]`, 'g'))) ids.add(m[1]);
  return [...ids];
}
function wornData() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(read('worn-data.js') + '\nthis.WORN_DATA=WORN_DATA;', ctx);
  return ctx.WORN_DATA;
}
/* Width and height of a WebP file (VP8X, VP8L or VP8 header). */
function webpSize(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)] }
  return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
}
/* worn.js with the renderer it calls stubbed: `fail` makes every picture fail to load. */
function loadWorn({ search = '', fail = false, extra = '' } = {}) {
  const lru = () => { const m = new Map(); return { get: k => m.get(k), set: (k, v) => (m.set(k, v), v), clear: () => m.clear() } };
  const ctx = {
    location: { search }, console: { warn() {} },
    lruCache: lru, dollCaches: { doll: lru(), body: lru() },
    memo: (c, k, make) => { let p = c.get(k); if (!p) { p = Promise.resolve().then(make); c.set(k, p); p.catch(() => { if (c.get(k) === p) c.set(k, undefined) }) } return p },
    asset: src => (typeof fail === 'function' ? fail(src) : fail) ? Promise.reject(new Error('missing ' + src)) : Promise.resolve({ naturalWidth: 2, naturalHeight: 2 }),
    defaultLook: doll => ({ outfit: doll === 'little' ? 'yellow-dot-dress' : 'hibiscus-flares' }), setTimeout: () => 0,
    catalogItem: id => ({ id, tints: [], fit: { adult: Object.fromEntries(VIEWS.map(v => [v, { clip: {} }])) } }),
    dollView: () => ({ origin: [100, 145], art: 'x' }), bodyKey: (s, v) => s.outfit + '|' + v,
    spriteCanvas: () => Promise.resolve({ width: 397 }), shoeLayers: () => Promise.resolve(null),
    hairLayers: () => Promise.resolve({ back: null, front: null }), spriteItemLayer: () => Promise.resolve(null), clipSprite: () => Promise.resolve(null)
  };
  vm.createContext(ctx);
  vm.runInContext(extra + read('worn-data.js') + read('worn.js') + '\nthis.Worn=Worn;', ctx);
  return ctx.Worn;
}

test('the worn art is on disk at the size worn-data.js gives, with a garment mask, for all four views', () => {
  const D = wornData();
  assert.equal(D.scale, 2);
  for (const doll of ['adult', 'little']) {
  assert.deepEqual(Object.keys(D[doll]).sort(), [...OUTFITS[doll]].sort());
  for (const id of OUTFITS[doll]) for (const view of VIEWS) {
    const e = D[doll][id][view], k = e.k || D.scale;
    assert.ok(e, `${id} ${view}`);
    for (const f of [e.src, e.mask]) assert.ok(existsSync(new URL(f, dist)), f);
    if (doll === 'adult' && (view === 'left' || view === 'right')) {
      if (NOARM_UNUSED.includes(id)) assert.ok(!e.noarm, `${id} ${view} no no-arm file`);
      else {
      assert.ok(e.noarm && existsSync(new URL(e.noarm, dist)), `${id} ${view} no-arm garment`);
      assert.deepEqual(webpSize(readFileSync(new URL(e.noarm, dist))), [...e.size], `${id} ${view} no-arm size`);
      }
      if (e.sleeve) assert.deepEqual(webpSize(readFileSync(new URL(e.sleeve, dist))), [e.size[0] * k, e.size[1] * k], `${id} ${view} sleeve size`);
    }
    const [w, h] = webpSize(readFileSync(new URL(e.src, dist)));
    assert.deepEqual([w, h], [e.size[0] * k, e.size[1] * k], `${id} ${view} picture size`);
    assert.deepEqual(webpSize(readFileSync(new URL(e.mask, dist))), [...e.size], `${id} ${view} mask size`);
    // the picture covers the old base doll (397 x 873 front and back, about 182 wide from the side)
    assert.ok(e.at[1] <= 8 && e.at[1] + e.size[1] >= HEIGHT[doll] - 10, `${id} ${view} head to feet`);
    assert.ok(existsSync(new URL(D.thumbs[doll][id], dist)), `${id} card picture`);
  }
  }
});

test('the delivered sources are kept losslessly in art/source/round3', () => {
  for (const view of VIEWS) {
    for (const doll of ['adult', 'little']) assert.ok(existsSync(new URL(`art/source/round3/base-${doll}-${view}.webp`, root)), `base ${doll} ${view}`);
    for (const id of PILOT) assert.ok(existsSync(new URL(`art/source/round3/worn-adult-${id}-${view}.webp`, root)), `${id} ${view}`);
  }
  for (const id of PILOT) for (const view of ['left', 'right'])
    assert.ok(existsSync(new URL(`art/source/round3/worn-adult-${id}-${view}-noarm.webp`, root)), `${id} ${view} noarm`);
});

test('the default outfit (hibiscus flares) is worn with its sleeve layers, and floor-length trousers go over the shoes', () => {
  const e = wornData().adult['hibiscus-flares'];
  for (const view of ['left', 'right']) assert.ok(e[view].sleeve, `${view} sleeve layer`);
  const w = read('worn.js');
  assert.match(w, /function hemLayer\(/);
  assert.match(w, /if\(shoes\)put\('shoesFront',shoes\.front\);\n    \/\/ floor-length trousers: the hem over the shoes/);
  assert.match(readFileSync(new URL('art/build_worn.py', root), 'utf8'), /MIRROR = \{\("adult", "hibiscus-flares"\): \{"right": "left"\}\}/);
});

test('the redrawn bodies are fitted to the base at import: warp, head and hands from the base, one colour in every view', () => {
  const py = readFileSync(new URL('art/build_worn.py', root), 'utf8');
  for (const id of REDRAWN) assert.ok(py.includes(`"${id}"`), `${id} in REDRAWN`);
  assert.match(py, /def fit_redrawn\(/);
  assert.match(py, /def restore_from_base\(/);
  assert.match(py, /MATCH_COLOUR = \{\("adult", "sequin-halter-dress"\): "front",/);
  // sleeves cut from the fitted view, so the swinging sleeve is the still picture's fabric
  assert.match(py, /def sleeve_from_fitted\(/);
  const D = wornData().adult;
  for (const id of ['aqua-velour-tracksuit', 'black-flares-set', 'pink-velour-cargo', 'lilac-satin-bow-dress', 'butterfly-satin-skirt', 'baby-tee-cargo'])
    for (const view of ['left', 'right']) assert.ok(D[id][view].sleeve, `${id} ${view} sleeve layer`);
});

test('the garment behind the resting arms is rebuilt for the puppet, and puppet.js keeps it with the garment', () => {
  const w = read('worn.js'), p = read('puppet.js');
  assert.match(w, /function armFootprint\(/);
  assert.match(w, /function fillUnderArms\(/);
  assert.match(w, /out\[1\]\.fill=fill/);
  // puppet.js: no inpainting over it, its pixels never go with the arm, the rebuilt skirt lies under the arms
  assert.match(p, /inpaintUnder\(d,L\.fill\?/);
  assert.match(p, /if\(L\.fill\)for\(let i=0;i<lb\.length;i\+\+\)if\(L\.fill\[i\]/);
  assert.match(p, /groups\.skirtUnder/);
});

test('each doll\'s new base registers to her old one: one scale, and every region within half a doll pixel', () => {
  for (const doll of ['adult', 'little']) for (const view of VIEWS) {
    const r = wornData().reg[doll][view];
    assert.ok(r.a > 3.1 && r.a < 3.3, `${doll} ${view} scale ${r.a}`);
    assert.ok(Math.abs(r.regions.headScale - 1) < .01, `${view} head scale ${r.regions.headScale}`);
    for (const [name, m] of Object.entries(r.regions)) {
      if (name === 'headScale') continue;
      assert.ok(Math.hypot(...m.shift) <= .5, `${view} ${name} shift ${m.shift}`);
      assert.ok(m.edge < 1.5, `${view} ${name} edge ${m.edge}`);
    }
  }
});

test('every outfit is worn art in every view, for its own doll only (the flat outfit path is gone)', () => {
  const W = loadWorn();
  for (const doll of ['adult', 'little']) {
    const ids = CATALOG_ADULT_OUTFITS(doll);
    assert.deepEqual([...ids].sort(), [...OUTFITS[doll]].sort(), `${doll}: the catalog's outfits are the worn ones`);
    for (const id of ids) for (const view of VIEWS) assert.ok(W.use({ doll, outfit: id }, view), `${doll} ${id} ${view}`);
    assert.equal(W.portraitScale({ doll, outfit: ids[0] }), 2);
  }
  assert.equal(W.use({ doll: 'little', outfit: 'tennis-dress' }, 'front'), null);
  // no switch back to flat sprites, and their files are gone
  const w = read('worn.js'), c = read('catalog.js');
  assert.doesNotMatch(w, /worn=0|worn=1|setEnabled/);
  assert.doesNotMatch(c, /outfits-(adult|little)|fit_views|VFX|NECK_BEHIND/);
  for (const dir of ['assets/items/outfits-adult', 'assets/items/outfits-little', 'assets/items/views/outfits-adult', 'assets/items/views/outfits-little'])
    assert.ok(!existsSync(new URL(dir, dist)), `${dir} removed`);
  for (const doll of ['adult', 'little']) for (const id of OUTFITS[doll]) {
    assert.ok(!existsSync(new URL(`assets/wear/thumbs/${id}.webp`, dist)), `${id}: no flat card picture`);
    for (const view of VIEWS) assert.ok(!existsSync(new URL(`assets/wear/${id}-${view}.webp`, dist)), `${id} ${view}: no flat sprite`);
  }
});

test('when a worn picture cannot load she is never left without an outfit: retry, then a stand-in picture', async () => {
  const asked = [];
  const W = loadWorn({ fail: src => (asked.push(src), true) });
  const shot = { doll: 'adult', outfit: 'tennis-dress', outfitTint: 'mint', hair: 'long-waves', shoes: 'none', necklace: 'none', earrings: 'none', clip: 'none' };
  await assert.rejects(W.ops(shot, 'left'), /no worn picture/, 'nothing at all to draw: an error, never a bald or flat doll');
  const D = wornData(), worn = src => asked.indexOf(src);
  const own = worn(D.adult['tennis-dress'].left.src), def = worn(D.adult['hibiscus-flares'].left.src),
    ownFront = worn(D.adult['tennis-dress'].front.src), defFront = worn(D.adult['hibiscus-flares'].front.src);
  assert.ok(own >= 0 && asked.filter(x => x === D.adult['tennis-dress'].left.src).length === 2, 'her own picture, asked for twice');
  assert.ok(own < def && def < ownFront && ownFront < defFront, 'then the default outfit in that view, her outfit from the front, the default from the front');
  assert.equal(W.use(shot, 'left'), null, 'a picture that failed is not asked for again at once');
  // the renderer: dollOps is worn.js, and a stand-in is not kept in the doll cache
  const p = read('portrait.js');
  assert.match(p, /async function dollOps\(shot,view\)\{return Worn\.ops\(shot,view\)\}/);
  assert.match(p, /if\(fallback\)setTimeout\(\(\)=>dollCaches\.doll\.set\(key,undefined\),0\)/);
  assert.doesNotMatch(p, /function outfitLayer|function coverBodysuit|function bareThighs/);
});

test('the renderer composes at 2x for worn art, and the pages load worn.js after portrait.js', () => {
  const p = read('portrait.js');
  assert.match(p, /function composeDoll\(raw,view='front',scale=1\)/);
  assert.match(p, /Worn\.portraitScale\(shot\)/);
  for (const page of ['dist/index.html', 'art/lab.html', 'art/puppet-lab.html']) {
    const html = readFileSync(new URL(page, root), 'utf8');
    const i = html.indexOf('portrait.js'), d = html.indexOf('worn-data.js'), w = html.indexOf('worn.js"');
    assert.ok(i > 0 && d > i && w > d, `${page} loads worn-data.js and worn.js after portrait.js`);
  }
  // worn.js never touches the save
  assert.doesNotMatch(read('worn.js'), /localStorage|hibiscus-club-v1/);
});

/* The colour maths of portrait.js (rgbToHsl, hslToRgb, hueDist, hueWeight, tintCanvas) on plain pixel buffers. */
function colourCode() {
  const src = read('portrait.js');
  const pick = re => src.match(re)[0] + '\n';
  return pick(/^function rgbToHsl\(r,g,b\)\{[\s\S]*?\n\}/m) + pick(/^function hslToRgb\(h,s,l\)\{[\s\S]*?\n\}/m) +
    pick(/^const hueDist=.*$/m) + pick(/^function hueWeight\(h,range,feather=12\)\{[\s\S]*?\n\}/m) + pick(/^function tintCanvas\(src,t\)\{[\s\S]*?\n\}/m);
}
function colourMaths() {
  const code = colourCode();
  const ctx = {
    makeCanvas: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    ctx2d: c => ({ drawImage: s => c.data.set(s.data), getImageData: () => ({ data: c.data }), putImageData: im => { c.data = im.data } })
  };
  vm.createContext(ctx);
  vm.runInContext(code + 'this.rgbToHsl=rgbToHsl;this.hueDist=hueDist;this.tintCanvas=tintCanvas;', ctx);
  return ctx;
}

test('every colourway recolours its garment on the worn path, front and side (test/fixtures/worn-garment.json)', () => {
  const { rgbToHsl, hueDist, tintCanvas } = colourMaths();
  const ctx = { location: { hostname: 'x' }, navigator: { languages: ['en'] }, localStorage: { getItem: () => null },
    window: { dispatchEvent() {} }, document: { readyState: 'complete', addEventListener() {}, querySelectorAll: () => [] }, console };
  vm.createContext(ctx);
  vm.runInContext(read('i18n.js') + read('hair-fit.js') + read('catalog.js') + '\nthis.CATALOG=CATALOG;', ctx);
  const samples = JSON.parse(readFileSync(new URL('test/fixtures/worn-garment.json', root), 'utf8'));
  const D = wornData(), broken = [];
  let checked = 0;
  for (const doll of ['adult', 'little']) for (const id of Object.keys(D[doll])) {
    const tints = (ctx.CATALOG.items[id]?.tints || []).filter(t => t.id !== 'original');
    if (!tints.length) continue;
    assert.ok(samples[doll]?.[id], `${doll} ${id}: garment samples (run art/worn_samples.py)`);
    for (const view of ['front', 'left']) {
      const hex = samples[doll][id][view], n = hex.length / 6, px = new Uint8ClampedArray(n * 4);
      for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) px[i * 4 + c] = parseInt(hex.substr(i * 6 + c * 2, 2), 16); px[i * 4 + 3] = 255 }
      for (const t of tints) {
        const out = tintCanvas({ width: n, height: 1, data: px }, t).data;
        let moved = 0, coloured = 0;
        for (let i = 0; i < n; i++) {
          const a = rgbToHsl(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]), b = rgbToHsl(out[i * 4], out[i * 4 + 1], out[i * 4 + 2]);
          if (a[1] < .12) continue; coloured++;
          if (hueDist(a[0], b[0]) > 15 || Math.abs(a[2] - b[2]) > .08) moved++;
        }
        checked++;
        // at least a third of the garment's coloured pixels change (a print keeps its flowers, a top its trousers)
        if (!coloured || moved / coloured < .33) broken.push(`${doll} ${id} ${view} ${t.id} ${coloured ? (moved / coloured).toFixed(2) : 'no colour'}`);
      }
    }
  }
  assert.ok(checked > 60, `${checked} colourways checked`);
  assert.deepEqual(broken, []);
});

test('the colourway never takes her skin: a skin-coloured patch reaching the garment rim, never a yellow garment', () => {
  const Worn = loadWorn({ extra: colourCode() });
  const W = 60, H = 40, td = new Uint8ClampedArray(W * H * 4), od = new Uint8ClampedArray(W * H * 4);
  const SKIN = [196, 132, 96], YELLOW = [236, 196, 70];
  // her skin all round, a yellow garment block in the middle (x 10..49, y 8..31) whose mask also took in
  // skin: a strip from its rim into it (a bare shoulder), and one pixel deep inside (a skin-toned print)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, g = x >= 10 && x < 50 && y >= 8 && y < 32;
    const c = g ? ((x <= 20 && y === 20) || (x === 30 && y === 20) ? SKIN : YELLOW) : SKIN;
    od.set([...c, 255], i); td.set([0, 0, 255, g ? 255 : 0], i);
  }
  Worn.keepSkin(td, od, W, H, 1);
  const alpha = (x, y) => td[(y * W + x) * 4 + 3];
  for (let x = 10; x <= 20; x++) assert.equal(alpha(x, 20), 0, `the skin strip from the rim is not garment (${x})`);
  assert.equal(alpha(30, 20), 255, 'deep inside the garment the colourway stays');
  for (let y = 8; y < 32; y++) for (let x = 10; x < 50; x++) if (!(x <= 20 && y === 20)) assert.equal(alpha(x, y), 255, `yellow kept at ${x},${y}`);
});
