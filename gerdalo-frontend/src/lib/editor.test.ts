import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bounds, fontFor, layer, position, quality, resize, transfer } from './editor.ts';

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
