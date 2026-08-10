import type { MoodLog, PhaseKey } from './types';

export function shouldTriggerPmsBestie(input: {
  enabled: boolean;
  mood: MoodLog['mood'];
  phase: PhaseKey;
  cycleDay: number;
  cycleLength: number;
}): boolean {
  return input.enabled
    && (input.mood === 'low' || input.mood === 'bad')
    && input.phase === 'Luteal'
    && input.cycleDay >= input.cycleLength - 7;
}

export const isAbnormalCycleInterval = (days: number): boolean => days < 18 || days > 40;
