export type PhaseKey = 'Menstrual' | 'Follicular' | 'Ovulatory' | 'Luteal';

export interface CycleData {
  startDate: string; // ISO string
  cycleLength: number;
}

export interface WeightLog {
  id: string;
  date: string;
  weight: number;
  phase: PhaseKey;
}

export interface MoodLog {
  id: string;
  date: string;
  mood: 'great' | 'good' | 'neutral' | 'low' | 'bad';
  phase: PhaseKey;
  cycleId: string; // To track which cycle this belongs to
}

export interface SupplementLog {
  id: string;
  date: string;
  supplement: string;
  checked: boolean;
}
