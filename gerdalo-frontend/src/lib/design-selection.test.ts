import assert from 'node:assert/strict';
import test from 'node:test';
import { editorPath, formatChoices, parseChoices, toggleChoice } from './design-selection.ts';

test('the address keeps models with their color and size, without repeats', () => {
  const choices = parseChoices('classic-mug:12,tshirt,classic-mug,,bag:x');
  assert.deepEqual(choices, [{ slug: 'classic-mug', variant: 12 }, { slug: 'tshirt' }, { slug: 'bag' }]);
  assert.equal(formatChoices(choices), 'classic-mug:12,tshirt,bag');
  assert.equal(editorPath('art-1', choices.slice(0, 2)), '/editor/?design=art-1&products=classic-mug%3A12%2Ctshirt');
});

test('a sixth model is refused and a chosen one can be removed', () => {
  const five = parseChoices('a,b,c,d,e,f');
  assert.equal(five.length, 5);
  assert.equal(toggleChoice(five, { slug: 'f' }), null);
  assert.equal(toggleChoice(five, { slug: 'a' })?.length, 4);
});
