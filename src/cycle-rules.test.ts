import assert from 'node:assert/strict';
import test from 'node:test';
import { isAbnormalCycleInterval, shouldTriggerPmsBestie } from './cycle-rules';

test('PMS Bestie requires every product condition', () => {
  const base = { enabled: true, mood: 'low' as const, phase: 'Luteal' as const, cycleDay: 21, cycleLength: 28 };
  assert.equal(shouldTriggerPmsBestie(base), true);
  assert.equal(shouldTriggerPmsBestie({ ...base, enabled: false }), false);
  assert.equal(shouldTriggerPmsBestie({ ...base, mood: 'neutral' }), false);
  assert.equal(shouldTriggerPmsBestie({ ...base, phase: 'Ovulatory' }), false);
  assert.equal(shouldTriggerPmsBestie({ ...base, cycleDay: 20 }), false);
});

test('cycle interval alert boundaries remain stable', () => {
  assert.equal(isAbnormalCycleInterval(17), true);
  assert.equal(isAbnormalCycleInterval(18), false);
  assert.equal(isAbnormalCycleInterval(40), false);
  assert.equal(isAbnormalCycleInterval(41), true);
});
