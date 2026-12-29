import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bounds, fontFor, layer, movedDesign, placed, position, printableScale, quality, resize, transfer, verdict } from './editor.ts';

const area = { name: 'front', width_mm: 254, height_mm: 254, pixel_width: 3000, pixel_height: 3000 };

test('PPI uses original pixels, visible crop and actual dimensions', () => {
  const img = { ...layer('image', 'photo', area), pixelWidth: 1500, pixelHeight: 1500 };
  assert.equal(quality(img, area), 150);
  assert.equal(quality(resize(img, 2), area), 75);
  assert.equal(quality({ ...img, pixelWidth: 720 }, area), 72);
  assert.equal(quality({ ...img, crop: { left: .25, right: .25, top: 0, bottom: 0 } }, area), 75);
  assert.equal(quality(img, { ...area, width_mm: 0 }), null);
});

test('moving between print areas preserves ratio and snaps near centers', () => {
  const l = layer('image', 'photo', area);
  const target = { ...area, width_mm: 508 };
  const copied = transfer(l, area, target);
  assert.equal(copied.width, .5);
  assert.equal(copied.height, 1);
  assert.notEqual(copied.id, l.id);
  assert.equal(position({ ...l, x: .49 }, area, [], .02).x, .5);
  assert.equal(bounds({ ...copied, angle: 90 }, target).w, .5);
  assert.equal(fontFor('سلام ۱۲ Hello', 'quick'), 'vazir');
});

test('a 60 PPI file must shrink, 100 PPI only warns, vectors always pass', () => {
  const at = (pixels: number, scale = 1) => quality(placed('art', area, pixels, pixels, false, scale), area);
  assert.equal(verdict(at(600), 72, 150), 'blocked');
  const scale = printableScale(placed('art', area, 600, 600, false), area, 72);
  assert.equal(verdict(at(600, scale), 72, 150), 'low');
  assert.equal(verdict(at(1000), 72, 150), 'low');
  assert.equal(verdict(at(3000), 72, 150), 'good');
  assert.equal(verdict(quality(placed('art', area, 10, 10, true), area), 72, 150), 'good');
});

test('gallery art leaves a stopped product for one that allows it', () => {
  // A stopped product lists no designs, so `from` is empty.
  assert.equal(movedDesign(5, [], [{ id: 5, slug: 'sun' }]), 5);
  // Another number for the same design on the target is matched by its slug.
  assert.equal(movedDesign(5, [{ id: 5, slug: 'sun' }], [{ id: 8, slug: 'sun' }]), 8);
});

test('gallery art stays behind on a product that does not allow it', () => {
  // No number means the editor shows "not allowed here" and leaves the layer out.
  assert.equal(movedDesign(5, [], []), undefined);
  assert.equal(movedDesign(5, [], [{ id: 8, slug: 'moon' }]), undefined);
  assert.equal(movedDesign(5, [{ id: 5, slug: 'sun' }], [{ id: 8, slug: 'moon' }]), undefined);
});
