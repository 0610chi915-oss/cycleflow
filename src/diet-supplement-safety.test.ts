import assert from 'node:assert/strict';
import test from 'node:test';
import { PHASES, SPECIAL_CONDITIONS, SUPPLEMENT_DATABASE } from './constants';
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

test('special health conditions provide a notice without replacing phase meals', () => {
  for (const condition of Object.values(SPECIAL_CONDITIONS)) {
    assert.equal('dietOverride' in condition, false);
    assert.equal(typeof condition.dietNotice, 'string');
    assert.ok(condition.dietNotice.length > 20);
  }
});

test('menstrual iron copy stays conditional when the app has no flow input', () => {
  assert.match(PHASES.Menstrual.diet, /如果你经量偏多/);
  assert.match(PHASES.Menstrual.diet, /不要自行服铁剂/);
});
