import { PhaseKey } from './types';

export const getCycleDay = (startDate: string): number => {
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const diffTime = now.getTime() - start.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  return diffDays >= 0 ? diffDays + 1 : 1; // Fallback to 1 if future date
};

export const getCurrentPhase = (cycleDay: number, cycleLength: number = 28): PhaseKey => {
  const normalizedDay = ((cycleDay - 1) % cycleLength) + 1;
  
  const scale = cycleLength / 28;
  const mEnd = Math.round(5 * scale);
  const fEnd = Math.round(12 * scale);
  const oEnd = Math.round(15 * scale);
  
  if (normalizedDay <= mEnd) return 'Menstrual';
  if (normalizedDay <= fEnd) return 'Follicular';
  if (normalizedDay <= oEnd) return 'Ovulatory';
  return 'Luteal';
};

export const getCycleId = (startDate: string, currentDate: Date = new Date()): string => {
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);
  const current = new Date(currentDate);
  current.setHours(0, 0, 0, 0);
  
  const diffTime = current.getTime() - start.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  const cycleNumber = Math.floor(diffDays / 28); // Assuming 28 for ID grouping simplicity
  
  return `cycle_${cycleNumber}`;
};

export const formatDate = (date: Date): string => {
  return date.toISOString().split('T')[0];
};
