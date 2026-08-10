import { PhaseKey } from './types';

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const parseDateOnly = (value: string): Date => {
  const match = DATE_ONLY_PATTERN.exec(value);
  if (!match) throw new Error(`Invalid date-only value: ${value}`);
  const [, year, month, day] = match;
  return new Date(Number(year), Number(month) - 1, Number(day));
};

const dateSerial = (value: string): number => {
  const match = DATE_ONLY_PATTERN.exec(value);
  if (!match) throw new Error(`Invalid date-only value: ${value}`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
};

export const daysBetween = (later: string, earlier: string): number =>
  Math.round((dateSerial(later) - dateSerial(earlier)) / 86_400_000);

export const addDays = (value: string, days: number): string => {
  const date = new Date(dateSerial(value));
  date.setUTCDate(date.getUTCDate() + days);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
};

export const getCycleDay = (startDate: string): number => {
  const diffDays = daysBetween(formatDate(new Date()), startDate);
  return diffDays >= 0 ? diffDays + 1 : 1; // Fallback to 1 if future date
};

export const getCurrentPhase = (cycleDay: number, cycleLength: number = 28): PhaseKey => {
  const normalizedDay = ((cycleDay - 1) % cycleLength) + 1;
  const mEnd = Math.min(5, Math.max(1, cycleLength - 3));
  const ovulationCenter = Math.min(cycleLength - 2, Math.max(mEnd + 2, cycleLength - 14));
  const ovulationStart = Math.max(mEnd + 1, ovulationCenter - 1);
  const ovulationEnd = Math.min(cycleLength - 1, ovulationCenter + 1);

  if (normalizedDay <= mEnd) return 'Menstrual';
  if (normalizedDay < ovulationStart) return 'Follicular';
  if (normalizedDay <= ovulationEnd) return 'Ovulatory';
  return 'Luteal';
};

export const getPredictionMarginDays = (periodDates: string[]): number => {
  const dates = [...new Set(periodDates)].sort();
  if (dates.length < 3) return 4;
  const intervals = dates.slice(1).map((date, index) => daysBetween(date, dates[index]));
  const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  const variance = intervals.reduce((sum, value) => sum + (value - mean) ** 2, 0) / intervals.length;
  return Math.min(7, Math.max(2, Math.ceil(Math.sqrt(variance))));
};

export const getCycleId = (startDate: string): string => `cycle_${startDate}`;

export const formatDate = (date: Date): string => {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
