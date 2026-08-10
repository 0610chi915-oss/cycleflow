import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, daysBetween, formatDate, getCurrentPhase, getCycleId, getPredictionMarginDays, parseDateOnly } from './utils';

test('date-only arithmetic is stable across month and leap-year boundaries', () => {
  assert.equal(addDays('2024-02-28', 1), '2024-02-29');
  assert.equal(addDays('2024-02-28', 2), '2024-03-01');
  assert.equal(daysBetween('2024-03-01', '2024-02-28'), 2);
});

test('formatDate uses local calendar fields instead of UTC conversion', () => {
  const date = new Date(2026, 7, 10, 23, 30);
  assert.equal(formatDate(date), '2026-08-10');
  assert.equal(formatDate(parseDateOnly('2026-08-10')), '2026-08-10');
});

test('cycle id is anchored to the actual period start date', () => {
  assert.equal(getCycleId('2026-08-01'), 'cycle_2026-08-01');
  assert.notEqual(getCycleId('2026-08-02'), getCycleId('2026-08-01'));
});

test('phase boundaries scale with configured cycle length', () => {
  assert.equal(getCurrentPhase(1, 28), 'Menstrual');
  assert.equal(getCurrentPhase(5, 28), 'Menstrual');
  assert.equal(getCurrentPhase(6, 28), 'Follicular');
  assert.equal(getCurrentPhase(13, 28), 'Ovulatory');
  assert.equal(getCurrentPhase(16, 28), 'Luteal');
});

test('prediction window is wider with little history and follows observed variability', () => {
  assert.equal(getPredictionMarginDays(['2026-08-01']), 4);
  assert.equal(getPredictionMarginDays(['2026-05-01', '2026-05-29', '2026-06-26']), 2);
  assert.equal(getPredictionMarginDays(['2026-05-01', '2026-05-25', '2026-06-30']), 6);
});
