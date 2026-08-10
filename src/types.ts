export type PhaseKey = 'Menstrual' | 'Follicular' | 'Ovulatory' | 'Luteal';

export type SpecialCondition = 'none' | 'pcos' | 'endometriosis' | 'perimenopause';

export type FitnessGoal = 'maintain' | 'lose_fat' | 'build_muscle';

export type BestieType = 'faze' | 'trehole' | 'bailang';

export type BestieRelationshipStatus = 'pending' | 'accepted';

export type BestieNotificationType = 'pms' | 'period';

export interface BestieRelationshipRow {
  id: string;
  user_id: string;
  bestie_id: string;
  status: BestieRelationshipStatus;
  created_at: string;
}

export interface BestieResponseFeedItem {
  id: string;
  notification_id: string;
  responder_id: string;
  card_id: string | null;
  emoji: string | null;
  created_at: string;
  notification_type: BestieNotificationType;
}

export interface BestieInboxNotification {
  notification_id: string;
  type: BestieNotificationType;
}

export interface PMSChatMessage {
  id: string;
  role: 'user' | 'bestie';
  content: string;
  bestieType?: BestieType; // which bestie replied (for group mode)
  timestamp: string;
}

export interface PMSChatSession {
  date: string; // YYYY-MM-DD, session date
  selectedBesties: BestieType[];
  messages: PMSChatMessage[];
  turnCount: number; // counts user turns (max 30/day)
  isGroupMode: boolean;
}

export interface UserProfile {
  age?: number;
  specialCondition: SpecialCondition;
  fitnessGoal: FitnessGoal;
  mySupplements: string[]; // User's existing supplement inventory
  improvementGoals: string[]; // What they want to improve (e.g., 'sleep', 'mood', 'energy')
  pmsEnabled?: boolean;
}

export interface CycleData {
  startDate: string; // ISO string (= current_period_start_date)
  cycleLength: number;
  profile?: UserProfile;
  lastPeriodStartDate?: string; // YYYY-MM-DD, previous period start (for cycle interval)
  currentPeriodStartDate?: string; // YYYY-MM-DD, mirrors startDate for persistence parity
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

export interface InterventionState {
  eventDate: string;            // 行程日期 YYYY-MM-DD
  predictedPeriodDate: string;  // 预测经期开始日期 YYYY-MM-DD
  suggestedStartDate: string;   // 供行程规划参考的建议咨询/准备日期
  medicationStarted: boolean;   // 用户是否已确认按专业方案开始服药
  active: boolean;              // 用户自行确认的干预状态
}

export type CycleSurveyStatus = 'not_shown' | 'shown' | 'dismissed' | 'completed';

export interface CycleSurveyResponse {
  q1TrackingMethod: string;
  q1TrackingMethodOther?: string;
  q2EfficiencyChange: string;
  q3WouldUseCycleTool: string;
  q4PaymentWillingness: string;
  q5ImprovementAreas: string[];
  q6AlmostClosedMoment: string;
  q7FeatureWouldNotReuse: string;
  q8ComplaintLine: string;
}

export interface CycleSurveyState {
  status: CycleSurveyStatus;
  dismissCount: number;
  lastShownAt?: string;
  lastDismissedAt?: string;
  completedAt?: string;
  response?: CycleSurveyResponse;
}

export type CycleSurveyStatusByCycle = Record<string, CycleSurveyState>;

export interface UserProfileCloudPayload {
  user_id: string;
  last_period_start_date: string;
  cycle_length_days: number;
  age_range: string | null;
  supplement_library: string[];
  goals_or_issues: string[];
  special_cycle_mode: { specialCondition: SpecialCondition };
}
