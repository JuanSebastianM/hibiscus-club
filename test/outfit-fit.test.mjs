// Run with `node --test` from the repository root (Node 18+, no packages).
// How outfits are worn (catalog.js, dist/worn.js): every outfit of both dolls is dressed-doll art. The flat
// outfit sprites, their warps and the fixes they needed (necklines, cuffs, hoods, bodysuit repaints) are gone;
// each outfit is offered in every view, has its worn card picture, and old looks still read.
// The worn pictures themselves are checked in test/worn.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const dist = new URL('../dist/', import.meta.url);
const read = name => readFileSync(new URL(name, dist), 'utf8');

function load() {
  const ctx = {
    location: { hostname: 'x', search: '' }, navigator: { languages: ['en'] }, localStorage: { getItem: () => null },
    window: { dispatchEvent() {}, addEventListener() {} }, document: { readyState: 'complete', addEventListener() {}, querySelectorAll: () => [] },
    setTimeout: fn => fn(), Intl, console
  };
  vm.createContext(ctx);
  vm.runInContext(read('i18n.js') + read('i18n-es.js') + read('hair-fit.js') + read('catalog.js') + read('worn-data.js') +
    '\nthis.CATALOG=CATALOG;this.catalogOptions=catalogOptions;this.readLook=readLook;this.WORN_DATA=WORN_DATA;', ctx);
  return ctx;
}

test('every outfit is offered in every view, with its worn card picture, and no flat sprite or fit', () => {
  const ctx = load();
  for (const doll of ['adult', 'little']) {
    const all = ctx.CATALOG.itemList.filter(it => it.category === 'outfit' && it.dolls.includes(doll));
    assert.equal(all.length, doll === 'adult' ? 18 : 15);
    for (const view of ctx.CATALOG.views) assert.equal(ctx.catalogOptions('outfit', doll, view).length, all.length, `${doll} ${view}`);
    for (const it of all) {
      assert.deepEqual([...it.dolls], [doll], `${it.id} is for ${doll} only`);
      assert.equal(it.fit, undefined, `${it.id}: no flat fit`);
      assert.deepEqual({ ...it.art }, {}, `${it.id}: no flat sprites`);
      assert.equal(it.thumb, ctx.WORN_DATA.thumbs[doll][it.id], `${it.id}: the worn card picture`);
      assert.ok(existsSync(new URL(it.thumb, dist)), `${it.thumb} exists`);
      for (const view of ctx.CATALOG.views) assert.ok(ctx.WORN_DATA[doll][it.id][view], `${it.id} ${view}: worn picture`);
    }
  }
});

test('old looks read as before: a removed outfit falls back, colourways and hoods stay valid', () => {
  const ctx = load();
  assert.equal(ctx.readLook({ outfit: 'no-such-outfit' }, 'little').outfit, ctx.CATALOG.defaults.little.outfit);
  assert.equal(ctx.readLook({ outfit: 'pink-velour-cargo', outfitTint: 'lilac' }, 'adult').outfitTint, 'lilac');
  assert.equal(ctx.readLook({ outfit: 'raincoat-set', outfitTint: 'sky', hood: 'up' }, 'little').hood, 'up');
  // a legacy save (outfit by number) still maps onto the first wardrobe
  assert.equal(ctx.readLook({ outfit: 0 }, 'adult').outfit, ctx.CATALOG.legacy.outfit.adult[0].outfit);
});
