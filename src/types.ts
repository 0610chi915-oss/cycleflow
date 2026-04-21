export type PhaseKey = 'Menstrual' | 'Follicular' | 'Ovulatory' | 'Luteal';

export type SpecialCondition = 'none' | 'pcos' | 'endometriosis' | 'perimenopause';

export type FitnessGoal = 'maintain' | 'lose_fat' | 'build_muscle';

export interface UserProfile {
  age?: number;
  specialCondition: SpecialCondition;
  fitnessGoal: FitnessGoal;
  mySupplements: string[]; // User's existing supplement inventory
  improvementGoals: string[]; // What they want to improve (e.g., 'sleep', 'mood', 'energy')
}

export interface CycleData {
  startDate: string; // ISO string
  cycleLength: number;
  profile?: UserProfile;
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

export interface PeriodRecord {
  id: string;
  date: string;
}
