import type { CycleData, PeriodRecord } from './types';

export interface PeriodMarkUndoSnapshot {
  date: string;
  cycleData: CycleData | null;
  periodHistory: PeriodRecord[];
}

export const restorePeriodMarkState = (input: {
  date: string;
  currentCycleData: CycleData | null;
  currentPeriodHistory: PeriodRecord[];
  snapshot: PeriodMarkUndoSnapshot | null;
}): { cycleData: CycleData | null; periodHistory: PeriodRecord[] } => {
  if (input.snapshot?.date === input.date) {
    return {
      cycleData: input.snapshot.cycleData,
      periodHistory: input.snapshot.periodHistory,
    };
  }

  const periodHistory = input.currentPeriodHistory.filter((record) => record.date !== input.date);
  const sortedRemaining = [...periodHistory].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
  const latest = sortedRemaining[0];
  const previous = sortedRemaining[1];

  if (!input.currentCycleData || !latest) {
    return { cycleData: input.currentCycleData, periodHistory };
  }

  return {
    periodHistory,
    cycleData: {
      ...input.currentCycleData,
      startDate: latest.date,
      currentPeriodStartDate: latest.date,
      lastPeriodStartDate: previous?.date || latest.date,
    },
  };
};
