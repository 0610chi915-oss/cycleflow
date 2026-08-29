import assert from 'node:assert/strict';
import test from 'node:test';
import { SUPPLEMENT_DATABASE } from './constants';
import { resolveOwnedSupplements } from './supplements';

test('owned supplements keep inventory order and preserve unknown legacy identifiers', () => {
  assert.deepEqual(
    resolveOwnedSupplements(['magnesium', 'legacy-custom', 'vitamin-d3']),
    [
      { key: 'magnesium', name: '镁片' },
      { key: 'legacy-custom', name: 'legacy-custom' },
      { key: 'vitamin-d3', name: '维生素D3' },
    ],
  );
});

test('supplement metadata cannot encode recommendation filters or timing', () => {
  for (const supplement of Object.values(SUPPLEMENT_DATABASE)) {
    assert.deepEqual(Object.keys(supplement), ['name']);
  }
});
