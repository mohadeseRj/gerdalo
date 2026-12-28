import assert from 'node:assert/strict';
import test from 'node:test';
import { savePendingAction, takePendingAction } from './pending-action.ts';

function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

test('a guest action is finished exactly once after sign in', () => {
  const store = storage();
  savePendingAction(store, { kind: 'favorite', type: 'raw', id: 4 }, 1000);
  assert.deepEqual(takePendingAction(store, 2000), { kind: 'favorite', type: 'raw', id: 4 });
  assert.equal(takePendingAction(store, 2000), null);
});

test('an abandoned or damaged entry is ignored', () => {
  const store = storage();
  savePendingAction(store, { kind: 'restock', variantId: 2, productId: 1 }, 0);
  assert.equal(takePendingAction(store, 16 * 60 * 1000), null);
  store.setItem('pending-account-action', '{');
  assert.equal(takePendingAction(store), null);
});
