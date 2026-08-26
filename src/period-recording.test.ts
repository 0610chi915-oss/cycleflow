import assert from 'node:assert/strict';
import test from 'node:test';
import type { CycleData, PeriodRecord } from './types';
import { restorePeriodMarkState, type PeriodMarkUndoSnapshot } from './period-recording';

test('undo restores the exact cycle and history captured before marking today', () => {
  const originalCycle: CycleData = {
    startDate: '2026-08-10',
    currentPeriodStartDate: '2026-08-10',
    lastPeriodStartDate: '2026-07-13',
    cycleLength: 28,
    profile: {
      specialCondition: 'none',
      fitnessGoal: 'maintain',
      mySupplements: ['omega3'],
      improvementGoals: ['mood'],
    },
  };
  const originalHistory: PeriodRecord[] = [
    { id: 'older', date: '2026-07-13' },
    { id: 'current', date: '2026-08-10' },
  ];
  const snapshot: PeriodMarkUndoSnapshot = {
    date: '2026-08-26',
    cycleData: originalCycle,
    periodHistory: originalHistory,
  };

  const restored = restorePeriodMarkState({
    date: '2026-08-26',
    currentCycleData: {
      ...originalCycle,
      startDate: '2026-08-26',
      currentPeriodStartDate: '2026-08-26',
      lastPeriodStartDate: '2026-08-10',
    },
    currentPeriodHistory: [...originalHistory, { id: 'today', date: '2026-08-26' }],
    snapshot,
  });

  assert.deepEqual(restored, { cycleData: originalCycle, periodHistory: originalHistory });
});

test('legacy today records without a snapshot fall back to the remaining history', () => {
  const restored = restorePeriodMarkState({
    date: '2026-08-26',
    currentCycleData: {
      startDate: '2026-08-26',
      currentPeriodStartDate: '2026-08-26',
      lastPeriodStartDate: '2026-08-10',
      cycleLength: 28,
    },
    currentPeriodHistory: [
      { id: 'older', date: '2026-07-13' },
      { id: 'current', date: '2026-08-10' },
      { id: 'today', date: '2026-08-26' },
    ],
    snapshot: null,
  });

  assert.equal(restored.cycleData?.startDate, '2026-08-10');
  assert.equal(restored.cycleData?.currentPeriodStartDate, '2026-08-10');
  assert.equal(restored.cycleData?.lastPeriodStartDate, '2026-07-13');
  assert.deepEqual(restored.periodHistory.map((record) => record.date), ['2026-07-13', '2026-08-10']);
});
