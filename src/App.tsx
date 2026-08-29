import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Settings, Calendar, Briefcase, Utensils, Activity, Pill, Smile, X, Check, AlertCircle, Cloud, Heart, Link2, Copy, Trash2, QrCode, RefreshCw, ChevronDown, Undo2, Eye, EyeOff } from 'lucide-react';
import { PhaseKey, CycleData, WeightLog, MoodLog, SupplementLog, SpecialCondition, FitnessGoal, PeriodRecord, InterventionState, BestieType, PMSChatMessage, PMSChatSession, CycleSurveyResponse, CycleSurveyStatusByCycle, BestieRelationshipRow, BestieResponseFeedItem, BestieNotificationType, BestieInboxNotification } from './types';
import { PHASES, SUPPLEMENT_DATABASE, SPECIAL_CONDITIONS, IMPROVEMENT_GOALS } from './constants';
import { addDays, daysBetween, getCycleDay, getCurrentPhase, getCycleId, getPredictionMarginDays, formatDate } from './utils';
import { cn } from './lib/utils';
import { isAbnormalCycleInterval, shouldTriggerPmsBestie } from './cycle-rules';
import { restorePeriodMarkState, type PeriodMarkUndoSnapshot } from './period-recording';
import {
  isSupabaseConfigured,
  getSupabaseConfigError,
  consumeAuthRedirectFromUrl,
  getCurrentUserId,
  getCurrentAccessToken,
  onSupabaseAuthStateChange,
  signInWithEmail,
  signOutFromSupabase,
  signUpWithEmail,
  resendSignupConfirmation,
  sendPasswordResetEmail,
  updateCurrentUserPassword,
  sendPhoneLoginOtp,
  verifyPhoneLoginOtp,
  signInWithPhonePassword,
  fetchMyDisplayName,
  upsertMyDisplayName,
  fetchBestieDisplayNames,
  DISPLAY_NAME_MAX_LENGTH,
  fetchUserCycleState,
  upsertUserCycleState,
  fetchPeriodRecords,
  upsertPeriodRecords,
  deletePeriodRecord,
  fetchUserProfile,
  upsertUserProfile,
  insertSurveyResponse,
  fetchBestieRelationships,
  acceptBestieInvite,
  deleteBestieRelationship,
  insertBestieNotificationForAcceptedBesties,
  fetchBestieResponsesForOwner,
  fetchBestieNotificationInbox,
  insertBestieResponse,
} from './lib/supabase';

const SURVEY_STORAGE_KEY = 'surveyStatusByCycle';
const SURVEY_COOLDOWN_DAYS = 7;
const PERIOD_MARK_UNDO_STORAGE_KEY = 'periodMarkUndoSnapshot';
const BESTIE_RESPONSE_SEEN_STORAGE_KEY = 'bestieResponseSeenIds';
const BESTIE_INVITE_STORAGE_KEY = 'pendingBestieInviteUserId';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type AppTab = 'today' | 'care' | 'alerts' | 'mine';

const readPeriodMarkUndoSnapshot = (date: string): PeriodMarkUndoSnapshot | null => {
  try {
    const raw = localStorage.getItem(PERIOD_MARK_UNDO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PeriodMarkUndoSnapshot>;
    if (parsed.date !== date || !Array.isArray(parsed.periodHistory)) return null;
    return {
      date: parsed.date,
      cycleData: parsed.cycleData ?? null,
      periodHistory: parsed.periodHistory,
    };
  } catch {
    return null;
  }
};

const SURVEY_Q1_OPTIONS = [
  '大姨妈 / Clue / Flo 等专门 app',
  '手机日历',
  '完全不记录',
  '其他',
] as const;

const SURVEY_Q2_OPTIONS = [
  '明显下降（注意力差、容易累）',
  '略有下降',
  '基本没变化',
  '偶尔会更高效',
  '说不清/看情况',
] as const;

const SURVEY_Q3_OPTIONS = [
  '会，这正是我需要的',
  '可能会试试',
  '不会，我不需要这个',
] as const;

const SURVEY_Q4_OPTIONS = [
  '不愿意，免费才用',
  '愿意，¥10-30/月',
  '愿意，¥30+/月',
  '看功能再说',
] as const;

const SURVEY_Q5_OPTIONS = [
  '任务/工作安排',
  '饮食和补剂建议',
  '运动计划',
  '情绪管理',
] as const;

const PMS_BESTIE_CARE_CARDS = [
  {
    id: 'pms_1',
    title: '我在',
    text: '你不用一个人扛，我在这。',
  },
  {
    id: 'pms_2',
    title: '没关系',
    text: '今天不想搭理任何人很正常，包括我，没关系。',
  },
  {
    id: 'pms_3',
    title: '我懂',
    text: '你现在的状态我懂，什么都不用说。',
  },
  {
    id: 'pms_4',
    title: '摆烂允许',
    text: '摆烂全权允许，我支持。',
  },
  {
    id: 'pms_5',
    title: '陪你发疯',
    text: '姐妹我来陪你发疯，说吧。',
  },
] as const;

const PERIOD_BESTIE_CARDS = [
  {
    id: 'period_1',
    text: '恭喜你！今天你的身体在节律中进行了一次深长呼吸，感谢她温柔而笃定的运转。希望你今天有吃到喜欢的食物，见到喜欢的人，在做喜欢的事！',
  },
  {
    id: 'period_2',
    text: '她来了。你的身体记得自己的节奏，多厉害。',
  },
  {
    id: 'period_3',
    text: '新的一轮开始了，好好对自己。',
  },
] as const;

const PERIOD_BESTIE_EMOJIS = [
  { emoji: '🩸', label: '卫生巾' },
  { emoji: '🍵', label: '红糖水' },
  { emoji: '🫂', label: '拥抱' },
  { emoji: '🌸', label: '小花' },
  { emoji: '🍫', label: '巧克力' },
] as const;

const createEmptySurveyResponse = (): CycleSurveyResponse => ({
  q1TrackingMethod: '',
  q1TrackingMethodOther: '',
  q2EfficiencyChange: '',
  q3WouldUseCycleTool: '',
  q4PaymentWillingness: '',
  q5ImprovementAreas: [],
  q6AlmostClosedMoment: '',
  q7FeatureWouldNotReuse: '',
  q8ComplaintLine: '',
});

const createSurveyCycleId = (date: string) => `survey_cycle_${date}`;

const getDaysSince = (isoDate?: string) => {
  if (!isoDate) return Number.POSITIVE_INFINITY;
  const start = new Date(isoDate);
  const today = new Date();
  start.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
};

const mapAgeToRange = (age?: number) => {
  if (!age || age <= 0) return null;
  if (age < 20) return '<20';
  if (age < 30) return '20-29';
  if (age < 40) return '30-39';
  if (age < 50) return '40-49';
  return '50+';
};
const mapRangeToAge = (ageRange?: string | null) => {
  if (!ageRange) return undefined;
  if (ageRange === '<20') return 19;
  if (ageRange === '20-29') return 25;
  if (ageRange === '30-39') return 35;
  if (ageRange === '40-49') return 45;
  if (ageRange === '50+') return 50;
  return undefined;
};

const getAuthErrorMessage = (error: unknown) => {
  const msg = (error as { message?: string })?.message || '未知错误';
  const lower = msg.toLowerCase();
  if (lower.includes('invalid login credentials')) return '登录失败：账号或密码错误';
  if (lower.includes('email not confirmed')) return '登录失败：邮箱未验证，请先完成邮箱确认';
  if (lower.includes('user already registered')) return '注册失败：该邮箱已存在';
  // Supabase rejects re-setting the identical password. This is the most common
  // thing a user hits on a second visit to the password form, so it must not
  // leak the raw English message.
  if (lower.includes('different from the old password')) return '新密码不能和当前密码一样，换一个吧';
  // Shared by signup and by the in-app password form, so no context prefix here.
  if (lower.includes('password should be at least')) return '密码强度不足，请至少 6 位';
  if (lower.includes('email rate limit exceeded')) return '邮件发送太频繁，请稍后再试';
  if (lower.includes('sms') && lower.includes('rate')) return '短信发送太频繁，请稍后再试';
  if (lower.includes('phone provider') || lower.includes('phone signups')) return '手机号登录暂未在 Supabase 启用，请检查 Phone Auth 配置';
  if (lower.includes('hook')) return '短信发送服务暂时异常，请检查短信 Hook 配置';
  if (lower.includes('network')) return '网络异常，请稍后重试';
  return msg;
};

// Shows the bestie's self-chosen nickname when she has set one, otherwise falls
// back to a short slice of her user id. The fallback is NOT a stored code — it is
// derived at render time, so it changes to the nickname the moment she sets one.
const getBestieDisplayName = (userId: string, displayNames?: Record<string, string>) => {
  const nickname = displayNames?.[userId];
  return nickname ? `Bestie ${nickname}` : `Bestie ${userId.slice(0, 4).toUpperCase()}`;
};

const normalizeMainlandPhone = (input: string) => {
  const compact = input.trim().replace(/[\s-]/g, '');
  if (!compact) return '';
  if (compact.startsWith('+')) return compact;
  if (/^1\d{10}$/.test(compact)) return `+86${compact}`;
  if (/^86(1\d{10})$/.test(compact)) return `+${compact}`;
  return compact;
};

const getSeenBestieResponseIds = () => {
  try {
    const raw = localStorage.getItem(BESTIE_RESPONSE_SEEN_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed as string[] : []);
  } catch {
    return new Set<string>();
  }
};

const markBestieResponseSeen = (responseId: string) => {
  const seen = getSeenBestieResponseIds();
  seen.add(responseId);
  localStorage.setItem(BESTIE_RESPONSE_SEEN_STORAGE_KEY, JSON.stringify([...seen]));
};

const readBestieInviteFromUrl = () => {
  if (typeof window === 'undefined') return null;
  const inviterId = new URL(window.location.href).searchParams.get('bestieInvite');
  return inviterId && UUID_PATTERN.test(inviterId) ? inviterId : null;
};

const cleanBestieInviteUrl = () => {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has('bestieInvite')) return;
  url.searchParams.delete('bestieInvite');
  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
};

// Accepts a full UUID, a full invite link, or any text containing a UUID.
const parseBestieInviteInput = (raw: string): string | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (UUID_PATTERN.test(trimmed)) return trimmed;
  try {
    const fromParam = new URL(trimmed).searchParams.get('bestieInvite');
    if (fromParam && UUID_PATTERN.test(fromParam)) return fromParam;
  } catch {
    // not a URL, fall through to substring match
  }
  const match = trimmed.match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i);
  return match ? match[0] : null;
};

export default function App() {
  const [cycleData, setCycleData] = useState<CycleData | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [showSettings, setShowSettings] = useState(false);
  
  // Logs
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [moodLogs, setMoodLogs] = useState<MoodLog[]>([]);
  const [supplementLogs, setSupplementLogs] = useState<SupplementLog[]>([]);
  
  // Alerts
  const [activeAlert, setActiveAlert] = useState<{title: string, message: string} | null>(null);
  const [periodHistory, setPeriodHistory] = useState<PeriodRecord[]>([]);
  const [showPeriodConfirmation, setShowPeriodConfirmation] = useState(false);
  const [periodAlert, setPeriodAlert] = useState<{ interval: number } | null>(null);
  const [periodSwipeStartX, setPeriodSwipeStartX] = useState<number | null>(null);
  const [swipedPeriodId, setSwipedPeriodId] = useState<string | null>(null);
  const [interventionState, setInterventionState] = useState<InterventionState | null>(null);
  const [showEventDateModal, setShowEventDateModal] = useState(false);
  const [conflictData, setConflictData] = useState<{ eventDate: string, predictedDate: string, suggestedStart: string } | null>(null);
  const [showSOSInit, setShowSOSInit] = useState(false);
  const [showSOSLevel, setShowSOSLevel] = useState(false);
  const [sosLevel, setSOSLevel] = useState<1 | 2 | 3 | null>(null);
  const [sosDismissedToday, setSosDismissedToday] = useState(false);
  const [surveyStatusByCycle, setSurveyStatusByCycle] = useState<CycleSurveyStatusByCycle>({});
  const [showCycleSurvey, setShowCycleSurvey] = useState(false);
  const [surveyForm, setSurveyForm] = useState<CycleSurveyResponse>(createEmptySurveyResponse());

  // PMS Bestie state
  const [showCelebration, setShowCelebration] = useState(false);
  const [showPMSPrompt, setShowPMSPrompt] = useState(false);
  const [showPMSSelect, setShowPMSSelect] = useState(false);
  const [pmsSession, setPmsSession] = useState<PMSChatSession | null>(null);
  const [showPMSChat, setShowPMSChat] = useState(false);
  const [isChangingBestie, setIsChangingBestie] = useState(false);

  // Supabase auth + sync state
  const [supabaseUserId, setSupabaseUserId] = useState<string | null>(null);
  const [authPhone, setAuthPhone] = useState('');
  const [authOtp, setAuthOtp] = useState('');
  const [smsCooldown, setSmsCooldown] = useState(0);
  const [showEmailFallback, setShowEmailFallback] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [lastSignupEmail, setLastSignupEmail] = useState('');
  const [cycleSyncError, setCycleSyncError] = useState<string | null>(null);
  const [bestieRelationships, setBestieRelationships] = useState<BestieRelationshipRow[]>([]);
  const [bestieDisplayNames, setBestieDisplayNames] = useState<Record<string, string>>({});
  const [bestieLoading, setBestieLoading] = useState(false);
  const [bestieMessage, setBestieMessage] = useState<string | null>(null);
  const [bestieResponseAlert, setBestieResponseAlert] = useState<BestieResponseFeedItem | null>(null);
  const [bestieInbox, setBestieInbox] = useState<BestieInboxNotification[]>([]);
  const [bestieInboxLoading, setBestieInboxLoading] = useState(false);
  const [bestieInboxMessage, setBestieInboxMessage] = useState<string | null>(null);
  const [showBestieCare, setShowBestieCare] = useState(false);
  const [pendingBestieInviteId, setPendingBestieInviteId] = useState<string | null>(
    () => (typeof window !== 'undefined' ? localStorage.getItem(BESTIE_INVITE_STORAGE_KEY) : null)
  );
  const [bestieInviteInput, setBestieInviteInput] = useState('');

  useEffect(() => {
    // Load data from local storage
    const storedCycle = localStorage.getItem('cycleData');
    if (storedCycle) {
      setCycleData(JSON.parse(storedCycle));
    } else {
      setShowSettings(true);
    }
    
    const storedWeights = localStorage.getItem('weightLogs');
    if (storedWeights) setWeightLogs(JSON.parse(storedWeights));
    
    const storedMoods = localStorage.getItem('moodLogs');
    if (storedMoods) setMoodLogs(JSON.parse(storedMoods));
    
    const storedSupplements = localStorage.getItem('supplementLogs');
    if (storedSupplements) setSupplementLogs(JSON.parse(storedSupplements));

    const storedPeriods = localStorage.getItem('periodHistory');
    if (storedPeriods) setPeriodHistory(JSON.parse(storedPeriods));

    const storedIntervention = localStorage.getItem('interventionState');
    if (storedIntervention) {
      try {
        const parsed = JSON.parse(storedIntervention) as Partial<InterventionState>;
        if (parsed.eventDate && parsed.predictedPeriodDate && parsed.suggestedStartDate) {
          setInterventionState({
            eventDate: parsed.eventDate,
            predictedPeriodDate: parsed.predictedPeriodDate,
            suggestedStartDate: parsed.suggestedStartDate,
            medicationStarted: parsed.medicationStarted ?? false,
            active: parsed.active ?? false,
          });
        } else {
          localStorage.removeItem('interventionState');
        }
      } catch {
        localStorage.removeItem('interventionState');
      }
    }

    const storedSurveyStatus = localStorage.getItem(SURVEY_STORAGE_KEY);
    if (storedSurveyStatus) setSurveyStatusByCycle(JSON.parse(storedSurveyStatus));

    const sosDismissedDate = localStorage.getItem('sosDismissedDate');
    const todayStr = new Date().toDateString();
    if (sosDismissedDate === todayStr) setSosDismissedToday(true);

    // Privacy: purge any legacy PMS chat plaintext from localStorage
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith('pmsChatSession_'))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }

    const bestieInviteUserId = readBestieInviteFromUrl();
    if (bestieInviteUserId) {
      localStorage.setItem(BESTIE_INVITE_STORAGE_KEY, bestieInviteUserId);
      setPendingBestieInviteId(bestieInviteUserId);
      cleanBestieInviteUrl();
      setShowSettings(true);
      setBestieMessage('检测到 Bestie 邀请。请先登录 / 注册，登录后会自动接受邀请。');
    }
  }, []);

  useEffect(() => {
    if (smsCooldown <= 0) return;
    const timer = window.setTimeout(() => setSmsCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [smsCooldown]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setCycleSyncError(getSupabaseConfigError());
      return;
    }

    let cancelled = false;

    const hydrateFromCloud = async (uid: string) => {
      const [remoteCycle, remoteProfile, remotePeriodDates] = await Promise.all([
        fetchUserCycleState(uid),
        fetchUserProfile(uid),
        fetchPeriodRecords(uid),
      ]);

      if (cancelled) return;

      const localRaw = localStorage.getItem('cycleData');
      const localCycle: CycleData | null = localRaw ? JSON.parse(localRaw) : cycleData;
      const localPeriodsRaw = localStorage.getItem('periodHistory');
      const localPeriods: PeriodRecord[] = localPeriodsRaw ? JSON.parse(localPeriodsRaw) : [];
      const mergedPeriodDates = [...new Set([...localPeriods.map((item) => item.date), ...remotePeriodDates])].sort();
      const mergedPeriods = mergedPeriodDates.map((date) => ({ id: `period-${date}`, date }));
      setPeriodHistory(mergedPeriods);
      localStorage.setItem('periodHistory', JSON.stringify(mergedPeriods));
      await upsertPeriodRecords(uid, mergedPeriodDates);

      if (!remoteCycle && !remoteProfile && localCycle) {
        try {
          const last = localCycle.lastPeriodStartDate || localCycle.startDate;
          const current = localCycle.currentPeriodStartDate || localCycle.startDate;
          await upsertUserCycleState({
            user_id: uid,
            last_period_start_date: last,
            cycle_length_days: localCycle.cycleLength,
            current_period_start_date: current,
          });
          await upsertUserProfile(toUserProfileRow(uid, localCycle));
          setCycleSyncError(null);
        } catch (err) {
          setCycleSyncError('首次云端迁移失败，本地数据已保留，可稍后重试');
          console.warn('[supabase] first-login migration failed', err);
        }
        return;
      }

      if (remoteCycle) {
        setCycleData((prev) => {
          const merged: CycleData = {
            ...(prev || localCycle || { startDate: remoteCycle.current_period_start_date, cycleLength: remoteCycle.cycle_length_days }),
            startDate: remoteCycle.current_period_start_date,
            cycleLength: remoteCycle.cycle_length_days,
            lastPeriodStartDate: remoteCycle.last_period_start_date,
            currentPeriodStartDate: remoteCycle.current_period_start_date,
          };
          localStorage.setItem('cycleData', JSON.stringify(merged));
          return merged;
        });
      }

      if (remoteProfile) {
        setCycleData((prev) => {
          const base = prev || localCycle;
          if (!base) return base;
          const merged: CycleData = {
            ...base,
            lastPeriodStartDate: remoteProfile.last_period_start_date,
            currentPeriodStartDate: base.currentPeriodStartDate || base.startDate,
            cycleLength: remoteProfile.cycle_length_days,
            profile: {
              age: mapRangeToAge(remoteProfile.age_range),
              specialCondition: (remoteProfile.special_cycle_mode as { specialCondition?: SpecialCondition } | null)?.specialCondition || base.profile?.specialCondition || 'none',
              fitnessGoal: base.profile?.fitnessGoal || 'maintain',
              mySupplements: Array.isArray(remoteProfile.supplement_library) ? remoteProfile.supplement_library as string[] : base.profile?.mySupplements || [],
              improvementGoals: Array.isArray(remoteProfile.goals_or_issues) ? remoteProfile.goals_or_issues as string[] : base.profile?.improvementGoals || [],
              pmsEnabled: base.profile?.pmsEnabled ?? false,
            },
          };
          localStorage.setItem('cycleData', JSON.stringify(merged));
          return merged;
        });
      }

      if (remoteCycle || remoteProfile) {
        setCycleSyncError(null);
        setShowSettings(false);
      }
    };

    (async () => {
      const startedOnAuthCallback =
        window.location.pathname === '/auth/callback' ||
        window.location.search.includes('code=') ||
        window.location.hash.includes('access_token') ||
        window.location.search.includes('error=') ||
        window.location.hash.includes('error=');

      try {
        const redirect = await consumeAuthRedirectFromUrl();
        if (cancelled) return;

        if (redirect.didHandle) {
          const uid = redirect.session?.user?.id ?? null;
          setSupabaseUserId(uid);
          setShowSettings(true);

          if (redirect.type === 'recovery') {
            setIsPasswordRecovery(true);
            setAuthMessage('请输入新密码完成重置');
            return;
          }

          if (uid) {
            setAuthMessage('邮箱确认成功，已登录');
            await hydrateFromCloud(uid);
          }
          return;
        }

        const uid = await getCurrentUserId();
        if (cancelled || !uid) return;
        setSupabaseUserId(uid);
        await hydrateFromCloud(uid);
      } catch (err) {
        if (!cancelled && startedOnAuthCallback) {
          setShowSettings(true);
          setAuthMessage(`登录回调失败：${getAuthErrorMessage(err)}`);
        } else if (!cancelled) {
          setCycleSyncError('云端同步失败，已使用本地数据');
        }
        console.warn('[supabase] hydrate failed', err);
      }
    })();

    const { data: { subscription } } = onSupabaseAuthStateChange(async (event, session) => {
      if (cancelled) return;
      const uid = session?.user?.id ?? null;
      setSupabaseUserId(uid);

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setShowSettings(true);
        setAuthMessage('请输入新密码完成重置');
        return;
      }

      if (uid) {
        try {
          setCycleSyncError(null);
          await hydrateFromCloud(uid);
        } catch (err) {
          setCycleSyncError('云端同步失败，已使用本地数据');
          console.warn('[supabase] auth hydrate failed', err);
        }
      } else if (event === 'SIGNED_OUT') {
        setAuthMessage('已退出登录，本地功能仍可使用');
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const toUserProfileRow = (uid: string, data: CycleData) => {
    const ageRange = mapAgeToRange(data.profile?.age);
    return {
      user_id: uid,
      last_period_start_date: data.lastPeriodStartDate || data.startDate,
      cycle_length_days: data.cycleLength,
      age_range: ageRange,
      supplement_library: data.profile?.mySupplements || [],
      goals_or_issues: data.profile?.improvementGoals || [],
      special_cycle_mode: {
        specialCondition: data.profile?.specialCondition || 'none',
      },
    };
  };

  const saveCycleData = async (data: CycleData) => {
    setCycleData(data);
    localStorage.setItem('cycleData', JSON.stringify(data));
    setShowSettings(false);

    if (!isSupabaseConfigured) return;
    if (!supabaseUserId) {
      setCycleSyncError('未登录账号：本次设置已保存到本地，登录后可同步云端');
      return;
    }

    try {
      const last = data.lastPeriodStartDate || data.startDate;
      const current = data.currentPeriodStartDate || data.startDate;
      await upsertUserCycleState({
        user_id: supabaseUserId,
        last_period_start_date: last,
        cycle_length_days: data.cycleLength,
        current_period_start_date: current,
      });
      await upsertUserProfile(toUserProfileRow(supabaseUserId, data));
      setCycleSyncError(null);
    } catch (err) {
      setCycleSyncError('云端同步失败，本次设置已保存到本地');
      console.warn('[supabase] upsert failed', err);
    }
  };

  const today = new Date();
  const todayStr = formatDate(today);
  const cycleDay = cycleData ? getCycleDay(cycleData.startDate) : 1;
  const currentPhaseKey = cycleData ? getCurrentPhase(cycleDay, cycleData.cycleLength) : 'Menstrual';
  const currentPhase = PHASES[currentPhaseKey];
  const cycleId = cycleData ? getCycleId(cycleData.startDate) : 'cycle_0';
  const profile = cycleData?.profile;
  const specialCondition = profile?.specialCondition || 'none';
  const fitnessGoal = profile?.fitnessGoal || 'maintain';
  const age = profile?.age;

  // Resolve workout/diet: special condition overrides base phase
  const activeWorkout = specialCondition !== 'none'
    ? SPECIAL_CONDITIONS[specialCondition].workoutOverride[currentPhaseKey]
    : currentPhase.workout;
  const activeDiet = specialCondition !== 'none'
    ? SPECIAL_CONDITIONS[specialCondition].dietOverride[currentPhaseKey]
    : currentPhase.diet;

  // Dynamic supplement list: user's inventory × current phase × improvement goals
  const computedSupplements = (() => {
    const userOwned = profile?.mySupplements || [];
    const userGoals = profile?.improvementGoals || [];
    if (userOwned.length === 0) return []; // return empty if no supplements owned

    return Object.entries(SUPPLEMENT_DATABASE)
      .filter(([key, sup]) => {
        const owned = userOwned.includes(key);
        const phaseMatch = sup.phases.includes(currentPhaseKey);
        const goalMatch = userGoals.length === 0 || userGoals.some(g => sup.improvements.includes(g));
        const conditionMatch = sup.conditions.includes('all') || sup.conditions.includes(specialCondition);
        return owned && phaseMatch && goalMatch && conditionMatch;
      })
      .map(([key, sup]) => ({ key, name: sup.name, timing: sup.timing }));
  })();

  // Age-adjusted workout note
  const ageWorkoutNote = (() => {
    if (!age) return null;
    if (age >= 40) return '40岁后骨骼健康更值得关注，可以加入一些跳跃和力量训练，具体安排建议咨询专业人员。';
    if (age <= 20) return '现在正是骨骼发育的黄金期，注意均衡饮食，钙和维生素D跟得上。';
    return null;
  })();

  // Fitness goal note for workout module
  const fitnessGoalNote = (() => {
    if (fitnessGoal === 'lose_fat')
      return '减脂目标：膳食指南建议蛋白质每天约每公斤体重1.2-1.6g（因总热量和训练量而异），训练前后正常吃饭、别空腹硬练，也别过度节食。';
    if (fitnessGoal === 'build_muscle')
      return '增肌目标：膳食指南建议蛋白质每天约每公斤体重1.4-2.0g，碳水吃够才有力气练，吃够、练够、睡够比任何补剂都重要。';
    return null;
  })();

  const periodHistoryAscending = [...periodHistory].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const completedSurveyCycles = periodHistoryAscending.slice(1).map((record, index) => ({
    cycleId: createSurveyCycleId(record.date),
    cycleNumber: index + 1,
    recordDate: record.date,
  }));

  const completedSurveyCycleByDate = completedSurveyCycles.reduce((acc, cycle) => {
    acc[cycle.recordDate] = cycle;
    return acc;
  }, {} as Record<string, { cycleId: string; cycleNumber: number; recordDate: string }>);

  const latestCompletedSurveyCycle = completedSurveyCycles[completedSurveyCycles.length - 1] ?? null;
  const latestSurveyState = latestCompletedSurveyCycle
    ? surveyStatusByCycle[latestCompletedSurveyCycle.cycleId] ?? { status: 'not_shown', dismissCount: 0 }
    : null;
  const isCurrentPeriodEnded = currentPhaseKey !== 'Menstrual' && cycleDay !== 1;
  const surveyCooldownPassed = latestSurveyState
    ? getDaysSince(latestSurveyState.lastDismissedAt) >= SURVEY_COOLDOWN_DAYS
    : false;

  const shouldPromoteSurveyToShown = Boolean(
    latestCompletedSurveyCycle
    && latestSurveyState
    && periodHistory.length >= 2
    && isCurrentPeriodEnded
    && latestSurveyState.status !== 'completed'
    && (
      latestSurveyState.status === 'not_shown'
      || (
        latestSurveyState.status === 'dismissed'
        && latestSurveyState.dismissCount < 2
        && surveyCooldownPassed
      )
    )
  );

  const shouldShowSurveyInvite = Boolean(
    latestCompletedSurveyCycle
    && latestSurveyState
    && isCurrentPeriodEnded
    && latestSurveyState.status === 'shown'
    && latestSurveyState.dismissCount < 2
    && !showCycleSurvey
  );

  const canSubmitSurvey = Boolean(
    surveyForm.q1TrackingMethod
    && surveyForm.q2EfficiencyChange
    && surveyForm.q3WouldUseCycleTool
    && surveyForm.q4PaymentWillingness
    && surveyForm.q5ImprovementAreas.length > 0
    && (surveyForm.q1TrackingMethod !== '其他' || surveyForm.q1TrackingMethodOther?.trim())
  );

  const updateSurveyStatusByCycle = (
    cycleId: string,
    updater: (current: CycleSurveyStatusByCycle[string]) => CycleSurveyStatusByCycle[string]
  ) => {
    setSurveyStatusByCycle((prev) => {
      const current = prev[cycleId] ?? { status: 'not_shown', dismissCount: 0 };
      const nextCycleState = updater(current);
      const next = { ...prev, [cycleId]: nextCycleState };
      localStorage.setItem(SURVEY_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => {
    if (!latestCompletedSurveyCycle || !shouldPromoteSurveyToShown) return;

    setSurveyStatusByCycle((prev) => {
      const current = prev[latestCompletedSurveyCycle.cycleId] ?? { status: 'not_shown', dismissCount: 0 };
      if (current.status === 'shown' && current.lastShownAt === todayStr) return prev;

      const next = {
        ...prev,
        [latestCompletedSurveyCycle.cycleId]: {
          ...current,
          status: 'shown',
          lastShownAt: todayStr,
        },
      };
      localStorage.setItem(SURVEY_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, [latestCompletedSurveyCycle, shouldPromoteSurveyToShown, todayStr]);

  // --- Handlers ---

  const handleRecordPeriod = () => {
    const today = formatDate(new Date());
    if (periodHistory.some(r => r.date === today)) return;
    setShowPeriodConfirmation(false);

    const undoSnapshot: PeriodMarkUndoSnapshot = {
      date: today,
      cycleData,
      periodHistory,
    };
    localStorage.setItem(PERIOD_MARK_UNDO_STORAGE_KEY, JSON.stringify(undoSnapshot));

    // 庆祝检测：在更新 startDate 之前，用旧数据判断是否落在预测窗口 ±2 天内
    if (cycleData) {
      const predicted = addDays(cycleData.startDate, cycleData.cycleLength);
      const diffDays = Math.abs(daysBetween(today, predicted));
      if (diffDays <= 2) setShowCelebration(true);
    }

    const seededHistory = (() => {
      if (!cycleData || periodHistory.length > 0 || cycleData.startDate === today) return periodHistory;
      return [{ id: `seed-${cycleData.startDate}`, date: cycleData.startDate }, ...periodHistory];
    })();

    const sorted = [...seededHistory].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const last = sorted[0];
    const newRecord: PeriodRecord = { id: Date.now().toString(), date: today };
    const newHistory = [...seededHistory, newRecord];
    setPeriodHistory(newHistory);
    localStorage.setItem('periodHistory', JSON.stringify(newHistory));
    if (supabaseUserId) {
      void upsertPeriodRecords(supabaseUserId, [today]).catch((error) => {
        setCycleSyncError('经期记录云端同步失败，本地已记录');
        console.warn('[supabase] period history upsert failed', error);
      });
    }
    notifyAcceptedBesties('period');

    if (cycleData) {
      const previousCurrent = cycleData.currentPeriodStartDate || cycleData.startDate;
      const updated: CycleData = {
        ...cycleData,
        startDate: today,
        lastPeriodStartDate: previousCurrent,
        currentPeriodStartDate: today,
      };
      setCycleData(updated);
      localStorage.setItem('cycleData', JSON.stringify(updated));

      if (isSupabaseConfigured) {
        (async () => {
          try {
            if (!supabaseUserId) {
              setCycleSyncError('未登录账号：本次经期已记录到本地，登录后可同步云端');
              return;
            }
            await upsertUserCycleState({
              user_id: supabaseUserId,
              last_period_start_date: previousCurrent,
              cycle_length_days: updated.cycleLength,
              current_period_start_date: today,
            });
            await upsertUserProfile(toUserProfileRow(supabaseUserId, updated));
            setCycleSyncError(null);
          } catch (err) {
            setCycleSyncError('云端同步失败，本地已记录');
            console.warn('[supabase] record-period upsert failed', err);
          }
        })();
      }
    }

    if (last) {
      const interval = daysBetween(today, last.date);
      if (isAbnormalCycleInterval(interval)) setPeriodAlert({ interval });
    }
  };

  const handleUndoTodayPeriod = () => {
    const today = formatDate(new Date());
    const todayRecord = periodHistory.find((record) => record.date === today);
    if (!todayRecord) return;

    const snapshot = readPeriodMarkUndoSnapshot(today);
    const restored = restorePeriodMarkState({
      date: today,
      currentCycleData: cycleData,
      currentPeriodHistory: periodHistory,
      snapshot,
    });
    const restoredHistory = restored.periodHistory;
    const restoredCycle = restored.cycleData;

    setPeriodHistory(restoredHistory);
    localStorage.setItem('periodHistory', JSON.stringify(restoredHistory));
    if (restoredCycle) {
      setCycleData(restoredCycle);
      localStorage.setItem('cycleData', JSON.stringify(restoredCycle));
    }
    localStorage.removeItem(PERIOD_MARK_UNDO_STORAGE_KEY);
    setShowCelebration(false);
    setPeriodAlert(null);

    if (isSupabaseConfigured && supabaseUserId) {
      (async () => {
        try {
          await deletePeriodRecord(supabaseUserId, today);
          if (restoredCycle) {
            await upsertUserCycleState({
              user_id: supabaseUserId,
              last_period_start_date: restoredCycle.lastPeriodStartDate || restoredCycle.startDate,
              cycle_length_days: restoredCycle.cycleLength,
              current_period_start_date: restoredCycle.currentPeriodStartDate || restoredCycle.startDate,
            });
            await upsertUserProfile(toUserProfileRow(supabaseUserId, restoredCycle));
          }
          setCycleSyncError(null);
        } catch (err) {
          setCycleSyncError('撤回经期标记后云端同步失败，本地周期已恢复');
          console.warn('[supabase] undo-period sync failed', err);
        }
      })();
    }
  };

  const handleDeletePeriodRecord = (recordId: string) => {
    const record = periodHistory.find((item) => item.id === recordId);
    if (!record) return;

    const newHistory = periodHistory.filter((item) => item.id !== recordId);
    setPeriodHistory(newHistory);
    localStorage.setItem('periodHistory', JSON.stringify(newHistory));
    if (supabaseUserId) {
      void deletePeriodRecord(supabaseUserId, record.date).catch((error) => {
        setCycleSyncError('删除经期记录后云端同步失败，本地已更新');
        console.warn('[supabase] period history delete failed', error);
      });
    }
    setSwipedPeriodId(null);

    if (!cycleData) return;

    const sortedRemaining = [...newHistory].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const latest = sortedRemaining[0];
    const previous = sortedRemaining[1];
    const currentStart = cycleData.currentPeriodStartDate || cycleData.startDate;
    let updatedCycle: CycleData | null = null;

    if (record.date === currentStart || record.date === cycleData.startDate) {
      if (latest) {
        updatedCycle = {
          ...cycleData,
          startDate: latest.date,
          currentPeriodStartDate: latest.date,
          lastPeriodStartDate: previous?.date || latest.date,
        };
      }
    } else if (record.date === cycleData.lastPeriodStartDate) {
      updatedCycle = {
        ...cycleData,
        lastPeriodStartDate: previous?.date || cycleData.startDate,
      };
    }

    if (!updatedCycle) return;

    setCycleData(updatedCycle);
    localStorage.setItem('cycleData', JSON.stringify(updatedCycle));

    if (isSupabaseConfigured && supabaseUserId) {
      (async () => {
        try {
          await upsertUserCycleState({
            user_id: supabaseUserId,
            last_period_start_date: updatedCycle.lastPeriodStartDate || updatedCycle.startDate,
            cycle_length_days: updatedCycle.cycleLength,
            current_period_start_date: updatedCycle.currentPeriodStartDate || updatedCycle.startDate,
          });
          await upsertUserProfile(toUserProfileRow(supabaseUserId, updatedCycle));
          setCycleSyncError(null);
        } catch (err) {
          setCycleSyncError('删除经期记录后云端同步失败，本地已更新');
          console.warn('[supabase] delete-period upsert failed', err);
        }
      })();
    }
  };

  const handlePlanEvent = (eventDateStr: string) => {
    if (!cycleData) return;

    // 计算预测经期开始日期
    const predictedDateStr = addDays(cycleData.startDate, cycleData.cycleLength);

    // 冲突区间：[预测经期 - 7天, 预测经期 + 2天]
    const conflictStart = addDays(predictedDateStr, -7);
    const conflictEnd = addDays(predictedDateStr, 2);
    const isConflict = eventDateStr >= conflictStart && eventDateStr <= conflictEnd;

    if (isConflict) {
      // Product planning reference only. The UI requires professional confirmation
      // and explicitly states this is not a prescription or medical recommendation.
      const suggestedStartStr = addDays(eventDateStr, -4);

      setConflictData({
        eventDate: eventDateStr,
        predictedDate: predictedDateStr,
        suggestedStart: suggestedStartStr,
      });
    }

    setShowEventDateModal(false);
  };

  const handleConfirmIntervention = () => {
    if (!conflictData) return;

    const newState: InterventionState = {
      eventDate: conflictData.eventDate,
      predictedPeriodDate: conflictData.predictedDate,
      suggestedStartDate: conflictData.suggestedStart,
      medicationStarted: false,
      active: false,
    };

    setInterventionState(newState);
    localStorage.setItem('interventionState', JSON.stringify(newState));
    setConflictData(null);
  };

  const handleStartMedication = () => {
    if (!interventionState) return;

    const updated = { ...interventionState, medicationStarted: true, active: true };
    setInterventionState(updated);
    localStorage.setItem('interventionState', JSON.stringify(updated));
  };

  const handleExitIntervention = () => {
    setInterventionState(null);
    localStorage.removeItem('interventionState');
  };

  const handleLogWeight = (weight: number) => {
    const newLog: WeightLog = {
      id: Date.now().toString(),
      date: todayStr,
      weight,
      phase: currentPhaseKey
    };
    const newLogs = [...weightLogs.filter(l => l.date !== todayStr), newLog];
    setWeightLogs(newLogs);
    localStorage.setItem('weightLogs', JSON.stringify(newLogs));

    // Check weight fluctuation in Luteal phase
    if (currentPhaseKey === 'Luteal') {
      const recentLogs = weightLogs
        .filter(l => l.phase !== 'Luteal')
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 3);

      if (recentLogs.length > 0) {
        const avgPreviousWeight = recentLogs.reduce((sum, l) => sum + l.weight, 0) / recentLogs.length;
        const diff = weight - avgPreviousWeight;

        if (diff > 0 && diff <= 2) {
          setActiveAlert({
            title: '体重波动提醒',
            message: '黄体期孕激素让身体多储存水分，1-2kg 的波动是正常的生理现象，不是脂肪增加。等月经来临后会自然恢复。'
          });
        } else if (diff > 2) {
          setActiveAlert({
            title: '体重变化提醒',
            message: `体重波动超过 2kg。黄体期通常波动在 1-2kg 内。如果持续增加或伴有其他不适，建议咨询医生了解是否需要调整饮食或运动计划。`
          });
        }
      } else {
        setActiveAlert({
          title: '体重波动提醒',
          message: '黄体期孕激素让身体多储存水分，1-2kg 的波动是正常的生理现象，不是脂肪增加。等月经来临后会自然恢复。'
        });
      }
    }

    // Fitness goal specific feedback
    if (fitnessGoal === 'lose_fat' && currentPhaseKey === 'Follicular') {
      const recentLogs = weightLogs
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 5);

      if (recentLogs.length >= 3) {
        const trend = recentLogs[0].weight - recentLogs[recentLogs.length - 1].weight;
        if (trend < 0) {
          setActiveAlert({
            title: '减脂进展',
            message: '卵泡期代谢较高，是减脂的好时机。膳食指南建议蛋白质每天约每公斤体重1.2-1.6g，训练前后正常吃饭、别空腹硬练。'
          });
        }
      }
    }
  };

  const handleLogMood = (mood: MoodLog['mood']) => {
    const newLog: MoodLog = {
      id: Date.now().toString(),
      date: todayStr,
      mood,
      phase: currentPhaseKey,
      cycleId
    };
    const newLogs = [...moodLogs.filter(l => l.date !== todayStr), newLog];
    setMoodLogs(newLogs);
    localStorage.setItem('moodLogs', JSON.stringify(newLogs));

    // Logic: Check for 3 consecutive luteal phases with low mood
    checkPMSWarning(newLogs);

    // PMS Bestie trigger logic
    checkPMSBestieTrigger(mood);
  };

  const checkPMSBestieTrigger = (mood: MoodLog['mood']) => {
    if (!cycleData) return;
    const pmsEnabled = cycleData.profile?.pmsEnabled;
    if (!shouldTriggerPmsBestie({
      enabled: Boolean(pmsEnabled),
      mood,
      phase: currentPhaseKey,
      cycleDay,
      cycleLength: cycleData.cycleLength,
    })) return;

    const pmsPromptDate = localStorage.getItem('pmsPromptDate');
    if (pmsPromptDate === todayStr) return;

    localStorage.setItem('pmsPromptDate', todayStr);
    notifyAcceptedBesties('pms');
    setShowPMSPrompt(true);
  };

  const checkPMSWarning = (logs: MoodLog[]) => {
    // Group luteal mood logs by cycleId
    const lutealLogs = logs.filter(l => l.phase === 'Luteal' && (l.mood === 'low' || l.mood === 'bad'));
    const cyclesWithLowMood = new Set(lutealLogs.map(l => l.cycleId));

    if (cyclesWithLowMood.size >= 3) {
      setActiveAlert({
        title: '情绪周期洞察',
        message: '你在连续三个黄体后期易出现经前综合征（PMS）情绪低落，建议减少咖啡因摄入，增加镁元素的补充。'
      });
    }
  };

  const handleToggleSupplement = (supplement: string, checked: boolean) => {
    const existing = supplementLogs.find(l => l.date === todayStr && l.supplement === supplement);
    let newLogs;
    if (existing) {
      newLogs = supplementLogs.map(l => l.id === existing.id ? { ...l, checked } : l);
    } else {
      newLogs = [...supplementLogs, { id: Date.now().toString(), date: todayStr, supplement, checked }];
    }
    setSupplementLogs(newLogs);
    localStorage.setItem('supplementLogs', JSON.stringify(newLogs));
  };

  const dismissSOSForToday = () => {
    const todayStr = new Date().toDateString();
    localStorage.setItem('sosDismissedDate', todayStr);
    setSosDismissedToday(true);
  };

  const openCycleSurvey = () => {
    setSurveyForm(latestSurveyState?.response ?? createEmptySurveyResponse());
    setShowCycleSurvey(true);
  };

  const dismissCycleSurvey = () => {
    if (!latestCompletedSurveyCycle) {
      setShowCycleSurvey(false);
      return;
    }

    updateSurveyStatusByCycle(latestCompletedSurveyCycle.cycleId, (current) => ({
      ...current,
      status: 'dismissed',
      dismissCount: (current.dismissCount ?? 0) + 1,
      lastDismissedAt: todayStr,
    }));
    setShowCycleSurvey(false);
  };

  const handleSurveyFormChange = <K extends keyof CycleSurveyResponse>(key: K, value: CycleSurveyResponse[K]) => {
    setSurveyForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSurveyToggleArea = (area: string) => {
    setSurveyForm((prev) => ({
      ...prev,
      q5ImprovementAreas: prev.q5ImprovementAreas.includes(area)
        ? prev.q5ImprovementAreas.filter((item) => item !== area)
        : [...prev.q5ImprovementAreas, area],
    }));
  };

  const handleSubmitSurvey = async () => {
    if (!latestCompletedSurveyCycle || !canSubmitSurvey) return;

    const response: CycleSurveyResponse = {
      ...surveyForm,
      q1TrackingMethodOther: surveyForm.q1TrackingMethod === '其他'
        ? surveyForm.q1TrackingMethodOther?.trim() || ''
        : '',
      q6AlmostClosedMoment: surveyForm.q6AlmostClosedMoment.trim(),
      q7FeatureWouldNotReuse: surveyForm.q7FeatureWouldNotReuse.trim(),
      q8ComplaintLine: surveyForm.q8ComplaintLine.trim(),
    };

    updateSurveyStatusByCycle(latestCompletedSurveyCycle.cycleId, (current) => ({
      ...current,
      status: 'completed',
      completedAt: todayStr,
      response,
    }));

    if (isSupabaseConfigured && supabaseUserId) {
      try {
        await insertSurveyResponse({
          user_id: supabaseUserId,
          answers: {
            cycle_id: latestCompletedSurveyCycle.cycleId,
            cycle_number: latestCompletedSurveyCycle.cycleNumber,
            ...response,
          },
          survey_version: 'v1',
        });
      } catch (error) {
        setCycleSyncError(`问卷云端保存失败：${getAuthErrorMessage(error)}，本地结果已保留`);
      }
    } else if (isSupabaseConfigured && !supabaseUserId) {
      setCycleSyncError('未登录账号：问卷仅保存在本地，登录后可继续提交到云端');
    }

    setShowCycleSurvey(false);
    setSurveyForm(createEmptySurveyResponse());
  };

  const handleAuthSubmit = async () => {
    if (!isSupabaseConfigured) {
      setAuthMessage(getSupabaseConfigError());
      return;
    }

    const email = authEmail.trim();
    if (!email || !authPassword) {
      setAuthMessage('请输入邮箱和密码');
      return;
    }

    setAuthLoading(true);
    setAuthMessage(null);

    try {
      if (authMode === 'signup') {
        const data = await signUpWithEmail(email, authPassword);
        setLastSignupEmail(email);
        if (!data.session) {
          setAuthMessage('注册成功，请前往邮箱完成验证后再登录；如未收到请检查垃圾箱并重发');
        } else {
          setAuthMessage('注册并登录成功');
        }
      } else {
        await signInWithEmail(email, authPassword);
        setAuthMessage('登录成功');
      }
    } catch (error) {
      setAuthMessage(getAuthErrorMessage(error));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendPhoneOtp = async () => {
    if (!isSupabaseConfigured) {
      setAuthMessage(getSupabaseConfigError());
      return;
    }

    const phone = normalizeMainlandPhone(authPhone);
    if (!phone || !/^\+\d{8,15}$/.test(phone)) {
      setAuthMessage('请输入正确手机号，例如 13800138000');
      return;
    }

    setAuthLoading(true);
    setAuthMessage(null);
    try {
      await sendPhoneLoginOtp(phone);
      setAuthPhone(phone);
      setSmsCooldown(60);
      setAuthMessage('验证码已发送，10 分钟内有效');
    } catch (error) {
      setAuthMessage(getAuthErrorMessage(error));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    if (!isSupabaseConfigured) {
      setAuthMessage(getSupabaseConfigError());
      return;
    }

    const phone = normalizeMainlandPhone(authPhone);
    const token = authOtp.trim();
    if (!phone || !token) {
      setAuthMessage('请输入手机号和短信验证码');
      return;
    }

    setAuthLoading(true);
    setAuthMessage(null);
    try {
      await verifyPhoneLoginOtp(phone, token);
      setAuthPhone(phone);
      setAuthOtp('');
      setAuthMessage('手机号登录成功');
    } catch (error) {
      setAuthMessage(getAuthErrorMessage(error));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAuthSignOut = async () => {
    setAuthLoading(true);
    try {
      await signOutFromSupabase();
      setSupabaseUserId(null);
      setAuthMessage('已退出登录');
    } catch (error) {
      setAuthMessage(getAuthErrorMessage(error));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResendSignupMail = async () => {
    const email = lastSignupEmail || authEmail.trim();
    if (!email) {
      setAuthMessage('请输入邮箱后再重发确认邮件');
      return;
    }

    try {
      await resendSignupConfirmation(email);
      setAuthMessage('确认邮件已重发，请检查收件箱和垃圾箱');
    } catch (error) {
      setAuthMessage(getAuthErrorMessage(error));
    }
  };

  const handleSendPasswordReset = async () => {
    if (!isSupabaseConfigured) {
      setAuthMessage(getSupabaseConfigError());
      return;
    }

    const email = authEmail.trim();
    if (!email) {
      setAuthMessage('请输入邮箱后再发送重置邮件');
      return;
    }

    setAuthLoading(true);
    setAuthMessage(null);
    try {
      await sendPasswordResetEmail(email);
      setAuthMessage('重置密码邮件已发送，请检查收件箱和垃圾箱');
    } catch (error) {
      setAuthMessage(getAuthErrorMessage(error));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleUpdatePassword = async () => {
    if (!newPassword || newPassword.length < 6) {
      setAuthMessage('请输入至少 6 位的新密码');
      return;
    }

    setAuthLoading(true);
    setAuthMessage(null);
    try {
      await updateCurrentUserPassword(newPassword);
      setNewPassword('');
      setIsPasswordRecovery(false);
      setAuthMessage('密码已更新，可以继续使用当前账号');
    } catch (error) {
      setAuthMessage(getAuthErrorMessage(error));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRetryCloudSync = async () => {
    if (!cycleData || !supabaseUserId) {
      setCycleSyncError('请先登录账号后重试云端同步');
      return;
    }
    await saveCycleData(cycleData);
  };

  const refreshBestieRelationships = async () => {
    if (!isSupabaseConfigured || !supabaseUserId) {
      setBestieRelationships([]);
      setBestieDisplayNames({});
      return;
    }

    setBestieLoading(true);
    try {
      const rows = await fetchBestieRelationships(supabaseUserId);
      setBestieRelationships(rows);
      setBestieMessage(null);
    } catch (error) {
      setBestieMessage(`Bestie 列表同步失败：${getAuthErrorMessage(error)}`);
      console.warn('[supabase] fetch bestie relationships failed', error);
    } finally {
      setBestieLoading(false);
    }

    // Nicknames are cosmetic: a failure here must never break the relationship
    // list, it just falls back to the id-derived name.
    try {
      setBestieDisplayNames(await fetchBestieDisplayNames());
    } catch (error) {
      console.warn('[supabase] fetch bestie display names failed', error);
    }
  };

  const refreshBestieResponses = async () => {
    if (!isSupabaseConfigured || !supabaseUserId) {
      setBestieResponseAlert(null);
      return;
    }

    try {
      const responses = await fetchBestieResponsesForOwner(supabaseUserId);
      const seen = getSeenBestieResponseIds();
      const latestUnseen = responses.find((response) => !seen.has(response.id)) ?? null;
      setBestieResponseAlert(latestUnseen);
    } catch (error) {
      console.warn('[supabase] fetch bestie responses failed', error);
    }
  };

  const refreshBestieInbox = async () => {
    if (!isSupabaseConfigured || !supabaseUserId) {
      setBestieInbox([]);
      setBestieInboxMessage(null);
      return;
    }

    setBestieInboxLoading(true);
    try {
      const notifications = await fetchBestieNotificationInbox(supabaseUserId);
      setBestieInbox(notifications);
      setBestieInboxMessage(null);
    } catch (error) {
      setBestieInboxMessage(`闺蜜关怀同步失败：${getAuthErrorMessage(error)}`);
      console.warn('[supabase] fetch bestie inbox failed', error);
    } finally {
      setBestieInboxLoading(false);
    }
  };

  const handleSendBestieResponse = async (notification: BestieInboxNotification, payload: { cardId?: string; emoji?: string }) => {
    if (!supabaseUserId) {
      setBestieInboxMessage('请先登录账号后再回应');
      return;
    }

    setBestieInboxLoading(true);
    setBestieInboxMessage(null);
    try {
      await insertBestieResponse({
        notification_id: notification.notification_id,
        responder_id: supabaseUserId,
        card_id: payload.cardId ?? null,
        emoji: payload.emoji ?? null,
      });
      setBestieInbox((prev) => prev.filter((item) => item.notification_id !== notification.notification_id));
      setBestieInboxMessage('你的关怀已经送达');
    } catch (error) {
      const message = getAuthErrorMessage(error);
      const lower = message.toLowerCase();
      if (lower.includes('duplicate key') || lower.includes('bestie_responses_one_per_responder')) {
        setBestieInbox((prev) => prev.filter((item) => item.notification_id !== notification.notification_id));
        setBestieInboxMessage('你已经回应过这条状态啦');
      } else {
        setBestieInboxMessage(`发送失败：${message}`);
      }
      console.warn('[supabase] insert bestie response failed', error);
    } finally {
      setBestieInboxLoading(false);
    }
  };

  const notifyAcceptedBesties = async (type: BestieNotificationType) => {
    if (!isSupabaseConfigured || !supabaseUserId) return;

    try {
      const created = await insertBestieNotificationForAcceptedBesties(supabaseUserId, type);
      if (created) {
        setBestieMessage(type === 'pms' ? '已悄悄通知你的 Bestie：你可能正在 PMS。' : '已通知你的 Bestie：今天是经期第一天。');
      }
    } catch (error) {
      setBestieMessage(`Bestie 通知发送失败：${getAuthErrorMessage(error)}`);
      console.warn('[supabase] insert bestie notification failed', error);
    }
  };

  const openPMSBestieEntry = () => {
    setActiveTab('care');
    setShowPMSPrompt(false);
    setIsChangingBestie(false);
    if (pmsSession?.date === todayStr) {
      setShowPMSChat(true);
      return;
    }
    setShowPMSSelect(true);
  };

  const handleDeleteBestieRelationship = async (relationshipId: string) => {
    setBestieLoading(true);
    setBestieMessage(null);
    try {
      await deleteBestieRelationship(relationshipId);
      setBestieRelationships((prev) => prev.filter((relationship) => relationship.id !== relationshipId));
      setBestieMessage('已移除这个 Bestie');
    } catch (error) {
      setBestieMessage(`删除失败：${getAuthErrorMessage(error)}`);
    } finally {
      setBestieLoading(false);
    }
  };

  const bestieInviteLink = (() => {
    if (!supabaseUserId || typeof window === 'undefined') return '';
    const url = new URL('/', window.location.origin);
    url.searchParams.set('bestieInvite', supabaseUserId);
    return url.toString();
  })();

  const handleCopyBestieInviteLink = async () => {
    if (!bestieInviteLink) {
      setBestieMessage('请先登录账号，再生成邀请链接');
      return;
    }

    try {
      await navigator.clipboard.writeText(bestieInviteLink);
      setBestieMessage('邀请链接已复制');
    } catch {
      setBestieMessage('复制失败，可以手动选中链接复制');
    }
  };

  const acceptBestieInviteById = async (inviterId: string): Promise<boolean> => {
    if (!supabaseUserId) {
      setBestieMessage('请先登录 / 注册，登录后即可接受邀请');
      return false;
    }
    if (!UUID_PATTERN.test(inviterId)) {
      setBestieMessage('邀请码格式不正确，请粘贴完整的邀请链接或邀请码');
      return false;
    }
    if (inviterId === supabaseUserId) {
      setBestieMessage('这是你自己的邀请码，复制后发给朋友吧');
      return false;
    }
    // 上限拦截：已绑满 3 位且邀请方还不是自己的 bestie 时拒绝
    // （数据库 trigger 会兜底，这里提前给出中文提示）
    if (acceptedBestieCount >= 3 && !acceptedBestiePartnerIds.has(inviterId)) {
      setBestieMessage('最多只能绑定 3 位 Bestie，先和其中一位解除关系，再接受新邀请吧');
      return false;
    }
    setBestieLoading(true);
    try {
      await acceptBestieInvite(inviterId);
      setBestieMessage('已接受邀请，你们已经成为 Bestie');
      await refreshBestieRelationships();
      await refreshBestieInbox();
      return true;
    } catch (error) {
      setBestieMessage(`接受 Bestie 邀请失败：${getAuthErrorMessage(error)}`);
      console.warn('[supabase] accept bestie invite failed', error);
      return false;
    } finally {
      setBestieLoading(false);
    }
  };

  const handleSubmitBestieInviteCode = async () => {
    const inviterId = parseBestieInviteInput(bestieInviteInput);
    if (!inviterId) {
      setBestieMessage('没识别出邀请码，请粘贴完整的邀请链接或邀请码');
      return;
    }
    const ok = await acceptBestieInviteById(inviterId);
    if (ok) setBestieInviteInput('');
  };

  const dismissBestieResponseAlert = () => {
    if (bestieResponseAlert) {
      markBestieResponseSeen(bestieResponseAlert.id);
    }
    setBestieResponseAlert(null);
  };

  useEffect(() => {
    if (!supabaseUserId) return;

    const inviterId = pendingBestieInviteId || localStorage.getItem(BESTIE_INVITE_STORAGE_KEY);
    if (!inviterId) return;

    let cancelled = false;
    (async () => {
      const accepted = await acceptBestieInviteById(inviterId);
      if (!accepted || cancelled) return;
      localStorage.removeItem(BESTIE_INVITE_STORAGE_KEY);
      setPendingBestieInviteId(null);
    })();

    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabaseUserId, pendingBestieInviteId]);

  useEffect(() => {
    if (!supabaseUserId) {
      setBestieRelationships([]);
      setBestieResponseAlert(null);
      setBestieInbox([]);
      return;
    }

    refreshBestieRelationships();
    refreshBestieResponses();
    refreshBestieInbox();
    const interval = window.setInterval(() => {
      refreshBestieResponses();
      refreshBestieInbox();
    }, 60_000);

    return () => window.clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabaseUserId]);

  const supabaseConfigError = getSupabaseConfigError();
  const hasCloudSyncIssue = Boolean(cycleSyncError && cycleSyncError !== supabaseConfigError);
  // 双向统计：自己邀请的（user_id）和接受邀请绑定的（bestie_id）都算，
  // 同一对用户互发邀请形成两行时按对方去重，只算 1 位。
  const acceptedBestiePartnerIds = new Set(
    bestieRelationships
      .filter((relationship) => relationship.status === 'accepted'
        && (relationship.user_id === supabaseUserId || relationship.bestie_id === supabaseUserId))
      .map((relationship) => (
        relationship.user_id === supabaseUserId ? relationship.bestie_id : relationship.user_id
      ))
  );
  const acceptedBestieCount = supabaseUserId ? acceptedBestiePartnerIds.size : 0;
  const sortedPeriodHistory = [...periodHistory].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const latestPeriodInterval = sortedPeriodHistory.length >= 2
    ? daysBetween(sortedPeriodHistory[0].date, sortedPeriodHistory[1].date)
    : null;
  const latestPeriodIntervalIsAbnormal = latestPeriodInterval !== null && (latestPeriodInterval < 18 || latestPeriodInterval > 40);
  const activeTabConfig = {
    today: { eyebrow: 'Today rhythm', desc: '今天的身体信号、情绪打卡和行动安排集中在这里。' },
    care: { eyebrow: 'Companion', desc: 'AI PMS Bestie 和真实 Bestie 都在这里。' },
    alerts: { eyebrow: 'Signals', desc: '经期间隔、痛经分级和重要行程规避。' },
    mine: { eyebrow: 'Profile', desc: '周期设置、PMS 开关、账号同步和隐私边界。' },
  }[activeTab];

  const SOSInitModal = () => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
        <h3 className="text-xl font-serif font-medium mb-2 text-center">你现在感到疼痛吗？</h3>
        <p className="text-sm text-gray-600 text-center mb-6">我们可以根据你的感受给出分级建议。</p>
        <div className="space-y-3">
          <button
            onClick={() => {
              dismissSOSForToday();
              setShowSOSInit(false);
            }}
            className="w-full bg-gray-100 text-gray-800 rounded-xl py-3 font-medium hover:bg-gray-200 transition-colors"
          >
            还好，没有
          </button>
          <button
            onClick={() => {
              setShowSOSInit(false);
              setShowSOSLevel(true);
            }}
            className="w-full bg-rose-600 text-white rounded-xl py-3 font-medium hover:bg-rose-700 transition-colors"
          >
            有一些
          </button>
        </div>
      </motion.div>
    </motion.div>
  );

  const SOSLevelModal = () => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
        <h3 className="text-xl font-serif font-medium mb-2 text-center">请选择更接近你的疼痛程度</h3>
        <div className="space-y-3 mt-5">
          <button
            onClick={() => {
              setShowSOSLevel(false);
              setSOSLevel(1);
            }}
            className="w-full text-left p-4 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 transition-colors"
          >
            <p className="text-sm font-medium text-rose-800 mb-1">一级疼痛</p>
            <p className="text-sm text-rose-700">像肚子被轻轻捏了一下，有点不舒服但还能正常活动</p>
          </button>
          <button
            onClick={() => {
              setShowSOSLevel(false);
              setSOSLevel(2);
            }}
            className="w-full text-left p-4 bg-amber-50 border border-amber-200 rounded-xl hover:bg-amber-100 transition-colors"
          >
            <p className="text-sm font-medium text-amber-800 mb-1">二级疼痛</p>
            <p className="text-sm text-amber-700">像肚子被持续拧着，需要停下来休息</p>
          </button>
          <button
            onClick={() => {
              setShowSOSLevel(false);
              setSOSLevel(3);
            }}
            className="w-full text-left p-4 bg-red-50 border border-red-200 rounded-xl hover:bg-red-100 transition-colors"
          >
            <p className="text-sm font-medium text-red-800 mb-1">三级疼痛</p>
            <p className="text-sm text-red-700">像肚子被用力攥住，无法正常活动、冒冷汗或想吐</p>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );

  const SOSLevel1Modal = () => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
        <h3 className="text-xl font-serif font-medium mb-4 text-center">听起来是轻度不适，你可以这样做</h3>
        <div className="space-y-3 text-sm text-gray-700">
          <p>1. 🧘 轻柔拉伸或瑜伽：猫牛式、婴儿式可以放松腰腹肌肉，减少子宫收缩带来的紧绷感</p>
          <p>2. 🌡️ 热敷腹部：热敷可促进局部血液循环，缓解前列腺素引起的痉挛（建议 40-45°C，每次 15-20 分钟）</p>
          <p>3. 🎵 转移注意力：听音乐、看轻松的内容，大脑的注意力分散可以降低痛感感知</p>
          <p>4. 🍵 温热饮品：一杯温热的姜茶或温水，喝着舒服，也帮身体放松下来</p>
          <p>5. 💊 如有需要：可以考虑布洛芬等非处方止痛药，按说明书使用；拿不准怎么用，问问药师或医生</p>
        </div>
        <div className="mt-5 p-3 bg-rose-50 border border-rose-100 rounded-xl">
          <p className="text-xs text-rose-700 leading-relaxed">
            前列腺素是引起痛经的主要原因，它会让子宫肌肉强烈收缩。以上方法都有助于减少其影响。
          </p>
        </div>
        <button
          onClick={() => {
            dismissSOSForToday();
            setSOSLevel(null);
          }}
          className="w-full mt-5 bg-rose-600 text-white rounded-xl py-3 font-medium hover:bg-rose-700 transition-colors"
        >
          好的，我去试试
        </button>
      </motion.div>
    </motion.div>
  );

  const SOSLevel2Modal = () => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
        <h3 className="text-xl font-serif font-medium mb-3 text-center">你的身体在说：需要休息了</h3>
        <p className="text-sm text-gray-600 leading-relaxed mb-4">
          这个程度的疼痛值得被认真对待。先让自己停下来，找个舒适的地方休息。
        </p>
        <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 mb-4">
          <p className="text-sm font-medium text-gray-800 mb-2">建议记录这些信息：</p>
          <ul className="space-y-1 text-sm text-gray-700">
            <li>• 疼痛位置（下腹、腰部、大腿内侧？）</li>
            <li>• 疼痛性质（持续性、阵发性、刺痛、坠痛？）</li>
            <li>• 伴随症状（恶心、头痛、腹泻？）</li>
            <li>• 疼痛开始时间</li>
          </ul>
        </div>
        <div className="space-y-2 text-sm text-gray-700 mb-4">
          <p>1. 🌡️ 热敷腹部和腰部，可以同时使用两个热水袋</p>
          <p>2. 🧘 侧卧蜷缩（胎儿式），减少腹部张力</p>
          <p>3. 💊 如家中备有布洛芬且无禁忌，可按说明书服用；拿不准怎么用，问问药师或医生</p>
        </div>
        <div className="p-3 bg-amber-50 border border-amber-100 rounded-xl">
          <p className="text-xs text-amber-800 leading-relaxed">
            如果这种程度的疼痛每次经期都出现，建议下次就诊时告诉医生，可能需要排查子宫内膜异位症等情况。
          </p>
        </div>
        <button
          onClick={() => {
            dismissSOSForToday();
            setSOSLevel(null);
          }}
          className="w-full mt-5 bg-amber-600 text-white rounded-xl py-3 font-medium hover:bg-amber-700 transition-colors"
        >
          我会记录下来
        </button>
      </motion.div>
    </motion.div>
  );

  const SOSLevel3Modal = () => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
        <h3 className="text-xl font-serif font-medium mb-3 text-center">你现在的状态需要被好好照顾</h3>
        <p className="text-sm text-gray-700 leading-relaxed mb-4">
          你描述的症状比较严重，建议你考虑今天就医，让专业的人来帮助你。
        </p>
        <div className="space-y-2 text-sm text-gray-700 mb-4">
          <p>1. 🌡️ 热敷腹部，保持温暖</p>
          <p>2. 🛋️ 平躺或侧卧，避免站立</p>
          <p>3. 💊 如果家中有布洛芬且无禁忌，可以先服用</p>
          <p>4. 🧊 如果冒冷汗，用温毛巾擦拭，保持体温</p>
        </div>
        <div className="p-3 bg-red-50 border border-red-100 rounded-xl mb-3">
          <p className="text-xs text-red-700 leading-relaxed">
            前往医院时，可以告诉医生：疼痛程度、开始时间、伴随症状（冷汗/恶心/呕吐）。
          </p>
        </div>
        <p className="text-xs text-gray-500 mb-5">以上建议仅供参考，不构成医疗诊断。请以医生的判断为准。</p>
        <button
          onClick={() => {
            dismissSOSForToday();
            setSOSLevel(null);
          }}
          className="w-full bg-red-600 text-white rounded-xl py-3 font-medium hover:bg-red-700 transition-colors"
        >
          我明白了，我会去看医生
        </button>
      </motion.div>
    </motion.div>
  );

  const renderCycleSurveyModal = () => (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-4"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-[#fcfcf9] w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex justify-between items-center mb-2">
          <div>
            <h2 className="text-xl font-serif font-medium">周期结束小问卷</h2>
            <p className="text-xs text-gray-400 mt-1">几分钟就好，可稍后，不影响继续使用。</p>
          </div>
          <button onClick={dismissCycleSurvey} className="p-2 bg-gray-100 rounded-full">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-6 mt-5">
          <SurveySingleChoiceQuestion
            title="Q1 你现在用什么方式记录经期？"
            options={SURVEY_Q1_OPTIONS}
            value={surveyForm.q1TrackingMethod}
            onChange={(value) => handleSurveyFormChange('q1TrackingMethod', value)}
          />
          {surveyForm.q1TrackingMethod === '其他' && (
            <input
              type="text"
              value={surveyForm.q1TrackingMethodOther || ''}
              onChange={(e) => handleSurveyFormChange('q1TrackingMethodOther', e.target.value)}
              placeholder="请简单写一下"
              className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
            />
          )}

          <SurveySingleChoiceQuestion
            title="Q2 经期前后你的工作/学习效率会变化吗？"
            options={SURVEY_Q2_OPTIONS}
            value={surveyForm.q2EfficiencyChange}
            onChange={(value) => handleSurveyFormChange('q2EfficiencyChange', value)}
          />

          <SurveySingleChoiceQuestion
            title="Q3 如果有一个工具能结合周期给建议/安排，你会用吗？"
            options={SURVEY_Q3_OPTIONS}
            value={surveyForm.q3WouldUseCycleTool}
            onChange={(value) => handleSurveyFormChange('q3WouldUseCycleTool', value)}
          />

          <SurveySingleChoiceQuestion
            title="Q4 付费意愿"
            options={SURVEY_Q4_OPTIONS}
            value={surveyForm.q4PaymentWillingness}
            onChange={(value) => handleSurveyFormChange('q4PaymentWillingness', value)}
          />

          <SurveyMultiChoiceQuestion
            title="Q5 你最想改善的是哪一块？（多选）"
            options={SURVEY_Q5_OPTIONS}
            values={surveyForm.q5ImprovementAreas}
            onToggle={handleSurveyToggleArea}
          />

          <SurveyTextQuestion
            title="Q6 用这个 App 的这几天，有没有哪个瞬间你差点想关掉它，或者觉得“这什么玩意儿”？请具体写：哪一页、哪个按钮、哪句话。"
            value={surveyForm.q6AlmostClosedMoment}
            onChange={(value) => handleSurveyFormChange('q6AlmostClosedMoment', value)}
          />

          <SurveyTextQuestion
            title="Q7 哪个功能你觉得不会再用第二次，或者根本没搞懂它想干嘛？请写功能名 + 原因。"
            value={surveyForm.q7FeatureWouldNotReuse}
            onChange={(value) => handleSurveyFormChange('q7FeatureWouldNotReuse', value)}
          />

          <SurveyTextQuestion
            title="Q8 用 App 时你脑子里有没有闪过一句很想吐槽的话？请原样写下来。"
            value={surveyForm.q8ComplaintLine}
            onChange={(value) => handleSurveyFormChange('q8ComplaintLine', value)}
          />
        </div>

        <div className="flex gap-3 mt-6">
          <button
            onClick={dismissCycleSurvey}
            className="flex-1 bg-gray-100 text-gray-700 rounded-xl py-3 font-medium hover:bg-gray-200 transition-colors"
          >
            稍后再说
          </button>
          <button
            onClick={handleSubmitSurvey}
            disabled={!canSubmitSurvey}
            className={cn(
              'flex-1 rounded-xl py-3 font-medium transition-colors',
              canSubmitSurvey
                ? 'bg-[#87A878] text-white hover:bg-[#6d8f60]'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            )}
          >
            提交问卷
          </button>
        </div>
      </motion.div>
    </motion.div>
  );

  return (
    <div className="min-h-screen pb-28 bg-[radial-gradient(circle_at_top,#87A87822,transparent_38%),#fcfcf9]">
      {/* Header */}
      <header className="px-5 pt-10 pb-5">
        <div className="max-w-md mx-auto">
          <div className="flex justify-between items-center mb-5">
            <div>
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#6d8f60] font-semibold">{activeTabConfig.eyebrow}</p>
              <h1 className="text-3xl font-serif font-medium tracking-tight">CycleFlow</h1>
              <p className="text-xs text-gray-500 mt-1 max-w-[260px] leading-relaxed">{activeTabConfig.desc}</p>
            </div>
            <button
              onClick={() => setActiveTab('mine')}
              className="relative w-10 h-10 rounded-full bg-white/85 border border-black/5 shadow-sm flex items-center justify-center hover:bg-white transition-colors"
              aria-label="打开我的"
            >
              <span
                className={cn(
                  'absolute right-2 top-2 w-2.5 h-2.5 rounded-full border border-white',
                  hasCloudSyncIssue
                    ? 'bg-amber-400'
                    : supabaseUserId
                      ? 'bg-[#87A878]'
                      : 'bg-gray-300'
                )}
              />
              <Settings className="w-5 h-5 text-gray-700" />
            </button>
          </div>

          {cycleData && activeTab === 'today' && (() => {
            const phaseColors: Record<PhaseKey, string> = {
              Menstrual: '#D97790',
              Follicular: '#87A878',
              Ovulatory: '#D8A928',
              Luteal: '#8A75B8',
            };
            const phaseColor = phaseColors[currentPhaseKey];
            const normalizedDay = ((cycleDay - 1) % cycleData.cycleLength) + 1;
            const progress = Math.min(100, Math.max(4, (normalizedDay / cycleData.cycleLength) * 100));
            const nextPeriodDate = addDays(cycleData.startDate, cycleData.cycleLength);
            const predictionMargin = getPredictionMarginDays(periodHistory.map((record) => record.date));
            const currentMood = moodLogs.find(l => l.date === todayStr)?.mood;
            const checkedSupplementCount = computedSupplements.filter((sup) =>
              supplementLogs.find(l => l.date === todayStr && l.supplement === sup.name)?.checked
            ).length;
            const todayPrimary = interventionState?.active
              ? '今天重点：按医生或药师确认的方案执行，并留意身体反应。'
              : currentPhase.task;
            const phaseSteps: PhaseKey[] = ['Menstrual', 'Follicular', 'Ovulatory', 'Luteal'];

            return (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.25, 0.46, 0.45, 0.94] }}
                className="overflow-hidden rounded-[2rem] bg-white/78 border border-white shadow-[0_24px_70px_rgba(74,91,63,0.16)]"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${phaseColor}16, transparent 46%), repeating-linear-gradient(120deg, transparent 0 18px, ${phaseColor}08 18px 19px)`,
                }}
              >
                <div className="relative p-5">
                  <div
                    className="absolute inset-x-0 top-0 h-1"
                    style={{ background: `linear-gradient(90deg, ${phaseColor}, #87A878)` }}
                  />
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: phaseColor }}>
                        {currentPhase.enName}
                      </p>
                      <h2 className="text-3xl font-serif font-semibold text-gray-900 mt-1">{currentPhase.name}</h2>
                      <p className="text-sm text-gray-500 mt-1">{currentPhase.description}</p>
                      <div className="inline-flex items-center gap-2 mt-3 rounded-full bg-white/80 border border-black/5 px-3 py-1.5 shadow-sm">
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: phaseColor }} />
                        <span className="text-xs font-medium text-gray-700">{currentPhase.shortAdvice}</span>
                      </div>
                    </div>
                    <div className="relative w-24 h-24 flex-shrink-0">
                      <div
                        className="absolute inset-0 rounded-full"
                        style={{
                          background: `conic-gradient(${phaseColor} ${progress}%, #eef1e8 0)`,
                        }}
                      />
                      <div className="absolute inset-2 rounded-full bg-[#fcfcf9] flex flex-col items-center justify-center shadow-inner">
                        <span className="text-[10px] uppercase tracking-widest text-gray-400">Day</span>
                        <span className="text-3xl font-serif leading-none" style={{ color: phaseColor }}>{normalizedDay}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 h-2 rounded-full bg-[#e8ede2] overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.7, ease: 'easeOut' }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: phaseColor }}
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1 mt-3">
                    {phaseSteps.map((phase) => (
                      <div key={phase} className="min-w-0">
                        <div
                          className={cn(
                            'h-1.5 rounded-full transition-colors',
                            phase === currentPhaseKey ? 'bg-[#5A5A40]' : 'bg-[#dfe6d8]'
                          )}
                        />
                        <p className={cn(
                          'mt-1 text-[9px] uppercase truncate',
                          phase === currentPhaseKey ? 'text-[#5A5A40] font-semibold' : 'text-gray-300'
                        )}>
                          {PHASES[phase].enName.slice(0, 3)}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 p-4 rounded-2xl bg-[#f3f6ef] border border-[#87A878]/20">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-[#6d8f60] font-semibold mb-2">今日重点</p>
                    <p className="text-sm leading-relaxed text-gray-800">{todayPrimary}</p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-4">
                    <div className="rounded-2xl bg-white border border-black/5 p-3">
                      <p className="text-[10px] text-gray-400 uppercase tracking-wider">Next</p>
                      <p className="text-xs font-medium text-gray-800 mt-1">{nextPeriodDate}</p>
                      <p className="text-[10px] text-gray-400 mt-0.5">预测窗口 ±{predictionMargin} 天</p>
                    </div>
                    <div className="rounded-2xl bg-white border border-black/5 p-3">
                      <p className="text-[10px] text-gray-400 uppercase tracking-wider">Mood</p>
                      <p className="text-xs font-medium text-gray-800 mt-1">{currentMood ? '今日已记录' : '待记录'}</p>
                    </div>
                    <div className="rounded-2xl bg-white border border-black/5 p-3">
                      <p className="text-[10px] text-gray-400 uppercase tracking-wider">Stack</p>
                      <p className="text-xs font-medium text-gray-800 mt-1">{checkedSupplementCount}/{computedSupplements.length || 0}</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 p-3 bg-[#f7f8f3] border-t border-black/5">
                  {periodHistory.some(r => r.date === todayStr) ? (
                    <button
                      onClick={handleUndoTodayPeriod}
                      className="col-span-2 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-[#87A878]/12 border border-[#87A878]/25 text-[#4a6e3d] text-sm font-medium hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 transition-colors"
                      aria-label="撤回今天来月经的标记"
                    >
                      <Undo2 className="w-4 h-4" />
                      已标记今天来月经 · 点击撤回
                    </button>
                  ) : (
                    <button
                      onClick={() => setShowPeriodConfirmation(true)}
                      className="flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-[#87A878] text-white text-sm font-medium hover:bg-[#6d8f60] transition-colors"
                    >
                      <Calendar className="w-4 h-4" />
                      今天来月经了
                    </button>
                  )}

                  {currentPhaseKey === 'Menstrual' && !sosDismissedToday ? (
                    <button
                      onClick={() => setShowSOSInit(true)}
                      className="flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-rose-50 border border-rose-100 text-rose-700 text-sm font-medium hover:bg-rose-100 transition-colors"
                    >
                      <AlertCircle className="w-4 h-4" />
                      SOS
                    </button>
                  ) : pmsSession && pmsSession.date === todayStr ? (
                    <button
                      onClick={() => setShowPMSChat(true)}
                      className="flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-white border border-[#87A878]/25 text-[#4a6e3d] text-sm font-medium hover:bg-[#87A878]/10 transition-colors"
                    >
                      <Smile className="w-4 h-4" />
                      继续聊
                    </button>
                  ) : !interventionState ? (
                    <button
                      onClick={() => setShowEventDateModal(true)}
                      className="flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-white border border-black/5 text-gray-700 text-sm font-medium hover:bg-gray-50 transition-colors"
                    >
                      <Briefcase className="w-4 h-4" />
                      规划行程
                    </button>
                  ) : interventionState.active ? (
                    <button
                      onClick={handleExitIntervention}
                      className="flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-purple-50 border border-purple-100 text-purple-700 text-sm font-medium hover:bg-purple-100 transition-colors"
                    >
                      退出干预
                    </button>
                  ) : (
                    <button
                      onClick={handleStartMedication}
                      className="flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-purple-600 text-white text-sm font-medium hover:bg-purple-700 transition-colors"
                    >
                      已确认方案，开始记录
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })()}

        {(activeTab === 'today' || activeTab === 'care') && bestieResponseAlert && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-3 rounded-2xl border border-[#87A878]/25 bg-white px-4 py-3 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-[#87A878]/12 text-[#6d8f60] flex items-center justify-center flex-shrink-0">
                  <Heart className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">
                    {getBestieDisplayName(bestieResponseAlert.responder_id, bestieDisplayNames)} 给你发了一个拥抱
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    {bestieResponseAlert.notification_type === 'period' ? '经期第一天的温柔补给已送达。' : 'PMS 时刻有人在认真接住你。'}
                  </p>
                </div>
              </div>
              <button
                onClick={dismissBestieResponseAlert}
                className="text-xs font-medium text-[#4a6e3d] bg-[#87A878]/10 rounded-full px-3 py-1.5 hover:bg-[#87A878]/15 whitespace-nowrap"
              >
                收下
              </button>
            </div>
          </motion.div>
        )}

        {activeTab === 'mine' && shouldShowSurveyInvite && latestCompletedSurveyCycle && (
          <div className="mt-3 p-4 bg-white border border-[#87A878]/20 rounded-2xl shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-gray-900">这一轮周期已经走完了。</p>
                <p className="text-xs text-gray-500 leading-relaxed mt-1">
                  如果你愿意，花 2-3 分钟告诉我们这段体验哪里顺手、哪里别扭。可稍后，不影响继续使用。
                </p>
              </div>
              <button onClick={dismissCycleSurvey} className="p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors">
                <X className="w-3.5 h-3.5 text-gray-500" />
              </button>
            </div>
            <div className="flex gap-2 mt-4">
              <button
                onClick={openCycleSurvey}
                className="flex-1 bg-[#87A878] text-white rounded-xl py-2.5 text-sm font-medium hover:bg-[#6d8f60] transition-colors"
              >
                去填写
              </button>
              <button
                onClick={dismissCycleSurvey}
                className="flex-1 bg-gray-100 text-gray-700 rounded-xl py-2.5 text-sm font-medium hover:bg-gray-200 transition-colors"
              >
                稍后再说
              </button>
            </div>
            <p className="text-[11px] text-gray-400 mt-2">第 {latestCompletedSurveyCycle.cycleNumber} 周期</p>
          </div>
        )}

        {activeTab === 'alerts' && interventionState && (
          <div className="mt-3 rounded-2xl border border-purple-100 bg-purple-50 px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs text-purple-800 leading-relaxed">
                {interventionState.active
                  ? `干预记录中：请只按医生或药师确认的药物、剂量和周期执行。App 提示不是处方。`
                  : `系统给出的参考开始时间是 ${interventionState.suggestedStartDate}。请在此之前咨询医生或药师并确认实际方案；该日期只是建议，不构成专业推荐。`}
              </p>
              <button
                onClick={handleExitIntervention}
                className="text-xs font-medium text-purple-700 hover:text-purple-900 whitespace-nowrap"
              >
                {interventionState.active ? '退出' : '删除'}
              </button>
            </div>
          </div>
        )}

        </div>
      </header>

      <main className="px-5 space-y-6 mt-2 max-w-md mx-auto">
        {cycleData && (
          <>
            {activeTab === 'today' && (
              <>
            {/* Module A: Cycle Dieting */}
            <ModuleCard title="精准饮食地图" icon={<Utensils className="w-5 h-5" />} subtitle="Cycle Dieting" index={0}>
              {interventionState?.active ? (
                <div className="p-4 bg-purple-50 rounded-xl border border-purple-100">
                  <p className="text-sm leading-relaxed text-purple-900">
                    干预记录期间优先遵循医生或药师给你的方案。饮食保持日常、规律即可；如有恶心、头痛或其他不适，请及时咨询专业人员。
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-sm leading-relaxed text-gray-700 mb-4">{activeDiet}</p>
                  {specialCondition !== 'none' && (
                    <p className="text-xs text-indigo-600 mb-4 bg-indigo-50 rounded-lg px-3 py-2">
                      {SPECIAL_CONDITIONS[specialCondition].name} 专属建议
                    </p>
                  )}
                  <MealPlanDisplay phase={currentPhaseKey} />
                </>
              )}
            </ModuleCard>

            {/* Module B: Supplement Stack */}
            <ModuleCard title="精准补剂清单" icon={<Pill className="w-5 h-5" />} subtitle="Supplement Stack" index={1}>
              {interventionState?.active ? (
                <div className="p-4 bg-purple-50 rounded-xl border border-purple-100">
                  <p className="text-sm leading-relaxed text-purple-900">
                    干预记录期间不提供额外补剂推荐。补剂可能与药物或个人健康状况相互影响，请先向医生或药师确认。
                  </p>
                </div>
              ) : computedSupplements.length === 0 ? (
                <p className="text-sm text-gray-500">在设置中添加你的补剂库，获取个性化清单。</p>
              ) : (
                <SupplementList
                  supplements={computedSupplements}
                  supplementLogs={supplementLogs}
                  todayStr={todayStr}
                  onToggle={handleToggleSupplement}
                />
              )}
            </ModuleCard>

            {/* Module C: Emotional Weather */}
            <ModuleCard title="情绪波动感知" icon={<Smile className="w-5 h-5" />} subtitle="Emotional Weather" index={2}>
              {interventionState?.active ? (
                <p className="text-sm text-gray-500 italic">干预记录期间暂不生成周期情绪解释；你仍可留意并记录身体与情绪变化。</p>
              ) : (
                <>
                  <MoodSelector
                    currentMood={moodLogs.find(l => l.date === todayStr)?.mood}
                    onSelect={handleLogMood}
                  />

                  {/* Mood Insight Display */}
                  {moodLogs.find(l => l.date === todayStr)?.mood && (
                    <MoodInsight
                      mood={moodLogs.find(l => l.date === todayStr)!.mood}
                      phase={currentPhaseKey}
                    />
                  )}
                </>
              )}
            </ModuleCard>

            {/* Module D: Adaptive Workout */}
            <ModuleCard title="动态运动策略" icon={<Activity className="w-5 h-5" />} subtitle="Adaptive Workout" index={3}>
              {interventionState?.active ? (
                <p className="text-sm text-gray-500 italic">干预记录期间请根据身体感受安排活动；如专业人员给出限制，以专业方案为准。</p>
              ) : (
                <>
                  <WorkoutDisplay phase={currentPhaseKey} />
                  {specialCondition !== 'none' && (
                    <p className="text-xs text-indigo-600 mt-3 bg-indigo-50 rounded-lg px-3 py-2">
                      {SPECIAL_CONDITIONS[specialCondition].notes}
                    </p>
                  )}
                  {ageWorkoutNote && (
                    <p className="text-xs text-amber-700 mt-2 bg-amber-50 rounded-lg px-3 py-2">{ageWorkoutNote}</p>
                  )}
                  {fitnessGoalNote && (
                    <p className="text-xs text-emerald-700 mt-2 bg-emerald-50 rounded-lg px-3 py-2">{fitnessGoalNote}</p>
                  )}
                  <div className="bg-white p-4 rounded-xl border border-black/5 shadow-sm mt-3">
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-3">今日体重记录（可选）</p>
                    <WeightInput
                      currentWeight={weightLogs.find(l => l.date === todayStr)?.weight}
                      onSave={handleLogWeight}
                      phase={currentPhaseKey}
                      fitnessGoal={fitnessGoal}
                    />
                  </div>
                </>
              )}
            </ModuleCard>

            {/* Module E: Task Pilot */}
            <ModuleCard title="任务处理指南" icon={<Briefcase className="w-5 h-5" />} subtitle="The Task Pilot" index={4}>
              {interventionState?.active ? (
                <p className="text-sm text-gray-500 italic">干预记录期间暂不提供周期任务建议。</p>
              ) : (
                <TaskPilotDisplay phase={currentPhaseKey} />
              )}
            </ModuleCard>
              </>
            )}

            {activeTab === 'care' && (
              <>
                <ModuleCard title="PMS Bestie" icon={<Smile className="w-5 h-5" />} subtitle="AI Companion" index={0}>
                  <div className="rounded-2xl border border-[#87A878]/20 bg-white p-4 shadow-sm">
                    <p className="text-sm leading-relaxed text-gray-700">
                      如果今天的情绪波动被识别为 PMS 时刻，这里会承接那次陪伴；你也可以主动来找她坐一会儿。
                    </p>
                    <button
                      type="button"
                      onClick={openPMSBestieEntry}
                      className="mt-4 w-full rounded-xl bg-[#87A878] px-4 py-3 text-sm font-medium text-white hover:bg-[#6d8f60] transition-colors"
                    >
                      {pmsSession?.date === todayStr ? '继续和 PMS Bestie 聊聊' : '选择 PMS Bestie'}
                    </button>
                  </div>
                </ModuleCard>

                <ModuleCard title="真实 Bestie" icon={<Heart className="w-5 h-5" />} subtitle="Bestie Care" index={1}>
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-[#87A878]/20 bg-white p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-gray-900">我的 Bestie</p>
                          <p className="text-xs text-gray-500 leading-relaxed mt-1">
                            已连接 {acceptedBestieCount}/3 位。她们只会看到 PMS / 经期状态，不会看到年龄、体重或症状细节。
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowSettings(true)}
                          className="rounded-full bg-[#87A878]/10 px-3 py-1.5 text-xs font-medium text-[#4a6e3d] hover:bg-[#87A878]/15 whitespace-nowrap"
                        >
                          管理
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-gray-900">闺蜜关怀</p>
                          <p className="text-xs text-gray-500 mt-1">
                            {supabaseUserId
                              ? bestieInbox.length > 0 ? `${bestieInbox.length} 条状态等你回应` : '暂时没有待回应状态'
                              : '登录后可以回应朋友分享的状态'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (!supabaseUserId) {
                              setActiveTab('mine');
                              setShowSettings(true);
                              return;
                            }
                            setShowBestieCare(true);
                            refreshBestieInbox();
                          }}
                          className="rounded-full bg-[#87A878] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#6d8f60] transition-colors"
                        >
                          打开
                        </button>
                      </div>
                    </div>

                    {bestieMessage && (
                      <p className="text-xs text-gray-600 px-1">{bestieMessage}</p>
                    )}
                  </div>
                </ModuleCard>
              </>
            )}

            {activeTab === 'alerts' && (
              <>
                <ModuleCard title="经期间隔预警" icon={<Calendar className="w-5 h-5" />} subtitle="Cycle Interval" index={0}>
                  <div className={cn(
                    'rounded-2xl border p-4',
                    latestPeriodIntervalIsAbnormal
                      ? 'border-amber-100 bg-amber-50'
                      : 'border-[#87A878]/20 bg-[#f7f9f4]'
                  )}>
                    <p className={cn(
                      'text-sm leading-relaxed',
                      latestPeriodIntervalIsAbnormal ? 'text-amber-900' : 'text-gray-700'
                    )}>
                      {latestPeriodInterval === null
                        ? '记录两次经期后，CycleFlow 会开始帮你观察间隔变化。'
                        : latestPeriodIntervalIsAbnormal
                          ? `最近两次经期间隔为 ${latestPeriodInterval} 天，建议留意压力、作息或身体状态变化。`
                          : `最近两次经期间隔为 ${latestPeriodInterval} 天，目前节律看起来比较稳定。`}
                    </p>
                  </div>
                </ModuleCard>

                <ModuleCard title="痛经分级" icon={<AlertCircle className="w-5 h-5" />} subtitle="Pain SOS" index={1}>
                  <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4">
                    <p className="text-sm text-rose-900 leading-relaxed">
                      经期不适时，按疼痛程度给出轻量分级建议。不是诊断，只帮你更快判断今天该怎么照顾自己。
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowSOSInit(true)}
                      className="mt-4 w-full rounded-xl bg-rose-600 px-4 py-3 text-sm font-medium text-white hover:bg-rose-700 transition-colors"
                    >
                      开始疼痛分级
                    </button>
                  </div>
                </ModuleCard>

                <ModuleCard title="规避重要行程" icon={<Briefcase className="w-5 h-5" />} subtitle="Plan Around Cycle" index={2}>
                  <div className="rounded-2xl border border-purple-100 bg-purple-50 p-4">
                    <p className="text-sm text-purple-900 leading-relaxed">
                      输入重要行程日期，CycleFlow 会检查是否接近预测经期，并给出提前规划提醒。
                    </p>
                    {interventionState ? (
                      <div className="mt-4 rounded-xl bg-white/80 border border-purple-100 px-3 py-3 text-xs text-purple-800 leading-relaxed">
                        行程：{interventionState.eventDate}；预测经期：{interventionState.predictedPeriodDate}
                      </div>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setShowEventDateModal(true)}
                      className="mt-4 w-full rounded-xl bg-[#5A5A40] px-4 py-3 text-sm font-medium text-white hover:bg-[#4d4d35] transition-colors"
                    >
                      规划重要行程
                    </button>
                  </div>
                </ModuleCard>
              </>
            )}

            {activeTab === 'mine' && (
              <>
                <ModuleCard title="个性化设置" icon={<Settings className="w-5 h-5" />} subtitle="Profile" index={0}>
                  <div className="rounded-2xl border border-[#87A878]/20 bg-white p-4 shadow-sm">
                    <p className="text-sm text-gray-700 leading-relaxed">
                      管理经期日期、平均周期、补剂库、运动目标和特殊状态。这里会影响首页的每日建议。
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowSettings(true)}
                      className="mt-4 w-full rounded-xl bg-[#87A878] px-4 py-3 text-sm font-medium text-white hover:bg-[#6d8f60] transition-colors"
                    >
                      打开设置
                    </button>
                  </div>
                </ModuleCard>

                <ModuleCard title="PMS 关怀开关" icon={<Smile className="w-5 h-5" />} subtitle="PMS" index={1}>
                  <div className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-gray-900">{profile?.pmsEnabled ? '已开启' : '未开启'}</p>
                        <p className="text-xs text-gray-500 leading-relaxed mt-1">开启后，首页情绪打卡才会触发 PMS Bestie 轻量提醒。</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSettings(true)}
                        className="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200 whitespace-nowrap"
                      >
                        去调整
                      </button>
                    </div>
                  </div>
                </ModuleCard>

                <ModuleCard title="问卷反馈" icon={<Cloud className="w-5 h-5" />} subtitle="Feedback" index={2}>
                  <div className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
                    <p className="text-sm text-gray-700 leading-relaxed">
                      周期结束后可以填写小问卷，帮助我们判断哪些功能真正有用、哪些地方还很别扭。
                    </p>
                    <button
                      type="button"
                      onClick={openCycleSurvey}
                      disabled={!latestCompletedSurveyCycle}
                      className="mt-4 w-full rounded-xl bg-[#5A5A40] px-4 py-3 text-sm font-medium text-white hover:bg-[#4d4d35] transition-colors disabled:bg-gray-100 disabled:text-gray-400"
                    >
                      {latestCompletedSurveyCycle ? '填写反馈问卷' : '完成一轮周期后开放'}
                    </button>
                  </div>
                </ModuleCard>

                <ModuleCard title="隐私边界" icon={<Heart className="w-5 h-5" />} subtitle="Privacy" index={3}>
                  <div className="rounded-2xl border border-[#87A878]/20 bg-[#f7f9f4] p-4">
                    <p className="text-sm text-gray-700 leading-relaxed">
                      PMS 聊天不入库；真实 Bestie 只看到 PMS / 经期状态，不看到年龄、体重、症状细节或问卷内容。
                    </p>
                  </div>
                </ModuleCard>
              </>
            )}

            {/* Module F: Period History */}
            {activeTab === 'alerts' && periodHistory.length > 0 && (
              <ModuleCard title="经期记录" icon={<Calendar className="w-5 h-5" />} subtitle="Period History" index={3}>
                <div className="space-y-2">
                  {sortedPeriodHistory.map((record, idx, arr) => {
                      const next = arr[idx + 1];
                      const interval = next
                        ? daysBetween(record.date, next.date)
                        : null;
                      const isAbnormal = interval !== null && (interval < 18 || interval > 40);
                      const cycleMeta = completedSurveyCycleByDate[record.date];
                      const surveyState = cycleMeta ? surveyStatusByCycle[cycleMeta.cycleId] : null;
                      const isSwiped = swipedPeriodId === record.id;
                      return (
                        <div key={record.id} className="relative overflow-hidden rounded-xl">
                          <button
                            type="button"
                            onClick={() => handleDeletePeriodRecord(record.id)}
                            className="absolute inset-y-0 left-0 w-16 bg-rose-500 text-white text-xs font-medium flex items-center justify-center"
                          >
                            删除
                          </button>
                          <div
                            onTouchStart={(event) => setPeriodSwipeStartX(event.touches[0]?.clientX ?? null)}
                            onTouchEnd={(event) => {
                              if (periodSwipeStartX === null) return;
                              const deltaX = (event.changedTouches[0]?.clientX ?? periodSwipeStartX) - periodSwipeStartX;
                              if (deltaX > 50) setSwipedPeriodId(record.id);
                              if (deltaX < -30) setSwipedPeriodId(null);
                              setPeriodSwipeStartX(null);
                            }}
                            className={cn(
                              'relative p-3 bg-white rounded-xl border border-black/5 shadow-sm transition-transform',
                              isSwiped && 'translate-x-16'
                            )}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm text-gray-700">{record.date}</span>
                              <div className="flex items-center gap-2">
                                {interval !== null && (
                                  <span className={cn("text-xs px-2 py-1 rounded-full", isAbnormal ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-500")}>
                                    距上次 {interval} 天{isAbnormal ? ' ⚠' : ''}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeletePeriodRecord(record.id)}
                                  className="p-1.5 rounded-full bg-gray-100 text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                                  aria-label="删除经期记录"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            {cycleMeta && surveyState?.status === 'completed' && (
                              <p className="text-xs text-[#4a6e3d] mt-2 bg-[#87A878]/10 rounded-lg px-2.5 py-1.5 inline-block">
                                第 {cycleMeta.cycleNumber} 周期问卷已完成
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  <p className="text-[11px] text-gray-400 px-1">误触时可右滑某条记录删除。</p>
                </div>
              </ModuleCard>
            )}

          </>
        )}
      </main>

      {/* Copyright */}
      <footer className="mt-10 px-5 max-w-md mx-auto">
        <p className="text-center text-[11px] leading-relaxed text-gray-400">
          © 2026 CycleFlow Team. All rights reserved.
        </p>
      </footer>

      {/* Settings Modal */}
      <AnimatePresence>
        {showSettings && (
          <SettingsModal 
            onClose={() => cycleData && setShowSettings(false)} 
            onSave={saveCycleData}
            initialData={cycleData}
            supabaseUserId={supabaseUserId}
            supabaseConfigError={supabaseConfigError}
            hasCloudSyncIssue={hasCloudSyncIssue}
            cycleSyncError={cycleSyncError}
            authPhone={authPhone}
            authOtp={authOtp}
            smsCooldown={smsCooldown}
            showEmailFallback={showEmailFallback}
            authMode={authMode}
            authEmail={authEmail}
            authPassword={authPassword}
            newPassword={newPassword}
            isPasswordRecovery={isPasswordRecovery}
            authLoading={authLoading}
            authMessage={authMessage}
            bestieRelationships={bestieRelationships}
            bestieDisplayNames={bestieDisplayNames}
            bestieInviteLink={bestieInviteLink}
            acceptedBestieCount={acceptedBestieCount}
            bestieLoading={bestieLoading}
            bestieMessage={bestieMessage}
            onAuthPhoneChange={setAuthPhone}
            onAuthOtpChange={setAuthOtp}
            onShowEmailFallbackChange={setShowEmailFallback}
            onAuthModeChange={setAuthMode}
            onAuthEmailChange={setAuthEmail}
            onAuthPasswordChange={setAuthPassword}
            onNewPasswordChange={setNewPassword}
            onSendPhoneOtp={handleSendPhoneOtp}
            onVerifyPhoneOtp={handleVerifyPhoneOtp}
            onAuthSubmit={handleAuthSubmit}
            onAuthSignOut={handleAuthSignOut}
            onResendSignupMail={handleResendSignupMail}
            onSendPasswordReset={handleSendPasswordReset}
            onUpdatePassword={handleUpdatePassword}
            onRetryCloudSync={handleRetryCloudSync}
            onRefreshBesties={refreshBestieRelationships}
            onDeleteBestie={handleDeleteBestieRelationship}
            onCopyBestieInviteLink={handleCopyBestieInviteLink}
            bestieInviteInput={bestieInviteInput}
            onBestieInviteInputChange={setBestieInviteInput}
            onSubmitBestieInviteCode={handleSubmitBestieInviteCode}
          />
        )}
      </AnimatePresence>

      {/* Alert Modal */}
      <AnimatePresence>
        {activeAlert && (
          <AlertModal
            title={activeAlert.title}
            message={activeAlert.message}
            onClose={() => setActiveAlert(null)}
          />
        )}
      </AnimatePresence>

      {/* Period confirmation + alert modals */}
      <AnimatePresence>
        {showPeriodConfirmation && (
          <PeriodConfirmationModal
            onClose={() => setShowPeriodConfirmation(false)}
            onConfirm={handleRecordPeriod}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {periodAlert && (
          <PeriodAlertModal
            interval={periodAlert.interval}
            onClose={() => setPeriodAlert(null)}
          />
        )}
      </AnimatePresence>

      {/* Celebration Modal */}
      <AnimatePresence>
        {showCelebration && (
          <CelebrationModal onClose={() => setShowCelebration(false)} />
        )}
      </AnimatePresence>

      {/* Event Date Modal */}
      <AnimatePresence>
        {showEventDateModal && (
          <EventDateModal
            onClose={() => setShowEventDateModal(false)}
            onConfirm={handlePlanEvent}
          />
        )}
      </AnimatePresence>

      {/* Conflict Modal */}
      <AnimatePresence>
        {conflictData && (
          <ConflictModal
            data={conflictData}
            onClose={() => setConflictData(null)}
            onConfirm={handleConfirmIntervention}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showSOSInit && <SOSInitModal />}
        {showSOSLevel && <SOSLevelModal />}
        {sosLevel === 1 && <SOSLevel1Modal />}
        {sosLevel === 2 && <SOSLevel2Modal />}
        {sosLevel === 3 && <SOSLevel3Modal />}
      </AnimatePresence>

      <AnimatePresence>
        {showCycleSurvey && renderCycleSurveyModal()}
      </AnimatePresence>

      <AnimatePresence>
        {showBestieCare && (
          <BestieCareModal
            notifications={bestieInbox}
            loading={bestieInboxLoading}
            message={bestieInboxMessage}
            onClose={() => setShowBestieCare(false)}
            onRefresh={refreshBestieInbox}
            onSend={handleSendBestieResponse}
          />
        )}
      </AnimatePresence>

      {/* PMS Bestie Modals */}
      <AnimatePresence>
        {showPMSPrompt && (
          <PMSBestiePromptModal
            onClose={() => setShowPMSPrompt(false)}
            onConfirm={openPMSBestieEntry}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPMSSelect && (
          <PMSBestieSelectModal
            onClose={() => setShowPMSSelect(false)}
            onConfirm={(besties) => {
              setShowPMSSelect(false);
              // Privacy: PMS chat lives only in memory for the current session.
              if (isChangingBestie && pmsSession) {
                const updatedSession: PMSChatSession = {
                  ...pmsSession,
                  selectedBesties: besties,
                  messages: [],
                  isGroupMode: besties.length > 1,
                };
                setPmsSession(updatedSession);
                setIsChangingBestie(false);
              } else {
                const newSession: PMSChatSession = {
                  date: todayStr,
                  selectedBesties: besties,
                  messages: [],
                  turnCount: 0,
                  isGroupMode: besties.length > 1,
                };
                setPmsSession(newSession);
              }
              setShowPMSChat(true);
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPMSChat && pmsSession && (
          <PMSChatModal
            session={pmsSession}
            todayStr={todayStr}
            onClose={() => setShowPMSChat(false)}
            onChangeBestie={() => {
              setShowPMSChat(false);
              setIsChangingBestie(true);
              setShowPMSSelect(true);
            }}
            onSessionUpdate={(updated) => {
              // Privacy: do NOT persist chat content to localStorage or any DB.
              setPmsSession(updated);
            }}
          />
        )}
      </AnimatePresence>

      <BottomNavigation
        activeTab={activeTab}
        onChange={setActiveTab}
        pendingCareCount={bestieInbox.length}
        hasCloudSyncIssue={hasCloudSyncIssue}
      />
    </div>
  );
}

// --- Subcomponents ---

function BottomNavigation({
  activeTab,
  onChange,
  pendingCareCount,
  hasCloudSyncIssue,
}: {
  activeTab: AppTab,
  onChange: (tab: AppTab) => void,
  pendingCareCount: number,
  hasCloudSyncIssue: boolean,
}) {
  const tabs: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number | boolean }[] = [
    { id: 'today', label: '今日', icon: Calendar },
    { id: 'care', label: '陪伴', icon: Heart, badge: pendingCareCount },
    { id: 'alerts', label: '预警', icon: AlertCircle },
    { id: 'mine', label: '我的', icon: Settings, badge: hasCloudSyncIssue },
  ];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 bg-[#fcfcf9]/90 backdrop-blur-xl border-t border-black/5">
      <div className="mx-auto max-w-md rounded-2xl border border-black/5 bg-white/92 shadow-[0_16px_45px_rgba(74,91,63,0.16)] p-1.5 grid grid-cols-4 gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const showBadge = typeof tab.badge === 'number' ? tab.badge > 0 : Boolean(tab.badge);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={cn(
                'relative min-h-[58px] rounded-xl flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors',
                isActive
                  ? 'bg-[#87A878] text-white shadow-sm'
                  : 'text-gray-500 hover:bg-[#87A878]/8 hover:text-[#4a6e3d]'
              )}
            >
              <Icon className="w-5 h-5" />
              <span>{tab.label}</span>
              {showBadge && (
                <span className={cn(
                  'absolute right-3 top-2 min-w-2.5 h-2.5 rounded-full',
                  isActive ? 'bg-white' : 'bg-rose-500'
                )}>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span className="sr-only">{tab.badge} 条待处理</span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function ModuleCard({ title, subtitle, icon, children, index = 0 }: { title: string, subtitle: string, icon: React.ReactNode, children: React.ReactNode, index?: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.08, ease: [0.25, 0.46, 0.45, 0.94] }}
      className="relative"
    >
      <div className="flex items-center mb-4">
        <div className="w-9 h-9 rounded-2xl bg-[#87A878] text-white flex items-center justify-center mr-3 shadow-sm">
          {icon}
        </div>
        <div>
          <p className="text-[10px] text-[#6d8f60] uppercase tracking-[0.2em] font-semibold mb-1">{subtitle}</p>
          <h3 className="font-serif text-xl font-medium leading-none">{title}</h3>
        </div>
      </div>
      <div>
        {children}
      </div>
    </motion.section>
  );
}

function BestieCareModal({
  notifications,
  loading,
  message,
  onClose,
  onRefresh,
  onSend,
}: {
  notifications: BestieInboxNotification[],
  loading: boolean,
  message: string | null,
  onClose: () => void,
  onRefresh: () => void,
  onSend: (notification: BestieInboxNotification, payload: { cardId?: string; emoji?: string }) => void,
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-4"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-[#fcfcf9] w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#6d8f60] font-semibold">Bestie care</p>
            <h2 className="text-2xl font-serif font-medium mt-1">闺蜜关怀</h2>
            <p className="text-xs text-gray-500 leading-relaxed mt-1">
              这里只展示 PMS / 经期状态，不显示对方的年龄、体重或任何身体细节。
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="p-2 bg-gray-100 rounded-full text-gray-600 hover:bg-gray-200 disabled:opacity-50"
              aria-label="刷新闺蜜关怀"
            >
              <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
            </button>
            <button onClick={onClose} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {message && (
          <div className="mb-4 rounded-xl border border-[#87A878]/20 bg-[#87A878]/8 px-3 py-2 text-xs text-[#4a6e3d]">
            {message}
          </div>
        )}

        {notifications.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-8 text-center">
            <Heart className="w-8 h-8 text-[#87A878] mx-auto mb-3" />
            <p className="text-sm font-medium text-gray-800">{loading ? '正在同步关怀列表' : '现在没有待回应的状态'}</p>
            <p className="text-xs text-gray-500 leading-relaxed mt-1">等她分享 PMS 或经期状态时，你可以在这里送上一张卡片。</p>
          </div>
        ) : (
          <div className="space-y-4">
            {notifications.map((notification) => (
              <div key={notification.notification_id} className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
                {notification.type === 'pms' ? (
                  <>
                    <div className="mb-3">
                      <p className="text-xs uppercase tracking-[0.18em] text-[#8A75B8] font-semibold">PMS support</p>
                      <h3 className="text-lg font-serif font-medium mt-1">她可能正在经历一个低谷时刻</h3>
                      <p className="text-xs text-gray-500 leading-relaxed mt-1">选一张轻轻接住她的卡片，不讲道理，不催她变好。</p>
                    </div>
                    <div className="space-y-2">
                      {PMS_BESTIE_CARE_CARDS.map((card) => (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => onSend(notification, { cardId: card.id })}
                          disabled={loading}
                          className="w-full rounded-xl border border-[#8A75B8]/15 bg-[#8A75B8]/5 px-3 py-3 text-left hover:border-[#8A75B8]/30 hover:bg-[#8A75B8]/10 disabled:opacity-60"
                        >
                          <p className="text-sm font-medium text-gray-900">{card.title}</p>
                          <p className="text-xs text-gray-600 leading-relaxed mt-1">{card.text}</p>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mb-4">
                      <p className="text-xs uppercase tracking-[0.18em] text-[#D97790] font-semibold">Period day one</p>
                      <h3 className="text-lg font-serif font-medium mt-1">她的身体完成了一次深长呼吸</h3>
                      <div className="space-y-2 mt-2">
                        {PERIOD_BESTIE_CARDS.map((card) => (
                          <p key={card.id} className="text-sm text-gray-700 leading-relaxed">
                            {card.text}
                          </p>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {PERIOD_BESTIE_EMOJIS.map((item) => (
                        <button
                          key={item.emoji}
                          type="button"
                          onClick={() => onSend(notification, { emoji: item.emoji })}
                          disabled={loading}
                          className="rounded-xl border border-rose-100 bg-rose-50 px-2 py-3 text-center hover:bg-rose-100 disabled:opacity-60"
                        >
                          <span className="block text-2xl leading-none">{item.emoji}</span>
                          <span className="block text-xs text-rose-700 mt-1">{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

function WeightInput({ currentWeight, onSave, phase, fitnessGoal }: { currentWeight?: number, onSave: (w: number) => void, phase: PhaseKey, fitnessGoal: FitnessGoal }) {
  const [val, setVal] = useState(currentWeight ? currentWeight.toString() : '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(val);
    if (!isNaN(num) && num > 0) {
      onSave(num);
      setVal(''); // Clear after save for optional re-entry
    }
  };

  const getWeightNote = () => {
    if (!currentWeight) {
      return '体重记录是可选的，仅用于帮助你了解周期波动规律。';
    }

    if (phase === 'Luteal') {
      return '黄体期体重波动 1-2kg 是正常的，主要是水分储留，不是脂肪增加。';
    }
    if (fitnessGoal === 'lose_fat' && phase === 'Follicular') {
      return '卵泡期代谢较高，是减脂的好时机。记得训练前后补充蛋白质。';
    }
    if (fitnessGoal === 'build_muscle' && (phase === 'Follicular' || phase === 'Ovulatory')) {
      return '雌激素上升期，肌肉合成效率更高，适合力量训练。';
    }
    if (phase === 'Menstrual') {
      return '月经期身体在修复，体重可能略有下降，这是正常的。';
    }
    return null;
  };

  return (
    <div>
      <form onSubmit={handleSubmit} className="flex items-center gap-2 mb-2">
        <input
          type="number"
          step="0.1"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder={currentWeight ? currentWeight.toString() : "可选，例如 52.5"}
          className="flex-1 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
        />
        <span className="text-sm text-gray-500">kg</span>
        <button type="submit" className="bg-[#87A878] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#6d8f60] transition-colors">
          {currentWeight ? '更新' : '记录'}
        </button>
      </form>
      {currentWeight && (
        <p className="text-xs text-gray-500 mb-2">今日已记录: {currentWeight} kg</p>
      )}
      {getWeightNote() && (
        <p className="text-xs text-gray-600 italic bg-gray-50 rounded-lg px-3 py-2">{getWeightNote()}</p>
      )}
      <p className="text-xs text-gray-400 mt-2">数据仅存储在本地，不会上传或分享</p>
    </div>
  );
}

function MoodSelector({ currentMood, onSelect }: { currentMood?: string, onSelect: (m: MoodLog['mood']) => void }) {
  const [bouncingMood, setBouncingMood] = useState<string | null>(null);

  const moods: {
    value: MoodLog['mood'];
    emoji: string;
    label: string;
    tone: string;
    bg: string;
    copy: string;
  }[] = [
    { value: 'great', emoji: '✨', label: '极佳', tone: 'text-amber-700', bg: 'bg-amber-50 border-amber-100', copy: '能量很亮，可以把重要表达放到今天。' },
    { value: 'good', emoji: '😊', label: '良好', tone: 'text-[#4a6e3d]', bg: 'bg-[#87A878]/10 border-[#87A878]/20', copy: '状态稳定，适合稳稳推进一件事。' },
    { value: 'neutral', emoji: '😐', label: '平稳', tone: 'text-slate-600', bg: 'bg-slate-50 border-slate-100', copy: '平稳也是可贵的节奏，先保持基本盘。' },
    { value: 'low', emoji: '☁️', label: '低落', tone: 'text-indigo-700', bg: 'bg-indigo-50 border-indigo-100', copy: '今天可以把标准调低一点，先照顾身体。' },
    { value: 'bad', emoji: '🌧️', label: '糟糕', tone: 'text-rose-700', bg: 'bg-rose-50 border-rose-100', copy: '先不要跟自己较劲，减少消耗就是进展。' },
  ];
  const activeMood = moods.find(m => m.value === currentMood);

  const handleSelect = (value: MoodLog['mood']) => {
    setBouncingMood(value);
    onSelect(value);
    setTimeout(() => setBouncingMood(null), 300);
  };

  return (
    <div className="rounded-2xl bg-[#f7f8f3] border border-[#87A878]/15 p-2">
      <div className={cn(
        'min-h-[112px] rounded-2xl border p-4 transition-colors',
        activeMood ? activeMood.bg : 'bg-white border-black/5'
      )}>
        <div className="flex items-center gap-4">
          <motion.div
            animate={activeMood ? { rotate: [0, -4, 4, 0], scale: [1, 1.04, 1] } : { rotate: 0, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="w-16 h-16 rounded-full bg-white shadow-sm flex items-center justify-center text-3xl flex-shrink-0"
          >
            {activeMood?.emoji || '○'}
          </motion.div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.2em] text-gray-400 font-semibold">Mood check</p>
            <p className={cn('text-2xl font-serif mt-1', activeMood ? activeMood.tone : 'text-gray-800')}>
              {activeMood ? activeMood.label : '还没记录'}
            </p>
            <p className="text-xs text-gray-500 leading-relaxed mt-1">
              {activeMood ? activeMood.copy : '此刻感受还没落点，先给自己一点空间。'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1 mt-2">
        {moods.map(m => (
          <motion.button
            key={m.value}
            type="button"
            onClick={() => handleSelect(m.value)}
            animate={bouncingMood === m.value ? { y: [0, -5, 0] } : { y: 0 }}
            transition={bouncingMood === m.value ? { duration: 0.3, times: [0, 0.5, 1] } : {}}
            className={cn(
              'h-16 rounded-xl border text-center transition-all flex flex-col items-center justify-center',
              currentMood === m.value
                ? 'bg-[#5A5A40] border-[#5A5A40] text-white shadow-sm'
                : 'bg-white border-black/5 text-gray-500 hover:border-[#87A878]/30 hover:bg-[#87A878]/5'
            )}
          >
            <span className="text-xl leading-none">{m.emoji}</span>
            <span className={cn('text-[10px] mt-1', currentMood === m.value ? 'text-white/90' : 'text-gray-400')}>{m.label}</span>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

function SupplementList({ supplements, supplementLogs, todayStr, onToggle }: {
  supplements: { key: string, name: string, timing: string }[],
  supplementLogs: SupplementLog[],
  todayStr: string,
  onToggle: (supplement: string, checked: boolean) => void
}) {
  const timingOrder = ['早餐前', '早餐后', '午后', '睡前'];
  const [selectedTiming, setSelectedTiming] = useState(timingOrder[0]);
  const supplementEmoji: Record<string, string> = {
    '维生素D3': '☀️', '肌酸': '⚡', 'Omega-3': '🐟',
    '铁剂': '🩸', '镁片': '🌙', '钙': '🦴',
    '维生素B群': '🔋', '益生菌': '🦠', '维生素C': '🍊',
    '锌': '🛡️', '辅酶Q10': '💛', '叶酸': '🌿',
    '胶原蛋白': '✨', '褪黑素': '😴', '月见草油': '🌸',
  };

  const groupedByTiming = supplements.reduce((acc, sup) => {
    if (!acc[sup.timing]) acc[sup.timing] = [];
    acc[sup.timing].push(sup);
    return acc;
  }, {} as Record<string, typeof supplements>);
  const activeTimings = timingOrder.filter(timing => groupedByTiming[timing]?.length);
  const activeTiming = activeTimings.includes(selectedTiming) ? selectedTiming : activeTimings[0];
  const activeSupplements = groupedByTiming[activeTiming] || [];
  const completedCount = supplements.filter((sup) =>
    supplementLogs.find(l => l.date === todayStr && l.supplement === sup.name)?.checked
  ).length;
  const progress = supplements.length ? Math.round((completedCount / supplements.length) * 100) : 0;

  return (
    <div className="rounded-2xl bg-[#f7f8f3] border border-[#87A878]/15 p-2">
      <div className="bg-white rounded-2xl border border-black/5 shadow-sm p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#6d8f60] font-semibold">Today stack</p>
            <p className="text-2xl font-serif text-gray-900 mt-1">{completedCount}/{supplements.length}</p>
          </div>
          <div className="relative w-16 h-16 flex-shrink-0">
            <div
              className="absolute inset-0 rounded-full"
              style={{ background: `conic-gradient(#87A878 ${progress}%, #edf1e8 0)` }}
            />
            <div className="absolute inset-2 rounded-full bg-white flex items-center justify-center text-xs font-semibold text-[#4a6e3d]">
              {progress}%
            </div>
          </div>
        </div>
        <div className="mt-3 h-2 rounded-full bg-[#edf1e8] overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="h-full rounded-full bg-[#87A878]"
          />
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1 mt-2">
        {activeTimings.map(timing => (
          <button
            key={timing}
            type="button"
            onClick={() => setSelectedTiming(timing)}
            className={cn(
              'min-h-10 rounded-xl px-2 text-xs font-medium transition-all',
              activeTiming === timing
                ? 'bg-white text-[#4a6e3d] shadow-sm'
                : 'text-gray-500 hover:bg-white/60'
            )}
          >
            {timing}
          </button>
        ))}
      </div>

      <div className="mt-2 space-y-2">
        {activeSupplements.map((sup) => {
          const isChecked = supplementLogs.find(l => l.date === todayStr && l.supplement === sup.name)?.checked || false;
          const emoji = supplementEmoji[sup.name] || '💊';
          return (
            <motion.button
              key={sup.key}
              type="button"
              onClick={() => onToggle(sup.name, !isChecked)}
              whileTap={{ scale: 0.98 }}
              className={cn(
                'w-full min-h-[68px] rounded-2xl border px-3 py-3 text-left transition-all flex items-center gap-3',
                isChecked
                  ? 'bg-[#87A878]/12 border-[#87A878]/30'
                  : 'bg-white border-black/5 hover:border-[#87A878]/25'
              )}
            >
              <span className="relative w-8 h-10 flex-shrink-0">
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-7 h-8 rounded-b-lg bg-gradient-to-b from-amber-200 to-amber-400 border border-amber-500/30 flex items-center justify-center shadow-sm">
                  <span className="text-sm">{emoji}</span>
                </span>
                <motion.span
                  animate={isChecked ? { y: 0, rotate: 0 } : { y: -4, rotate: -18 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 16 }}
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-5 h-2.5 rounded-t-sm bg-gray-100 border border-gray-300"
                  style={{ originX: 0, originY: 1 }}
                />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium text-gray-800">{sup.name}</span>
                <span className="block text-xs text-gray-400 mt-0.5">{sup.timing}</span>
              </span>
              <span className={cn(
                'w-7 h-7 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors',
                isChecked ? 'bg-[#87A878] border-[#87A878] text-white' : 'bg-gray-50 border-gray-200 text-transparent'
              )}>
                <Check className="w-4 h-4" />
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

function MoodInsight({ mood, phase }: { mood: MoodLog['mood'], phase: PhaseKey }) {
  const insight = PHASES[phase].moodInsights[mood];
  const [activePanel, setActivePanel] = useState<'reason' | 'suitable' | 'avoid'>('reason');
  const panels = [
    {
      key: 'reason' as const,
      label: '原因',
      title: '为什么会这样',
      body: insight.reason,
      extra: insight.metaphor,
      className: 'bg-[#f7f8f3] border-[#87A878]/15 text-gray-700',
    },
    {
      key: 'suitable' as const,
      label: '适合',
      title: '适合做',
      body: insight.suitable,
      extra: '',
      className: 'bg-emerald-50 border-emerald-100 text-emerald-800',
    },
    {
      key: 'avoid' as const,
      label: '避开',
      title: '暂时避开',
      body: insight.avoid,
      extra: '',
      className: 'bg-rose-50 border-rose-100 text-rose-800',
    },
  ];
  const selectedPanel = panels.find(panel => panel.key === activePanel) ?? panels[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-3 rounded-2xl bg-white border border-black/5 shadow-sm p-2"
    >
      <div className="grid grid-cols-3 gap-1 mb-2">
        {panels.map(panel => (
          <button
            key={panel.key}
            type="button"
            onClick={() => setActivePanel(panel.key)}
            className={cn(
              'h-9 rounded-xl text-xs font-medium transition-all',
              activePanel === panel.key
                ? 'bg-[#5A5A40] text-white shadow-sm'
                : 'bg-[#f7f8f3] text-gray-500 hover:bg-[#87A878]/10'
            )}
          >
            {panel.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={selectedPanel.key}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
          className={cn('rounded-2xl border p-4 min-h-[132px]', selectedPanel.className)}
        >
          <p className="text-[10px] uppercase tracking-[0.18em] font-semibold opacity-70 mb-2">{selectedPanel.title}</p>
          <p className="text-sm leading-relaxed">{selectedPanel.body}</p>
          {selectedPanel.extra && (
            <p className="text-xs leading-relaxed mt-3 opacity-75 italic">{selectedPanel.extra}</p>
          )}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}

function TaskPilotDisplay({ phase }: { phase: PhaseKey }) {
  const [selectedIdx, setSelectedIdx] = useState(0);

  const taskCards: Record<PhaseKey, { name: string, emoji: string, reason: string, cadence: string }[]> = {
    Menstrual: [
      { name: '轻量复盘', emoji: '📋', cadence: '低压回顾', reason: '能量低谷期适合回顾而非创造，低压反思效率反而更高' },
      { name: '整理文件', emoji: '🗂️', cadence: '机械整理', reason: '机械性整理不需要高认知投入，月经期最友好的产出方式' },
      { name: '早点休息', emoji: '🌙', cadence: '提前收工', reason: '前列腺素让身体在修复，充足睡眠是对下个周期最好的投资' },
    ],
    Follicular: [
      { name: '开启新项目', emoji: '🚀', cadence: '启动窗口', reason: '雌激素攀升带来冒险意愿和行动力，启动成本此时最低' },
      { name: '深度学习', emoji: '📚', cadence: '吸收窗口', reason: '卵泡期认知力最强，海马体活跃度峰值，适合吸收新知识' },
      { name: '创意工作', emoji: '💡', cadence: '发散窗口', reason: '多巴胺上升激发发散思维，是头脑风暴的黄金窗口' },
    ],
    Ovulatory: [
      { name: '重要会议', emoji: '🤝', cadence: '表达窗口', reason: '雌激素峰值让语言表达和共情力达到顶峰，说服力最强' },
      { name: '高风险谈判', emoji: '⚡', cadence: '自信窗口', reason: '睾酮同步上升带来自信和竞争意识，最不容易怯场' },
      { name: '社交表现', emoji: '🌟', cadence: '连接窗口', reason: '面部对称性和声音吸引力在排卵期最高，魅力值拉满' },
    ],
    Luteal: [
      { name: '行政收尾', emoji: '✅', cadence: '收口窗口', reason: '孕激素让大脑偏好完成而非开始，收尾工作事半功倍' },
      { name: '文档整理', emoji: '📝', cadence: '细节窗口', reason: '注意力从发散转为聚焦，细节处理和纠错能力更强' },
      { name: '复盘总结', emoji: '🔍', cadence: '校准窗口', reason: '黄体期批判性思维增强，最适合客观审视已完成的工作' },
    ],
  };

  const cards = taskCards[phase];
  const selected = cards[selectedIdx] ?? cards[0];

  return (
    <div className="rounded-2xl bg-[#f7f8f3] border border-[#87A878]/15 p-2">
      <AnimatePresence mode="wait">
        <motion.div
          key={selected.name}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18 }}
          className="min-h-[154px] rounded-2xl bg-white border border-black/5 shadow-sm p-4"
        >
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#87A878]/12 flex items-center justify-center text-3xl flex-shrink-0">
              {selected.emoji}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#6d8f60] font-semibold">{selected.cadence}</p>
              <p className="text-2xl font-serif text-gray-900 mt-1">{selected.name}</p>
              <p className="text-sm text-gray-600 leading-relaxed mt-2">{selected.reason}</p>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      <div className="grid grid-cols-3 gap-1 mt-2">
        {cards.map((card, idx) => (
          <button
            key={card.name}
            type="button"
            onClick={() => setSelectedIdx(idx)}
            className={cn(
              'min-h-[70px] rounded-xl border px-2 text-center transition-all',
              selectedIdx === idx
                ? 'bg-[#5A5A40] border-[#5A5A40] text-white shadow-sm'
                : 'bg-white border-black/5 text-gray-600 hover:border-[#87A878]/30 hover:bg-[#87A878]/5'
            )}
          >
            <span className="block text-xl leading-none mb-1">{card.emoji}</span>
            <span className="block text-xs font-medium leading-tight">{card.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function WorkoutDisplay({ phase }: { phase: PhaseKey }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const workoutPlans: Record<PhaseKey, { name: string, emoji: string, duration: string, note: string }[]> = {
    Menstrual: [
      { name: '瑜伽', emoji: '🧘', duration: '20-30 分钟', note: '轻柔伸展放松腰腹' },
      { name: '散步', emoji: '🚶‍♀️', duration: '15-30 分钟', note: '低强度促进血液循环' },
      { name: '拉伸', emoji: '🤸', duration: '10-15 分钟', note: '缓解经期肌肉紧张' },
    ],
    Follicular: [
      { name: 'HIIT', emoji: '🏃', duration: '20-30 分钟', note: '这周体能状态好，练起来更带劲' },
      { name: '跑步', emoji: '🏃‍♀️', duration: '30-45 分钟', note: '卵泡期耐力往往更好，可以跑得舒服些' },
      { name: '力量训练', emoji: '🏋️', duration: '40-50 分钟', note: '状态回升期，适合加点强度' },
    ],
    Ovulatory: [
      { name: '力量训练', emoji: '🏋️', duration: '40-60 分钟', note: '能量高峰，可以挑战一下平时的重量' },
      { name: '动感单车', emoji: '🚴', duration: '30-45 分钟', note: '跟着音乐踩，出出汗很痛快' },
      { name: '团体运动', emoji: '🤾', duration: '45-60 分钟', note: '约朋友一起动，快乐加倍' },
    ],
    Luteal: [
      { name: '普拉提', emoji: '🧘‍♀️', duration: '30-40 分钟', note: '稳定核心，避免关节压力' },
      { name: '力量训练', emoji: '🏋️', duration: '30-40 分钟', note: '中低强度，韧带较松避免冲击' },
      { name: '游泳', emoji: '🏊', duration: '20-30 分钟', note: '水中运动减轻关节负担' },
    ],
  };

  const items = workoutPlans[phase];
  const selected = items[selectedIdx] ?? items[0];

  return (
    <div className="rounded-2xl bg-[#f7f8f3] border border-[#87A878]/15 p-2">
      <div className="rounded-2xl bg-white border border-black/5 shadow-sm p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#6d8f60] font-semibold">Today move</p>
            <p className="text-2xl font-serif text-gray-900 mt-1">{selected.name}</p>
            <p className="text-sm text-gray-500 mt-1">{selected.duration}</p>
          </div>
          <motion.div
            key={selected.name}
            initial={{ rotate: -6, scale: 0.94 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            className="w-20 h-20 rounded-[1.5rem] bg-[#87A878]/12 flex items-center justify-center text-4xl flex-shrink-0"
          >
            {selected.emoji}
          </motion.div>
        </div>
        <p className="text-sm leading-relaxed text-gray-700 mt-4">{selected.note}</p>
      </div>

      <div className="grid gap-2 mt-2">
        {items.map((item, idx) => (
          <button
            key={item.name + item.emoji}
            type="button"
            onClick={() => setSelectedIdx(idx)}
            className={cn(
              'w-full min-h-[62px] rounded-2xl border px-3 py-3 text-left transition-all flex items-center gap-3',
              selectedIdx === idx
                ? 'bg-[#5A5A40] border-[#5A5A40] text-white shadow-sm'
                : 'bg-white border-black/5 text-gray-700 hover:border-[#87A878]/30 hover:bg-[#87A878]/5'
            )}
          >
            <span className={cn(
              'text-2xl w-10 h-10 flex items-center justify-center rounded-xl flex-shrink-0',
              selectedIdx === idx ? 'bg-white/12' : 'bg-gray-50'
            )}>
              {item.emoji}
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-medium">{item.name}</span>
                <span className={cn(
                  'text-xs px-2 py-0.5 rounded-full',
                  selectedIdx === idx ? 'bg-white/12 text-white/80' : 'bg-[#87A878]/10 text-[#4a6e3d]'
                )}>
                  {item.duration}
                </span>
              </div>
              <p className={cn('text-xs mt-0.5', selectedIdx === idx ? 'text-white/70' : 'text-gray-500')}>{item.note}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function MealPlanDisplay({ phase }: { phase: PhaseKey }) {
  const [selectedMeal, setSelectedMeal] = useState<'breakfast' | 'lunch' | 'dinner'>('breakfast');
  const mealPlans: Record<PhaseKey, {
    breakfast: { items: string[], reason: string },
    lunch: { items: string[], reason: string },
    dinner: { items: string[], reason: string },
  }> = {
    Menstrual: {
      breakfast: { items: ['🥣 红糖姜枣粥', '🥚 水煮蛋', '🫐 蓝莓'], reason: '经期来碗热乎的最舒服；鸡蛋是优质蛋白，蓝莓富含花青素等抗氧化成分，酸甜开胃' },
      lunch: { items: ['🥩 番茄炖牛腩', '🥬 蒜蓉菠菜', '🍚 糙米饭'], reason: '铁会随经血流失，红肉和菠菜正好富含铁，番茄的维C还能促进铁吸收' },
      dinner: { items: ['🐟 清蒸鲈鱼', '🥦 西兰花', '🍠 蒸红薯'], reason: '鲈鱼好消化、优质蛋白丰富，鱼类脂肪里还有 Omega-3 优质脂肪酸；红薯甜甜的管饱' },
    },
    Follicular: {
      breakfast: { items: ['🥗 牛油果吐司', '🥚 煎蛋', '🍊 鲜橙汁'], reason: '卵泡期精力慢慢回来，早餐可以丰盛些：鸡蛋补优质蛋白，牛油果的不饱和脂肪酸和橙汁的维C都安排上' },
      lunch: { items: ['🍗 鸡胸肉沙拉', '🥒 黄瓜', '🫘 鹰嘴豆'], reason: '鸡胸肉和鹰嘴豆提供蛋白质与膳食纤维，饱腹感强，下午不容易饿' },
      dinner: { items: ['🍣 三文鱼刺身', '🥬 凉拌海带', '🍜 荞麦面'], reason: '三文鱼富含 DHA 和 Omega-3 优质脂肪酸，配荞麦面，是一顿轻盈又顶饱的晚餐' },
    },
    Ovulatory: {
      breakfast: { items: ['🫐 希腊酸奶碗', '🥜 坚果', '🍓 草莓'], reason: '希腊酸奶蛋白质含量高，坚果含不饱和脂肪酸和维生素E，草莓补维C，是开心又顶饱的一碗' },
      lunch: { items: ['🐟 香煎三文鱼', '🥑 牛油果', '🥗 混合蔬菜沙拉'], reason: '三文鱼的 Omega-3 优质脂肪酸、牛油果的好脂肪，加一大份蔬菜，蛋白质和纤维都在线' },
      dinner: { items: ['🍤 蒜蓉虾仁', '🥦 芦笋', '🌽 玉米'], reason: '虾仁是低脂的优质蛋白，还含有锌；配芦笋和玉米，这顿轻巧又齐全' },
    },
    Luteal: {
      breakfast: { items: ['🥣 燕麦粥', '🍌 香蕉', '🥜 杏仁'], reason: '燕麦是复合碳水，扛饿又让血糖更平稳；香蕉富含钾，配一把杏仁，是顺手的小快乐' },
      lunch: { items: ['🍠 烤红薯', '🥚 卤蛋', '🥬 炒时蔬'], reason: '红薯这类复合碳水饱腹感强，配上卤蛋的蛋白质和一份时蔬，黄体期不容易饿得心慌' },
      dinner: { items: ['🐔 香菇鸡汤', '🥕 胡萝卜', '🍚 小米粥'], reason: '一碗热汤晚上喝着舒服；胡萝卜富含β-胡萝卜素，整餐清淡好消化' },
    },
  };

  const plan = mealPlans[phase];
  const meals = [
    { key: 'breakfast' as const, label: '早餐', mark: '🌅', data: plan.breakfast },
    { key: 'lunch' as const, label: '午餐', mark: '☀️', data: plan.lunch },
    { key: 'dinner' as const, label: '晚餐', mark: '🌙', data: plan.dinner },
  ];
  const activeMeal = meals.find((meal) => meal.key === selectedMeal) ?? meals[0];

  return (
    <div className="rounded-2xl bg-[#f7f8f3] border border-[#87A878]/15 p-2">
      <div className="grid grid-cols-3 gap-1 mb-2">
        {meals.map(meal => {
          const active = meal.key === selectedMeal;
          return (
            <button
              key={meal.key}
              type="button"
              onClick={() => setSelectedMeal(meal.key)}
              className={cn(
                'h-10 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-1.5',
                active
                  ? 'bg-white text-[#4a6e3d] shadow-sm'
                  : 'text-gray-500 hover:bg-white/60'
              )}
            >
              <span>{meal.mark}</span>
              <span>{meal.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeMeal.key}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18 }}
          className="bg-white rounded-2xl border border-black/5 shadow-sm p-4"
        >
          <div className="flex items-center justify-between gap-3 mb-3">
            <p className="text-sm font-semibold text-gray-800">{activeMeal.mark} 今日{activeMeal.label}</p>
            <span className="text-[10px] uppercase tracking-wider text-[#6d8f60] bg-[#87A878]/10 rounded-full px-2 py-1">
              Phase fit
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {activeMeal.data.items.map(item => (
              <span key={item} className="text-sm bg-[#f3f6ef] rounded-xl px-3 py-1.5 text-gray-700">{item}</span>
            ))}
          </div>
          <p className="text-xs text-gray-500 leading-relaxed">{activeMeal.data.reason}</p>
        </motion.div>
      </AnimatePresence>

      <p className="mt-2 px-1 text-[10px] text-gray-400 leading-relaxed">
        以上是日常饮食参考，不构成医疗建议；身体不适或有特殊健康状况时，请以医生的建议为准。
      </p>
    </div>
  );
}

function BestieRelationshipSection({
  id,
  title,
  relationships,
  displayNames,
  isExpanded,
  onToggle,
  direction,
  emptyMessage,
  bestieLoading,
  onDeleteBestie,
}: {
  id: string,
  title: string,
  relationships: BestieRelationshipRow[],
  displayNames: Record<string, string>,
  isExpanded: boolean,
  onToggle: () => void,
  direction: 'i-care-for' | 'caring-for-me',
  emptyMessage: string,
  bestieLoading: boolean,
  onDeleteBestie: (relationshipId: string) => void,
}) {
  return (
    <div className="rounded-xl border border-black/5 bg-[#fcfcf9] overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        aria-controls={id}
        className="w-full px-3 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#f7f8f3] transition-colors"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-medium text-gray-900">{title}</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#87A878]/12 text-[#4a6e3d]">
            {relationships.length} 位
          </span>
        </span>
        <ChevronDown className={cn('w-4 h-4 text-gray-400 transition-transform', isExpanded && 'rotate-180')} />
      </button>

      {isExpanded && (
        <div id={id} className="border-t border-black/5 px-3 py-3 space-y-2">
          {relationships.length === 0 ? (
            <p className="rounded-lg border border-dashed border-gray-200 bg-[#f7f8f3] px-3 py-3 text-xs text-gray-500 leading-relaxed">
              {emptyMessage}
            </p>
          ) : relationships.map((relationship) => {
            const isAccepted = relationship.status === 'accepted';
            const displayUserId = direction === 'i-care-for' ? relationship.user_id : relationship.bestie_id;
            const relationshipMessage = direction === 'i-care-for'
              ? isAccepted ? '你可以看到她的 PMS / 经期状态' : '对方的邀请待接受'
              : isAccepted ? '她可以收到你的 PMS / 经期状态提醒' : '邀请待接受';

            return (
              <div key={relationship.id} className="flex items-center justify-between gap-3 rounded-xl border border-black/5 bg-white px-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">{getBestieDisplayName(displayUserId, displayNames)}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{relationshipMessage}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className={cn(
                    'text-[10px] px-2 py-1 rounded-full',
                    isAccepted ? 'bg-[#87A878]/12 text-[#4a6e3d]' : 'bg-amber-50 text-amber-700'
                  )}>
                    {isAccepted ? '已连接' : '待接受'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteBestie(relationship.id)}
                    disabled={bestieLoading}
                    className="p-1.5 rounded-full bg-gray-100 text-gray-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    aria-label={`删除 ${getBestieDisplayName(displayUserId, displayNames)} 的 Bestie 关系`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Self-contained account settings for a logged-in user: nickname + password.
//
// Deliberately owns its own state instead of threading more props through
// SettingsModal. The recovery flow already uses newPassword/authMessage at the
// App level; reusing those here would make the two flows overwrite each other's
// input and error text.
function AccountProfileSection({ userId, onDone }: { userId: string, onDone: () => void }) {
  const [nickname, setNickname] = useState('');
  const [savedNickname, setSavedNickname] = useState<string | null>(null);
  const [nicknameLoading, setNicknameLoading] = useState(true);
  const [nicknameSaving, setNicknameSaving] = useState(false);
  const [nicknameMessage, setNicknameMessage] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const current = await fetchMyDisplayName(userId);
        if (cancelled) return;
        setSavedNickname(current);
        setNickname(current || '');
      } catch (error) {
        if (!cancelled) setNicknameMessage(`昵称读取失败：${getAuthErrorMessage(error)}`);
      } finally {
        if (!cancelled) setNicknameLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);

  const handleSaveNickname = async () => {
    const trimmed = nickname.trim();
    if (!trimmed) {
      setNicknameMessage('请输入昵称');
      return;
    }
    if (trimmed.length > DISPLAY_NAME_MAX_LENGTH) {
      setNicknameMessage(`昵称最多 ${DISPLAY_NAME_MAX_LENGTH} 个字`);
      return;
    }

    setNicknameSaving(true);
    setNicknameMessage(null);
    try {
      const stored = await upsertMyDisplayName(userId, trimmed);
      setSavedNickname(stored);
      setNickname(stored);
      setNicknameMessage('昵称已保存，Bestie 那边会显示这个名字');
    } catch (error) {
      setNicknameMessage(`保存失败：${getAuthErrorMessage(error)}`);
    } finally {
      setNicknameSaving(false);
    }
  };

  const handleSavePassword = async () => {
    if (password.length < 6) {
      setPasswordMessage('密码至少 6 位');
      return;
    }
    if (password !== passwordConfirm) {
      setPasswordMessage('两次输入的密码不一致');
      return;
    }

    setPasswordSaving(true);
    setPasswordMessage(null);
    try {
      await updateCurrentUserPassword(password);
      setPassword('');
      setPasswordConfirm('');
      setShowPassword(false);
      setPasswordSaved(true);
      setPasswordMessage(null);
    } catch (error) {
      setPasswordMessage(`设置失败：${getAuthErrorMessage(error)}`);
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <>
      <div className="rounded-xl border border-[#87A878]/15 bg-[#f7f9f4] px-3 py-3 space-y-3">
        <div>
          <p className="text-sm font-medium text-gray-900">
            昵称{savedNickname ? '' : '（还没设置）'}
          </p>
          <p className="mt-1 text-[11px] text-gray-500 leading-relaxed">
            这个昵称只有你的 Bestie 看得到，用来代替那串字母数字。建议用平时朋友怎么叫你，不用填真实全名。
          </p>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input
            type="text"
            value={nickname}
            onChange={(e) => setNickname(e.target.value.slice(0, DISPLAY_NAME_MAX_LENGTH))}
            placeholder={nicknameLoading ? '读取中…' : `最多 ${DISPLAY_NAME_MAX_LENGTH} 个字`}
            disabled={nicknameLoading}
            className="w-full min-w-0 bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#87A878]/20 disabled:opacity-60"
          />
          <button
            type="button"
            onClick={handleSaveNickname}
            disabled={nicknameLoading || nicknameSaving || nickname.trim() === (savedNickname || '')}
            className="text-xs px-3 py-2 rounded-lg bg-[#87A878] text-white hover:bg-[#6d8f60] disabled:opacity-60 whitespace-nowrap"
          >
            {savedNickname ? '更新' : '保存'}
          </button>
        </div>
        {nicknameMessage && (
          <p className="text-[11px] text-gray-600 leading-relaxed">{nicknameMessage}</p>
        )}
      </div>

      <div className="rounded-xl border border-[#87A878]/15 bg-[#f7f9f4] px-3 py-3 space-y-3">
        {passwordSaved ? (
          <>
            <div className="flex items-start gap-2">
              <div className="w-5 h-5 rounded-full bg-[#87A878] text-white flex items-center justify-center flex-shrink-0 mt-0.5">
                <Check className="w-3 h-3" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-900">密码已保存</p>
                <p className="mt-1 text-[11px] text-gray-500 leading-relaxed">
                  下次登录可以直接用手机号 + 这个密码，不用等短信了。
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPasswordSaved(false);
                  setPasswordMessage(null);
                }}
                className="text-xs px-3 py-2 rounded-lg bg-white border border-[#87A878]/30 text-[#6d8f60] hover:bg-[#eef4ea] whitespace-nowrap"
              >
                重新设置
              </button>
              <button
                type="button"
                onClick={onDone}
                className="text-xs px-3 py-2 rounded-lg bg-[#87A878] text-white hover:bg-[#6d8f60] whitespace-nowrap"
              >
                完成，返回首页
              </button>
            </div>
          </>
        ) : (
          <>
            <div>
              <p className="text-sm font-medium text-gray-900">设置登录密码</p>
              <p className="mt-1 text-[11px] text-gray-500 leading-relaxed">
                设置后可以用手机号 + 密码登录，不用每次等短信。密码加密存储，任何人都读不到明文；忘记了就用短信验证码登录，回到这里重设即可。
              </p>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="新密码（至少 6 位）"
                className="w-full bg-white border border-gray-200 rounded-lg pl-3 pr-9 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                placeholder="再输入一次"
                className="w-full min-w-0 bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
              />
              <button
                type="button"
                onClick={handleSavePassword}
                disabled={passwordSaving || !password || !passwordConfirm}
                className="text-xs px-3 py-2 rounded-lg bg-[#87A878] text-white hover:bg-[#6d8f60] disabled:opacity-60 whitespace-nowrap"
              >
                保存密码
              </button>
            </div>
            {passwordMessage && (
              <p className="text-[11px] text-gray-600 leading-relaxed">{passwordMessage}</p>
            )}
          </>
        )}
      </div>
    </>
  );
}

function SettingsModal({
  onClose,
  onSave,
  initialData,
  supabaseUserId,
  supabaseConfigError,
  hasCloudSyncIssue,
  cycleSyncError,
  authPhone,
  authOtp,
  smsCooldown,
  showEmailFallback,
  authMode,
  authEmail,
  authPassword,
  newPassword,
  isPasswordRecovery,
  authLoading,
  authMessage,
  bestieRelationships,
  bestieDisplayNames,
  bestieInviteLink,
  acceptedBestieCount,
  bestieLoading,
  bestieMessage,
  onAuthPhoneChange,
  onAuthOtpChange,
  onShowEmailFallbackChange,
  onAuthModeChange,
  onAuthEmailChange,
  onAuthPasswordChange,
  onNewPasswordChange,
  onSendPhoneOtp,
  onVerifyPhoneOtp,
  onAuthSubmit,
  onAuthSignOut,
  onResendSignupMail,
  onSendPasswordReset,
  onUpdatePassword,
  onRetryCloudSync,
  onRefreshBesties,
  onDeleteBestie,
  onCopyBestieInviteLink,
  bestieInviteInput,
  onBestieInviteInputChange,
  onSubmitBestieInviteCode,
}: {
  onClose: () => void,
  onSave: (d: CycleData) => void | Promise<void>,
  initialData: CycleData | null,
  supabaseUserId: string | null,
  supabaseConfigError: string | null,
  hasCloudSyncIssue: boolean,
  cycleSyncError: string | null,
  authPhone: string,
  authOtp: string,
  smsCooldown: number,
  showEmailFallback: boolean,
  authMode: 'login' | 'signup',
  authEmail: string,
  authPassword: string,
  newPassword: string,
  isPasswordRecovery: boolean,
  authLoading: boolean,
  authMessage: string | null,
  bestieRelationships: BestieRelationshipRow[],
  bestieDisplayNames: Record<string, string>,
  bestieInviteLink: string,
  acceptedBestieCount: number,
  bestieLoading: boolean,
  bestieMessage: string | null,
  onAuthPhoneChange: (value: string) => void,
  onAuthOtpChange: (value: string) => void,
  onShowEmailFallbackChange: (value: boolean) => void,
  onAuthModeChange: (mode: 'login' | 'signup') => void,
  onAuthEmailChange: (value: string) => void,
  onAuthPasswordChange: (value: string) => void,
  onNewPasswordChange: (value: string) => void,
  onSendPhoneOtp: () => void,
  onVerifyPhoneOtp: () => void,
  onAuthSubmit: () => void,
  onAuthSignOut: () => void,
  onResendSignupMail: () => void,
  onSendPasswordReset: () => void,
  onUpdatePassword: () => void,
  onRetryCloudSync: () => void,
  onRefreshBesties: () => void,
  onDeleteBestie: (relationshipId: string) => void,
  onCopyBestieInviteLink: () => void,
  bestieInviteInput: string,
  onBestieInviteInputChange: (value: string) => void,
  onSubmitBestieInviteCode: () => void,
}) {
  const [lastPeriodStartDate, setLastPeriodStartDate] = useState(
    initialData?.lastPeriodStartDate || initialData?.startDate || formatDate(new Date())
  );
  const [currentPeriodStartDate, setCurrentPeriodStartDate] = useState(
    initialData?.currentPeriodStartDate || initialData?.startDate || formatDate(new Date())
  );
  const [cycleLength, setCycleLength] = useState(initialData?.cycleLength?.toString() || '28');
  const [cycleLengthTouched, setCycleLengthTouched] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [age, setAge] = useState(initialData?.profile?.age || 28);
  const [ageInputMode, setAgeInputMode] = useState<'slider' | 'birthdate'>('slider');
  const [birthdate, setBirthdate] = useState('');
  const [specialCondition, setSpecialCondition] = useState<SpecialCondition>(initialData?.profile?.specialCondition || 'none');
  const [fitnessGoal, setFitnessGoal] = useState<FitnessGoal>(initialData?.profile?.fitnessGoal || 'maintain');
  const [mySupplements, setMySupplements] = useState<string[]>(initialData?.profile?.mySupplements || []);
  const [improvementGoals, setImprovementGoals] = useState<string[]>(initialData?.profile?.improvementGoals || []);
  const [pmsEnabled, setPmsEnabled] = useState<boolean>(initialData?.profile?.pmsEnabled ?? false);
  const [step, setStep] = useState<1 | 2>(1);

  // Phone sign-in mode. Kept local so it can never overwrite the password-recovery
  // flow's shared newPassword / authMessage state. OTP stays the default because
  // it is the only path that works for a brand-new account.
  const [phoneAuthMode, setPhoneAuthMode] = useState<'otp' | 'password'>('otp');
  const [phoneLoginPassword, setPhoneLoginPassword] = useState('');
  const [showPhoneLoginPassword, setShowPhoneLoginPassword] = useState(false);
  const [phoneLoginLoading, setPhoneLoginLoading] = useState(false);
  const [phoneLoginMessage, setPhoneLoginMessage] = useState<string | null>(null);

  const handlePhonePasswordLogin = async () => {
    const phone = normalizeMainlandPhone(authPhone);
    if (!phone || !/^\+\d{8,15}$/.test(phone)) {
      setPhoneLoginMessage('请输入正确手机号，例如 13800138000');
      return;
    }
    if (!phoneLoginPassword) {
      setPhoneLoginMessage('请输入密码');
      return;
    }

    setPhoneLoginLoading(true);
    setPhoneLoginMessage(null);
    try {
      await signInWithPhonePassword(phone, phoneLoginPassword);
      setPhoneLoginPassword('');
      setPhoneLoginMessage('登录成功');
    } catch (error) {
      setPhoneLoginMessage(getAuthErrorMessage(error));
    } finally {
      setPhoneLoginLoading(false);
    }
  };
  const [isCaringForExpanded, setIsCaringForExpanded] = useState(true);
  const [isCaringForMeExpanded, setIsCaringForMeExpanded] = useState(true);

  const calculateAgeFromBirthdate = (bd: string) => {
    if (!bd) return 28;
    const birth = new Date(bd);
    const today = new Date();
    let calculatedAge = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      calculatedAge--;
    }
    return calculatedAge;
  };

  const handleBirthdateChange = (bd: string) => {
    setBirthdate(bd);
    const calculatedAge = calculateAgeFromBirthdate(bd);
    setAge(calculatedAge);
  };

  const autoCycleLength = (() => {
    if (!lastPeriodStartDate || !currentPeriodStartDate) return null;
    const diff = Math.round(
      (new Date(currentPeriodStartDate).getTime() - new Date(lastPeriodStartDate).getTime()) / (1000 * 60 * 60 * 24)
    );
    return Number.isFinite(diff) && diff > 0 ? diff : null;
  })();

  useEffect(() => {
    if (cycleLengthTouched || !autoCycleLength) return;
    setCycleLength(String(autoCycleLength));
  }, [autoCycleLength, cycleLengthTouched]);

  const completionItems = [
    { done: !!lastPeriodStartDate && !!currentPeriodStartDate },
    { done: !!cycleLength && parseInt(cycleLength) > 0 && parseInt(cycleLength) <= 120 },
    { done: !!age },
    { done: mySupplements.length > 0 },
    { done: improvementGoals.length > 0 },
  ];
  const completedCount = completionItems.filter(i => i.done).length;
  const totalCount = completionItems.length;

  const completionText = (() => {
    if (completedCount === totalCount) return '资料已填写完整，建议定期更新 ✓';
    if (step === 1) {
      const page1Done = completionItems.slice(0, 3).filter(i => i.done).length;
      if (page1Done < 2) return `基础信息填写中（${page1Done}/3）`;
      return '基础信息已完成，继续完善个性化设置';
    }
    return `已完成 ${completedCount}/${totalCount} 项，设置越完整，建议越精准`;
  })();
  const canInviteBestie = Boolean(supabaseUserId && acceptedBestieCount < 3);
  const relationshipsICareFor = bestieRelationships.filter((relationship) => relationship.bestie_id === supabaseUserId);
  const relationshipsCaringForMe = bestieRelationships.filter((relationship) => relationship.user_id === supabaseUserId);
  const bestieInviteQrUrl = bestieInviteLink
    ? `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=8&data=${encodeURIComponent(bestieInviteLink)}`
    : '';

  const validate = (): string | null => {
    if (!lastPeriodStartDate) return '请填写再上一次经期开始日期';
    if (!currentPeriodStartDate) return '请填写最近一次已经开始的经期日期';
    if (new Date(currentPeriodStartDate) < new Date(lastPeriodStartDate)) {
      return '最近一次经期不能早于再上一次经期';
    }
    // 日历上的 max 只是第一道防线，键盘输入能绕过去。这里兜底，
    // 因为填进未来日期会让周期天数算成负数，后面的预测全错。
    const today = formatDate(new Date());
    if (currentPeriodStartDate > today || lastPeriodStartDate > today) {
      return '经期日期不能填未来，请填已经发生过的那次';
    }
    const cl = parseInt(cycleLength);
    if (!Number.isFinite(cl) || cl <= 0) return '周期长度必须大于 0';
    if (cl > 120) return '周期长度看起来不太合理（>120 天），请检查';
    return null;
  };

  const handleNextFromPage1 = () => {
    const err = validate();
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);
    setStep(2);
  };

  const handleSave = async () => {
    const err = validate();
    if (err) {
      setValidationError(err);
      setStep(1);
      return;
    }
    setValidationError(null);
    await onSave({
      startDate: currentPeriodStartDate,
      cycleLength: parseInt(cycleLength) || 28,
      lastPeriodStartDate,
      currentPeriodStartDate,
      profile: {
        age,
        specialCondition,
        fitnessGoal,
        mySupplements,
        improvementGoals,
        pmsEnabled,
      },
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-4"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-[#fcfcf9] w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-2xl font-serif font-medium">设置</h2>
          {initialData && (
            <button onClick={onClose} className="p-2 bg-gray-100 rounded-full">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 完整度提示 */}
        <div className="mb-5 px-4 py-3 bg-[#87A878]/5 rounded-xl flex items-center justify-between">
          <p className="text-xs text-[#87A878] leading-relaxed">{completionText}</p>
          <div className="flex gap-1 ml-3 flex-shrink-0">
            {[1, 2].map(s => (
              <div
                key={s}
                className={cn(
                  "h-1.5 w-8 rounded-full transition-colors",
                  step >= s ? "bg-[#5A5A40]" : "bg-gray-200"
                )}
              />
            ))}
          </div>
        </div>

        <div className="mb-5 rounded-2xl border border-black/5 bg-white/90 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-black/5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className={cn(
                'w-9 h-9 rounded-2xl flex items-center justify-center flex-shrink-0',
                hasCloudSyncIssue
                  ? 'bg-amber-50 text-amber-600'
                  : supabaseUserId
                    ? 'bg-[#87A878]/12 text-[#6d8f60]'
                    : 'bg-gray-100 text-gray-500'
              )}>
                <Cloud className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900">账号与同步</p>
                <p className="text-xs text-gray-500 leading-relaxed mt-1">
                  {supabaseUserId
                    ? '已连接云端，设置和问卷会随账号一起保存。'
                    : supabaseConfigError
                      ? '当前以本地模式运行，未启用云端账号。'
                      : '登录后可以同步设置和问卷，不影响现在继续使用。'}
                </p>
              </div>
            </div>
            {supabaseUserId && (
              <button
                onClick={onAuthSignOut}
                disabled={authLoading}
                className="text-xs px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-60 whitespace-nowrap"
              >
                退出
              </button>
            )}
          </div>

          <div className="px-4 py-4 space-y-3">
            {hasCloudSyncIssue && cycleSyncError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-800">
                <p>{cycleSyncError}</p>
                <button
                  onClick={onRetryCloudSync}
                  className="mt-2 underline text-amber-800 hover:text-amber-900"
                >
                  稍后重试云端同步
                </button>
              </div>
            )}

            {isPasswordRecovery && !supabaseConfigError && (
              <div className="rounded-xl border border-[#87A878]/15 bg-[#f7f9f4] px-3 py-3 space-y-3">
                <div>
                  <p className="text-sm font-medium text-gray-900">设置新密码</p>
                  <p className="mt-1 text-[11px] text-gray-500 leading-relaxed">
                    请输入一个新密码，保存后就可以继续登录和同步数据。
                  </p>
                </div>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => onNewPasswordChange(e.target.value)}
                  placeholder="新密码（至少 6 位）"
                  className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
                />
                <button
                  type="button"
                  onClick={onUpdatePassword}
                  disabled={authLoading}
                  className="text-xs px-3 py-2 rounded-lg bg-[#87A878] text-white hover:bg-[#6d8f60] disabled:opacity-60 whitespace-nowrap"
                >
                  保存新密码
                </button>
              </div>
            )}

            {supabaseUserId && !isPasswordRecovery && !supabaseConfigError && (
              <AccountProfileSection userId={supabaseUserId} onDone={onClose} />
            )}

            {!supabaseUserId && !isPasswordRecovery && !supabaseConfigError && (
              <>
                <div className="rounded-xl border border-[#87A878]/15 bg-[#f7f9f4] px-3 py-3 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-gray-900">手机号登录</p>
                      <p className="mt-1 text-[11px] text-gray-500 leading-relaxed">
                        {phoneAuthMode === 'otp'
                          ? '内测短信额度有限，请确认号码后再获取验证码。第一次使用请走验证码。'
                          : '用你在设置里设过的密码登录。没设过就切回验证码。'}
                      </p>
                    </div>
                    <span className="rounded-full bg-white px-2 py-1 text-[10px] text-[#6d8f60] border border-[#87A878]/20 whitespace-nowrap">
                      推荐
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/70 p-1 border border-[#87A878]/15">
                    {(['otp', 'password'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setPhoneAuthMode(mode);
                          setPhoneLoginMessage(null);
                        }}
                        className={cn(
                          'text-[11px] py-1.5 rounded-md transition-colors',
                          phoneAuthMode === mode
                            ? 'bg-[#87A878] text-white'
                            : 'text-gray-600 hover:bg-[#eef4ea]'
                        )}
                      >
                        {mode === 'otp' ? '短信验证码' : '密码'}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-[1fr_auto] gap-2">
                    <input
                      type="tel"
                      inputMode="tel"
                      value={authPhone}
                      onChange={(e) => onAuthPhoneChange(e.target.value)}
                      placeholder="手机号，例如 13800138000"
                      className="w-full min-w-0 bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
                    />
                    {phoneAuthMode === 'otp' && (
                      <button
                        type="button"
                        onClick={onSendPhoneOtp}
                        disabled={authLoading || smsCooldown > 0}
                        className="text-xs px-3 py-2 rounded-lg bg-white border border-[#87A878]/30 text-[#6d8f60] hover:bg-[#eef4ea] disabled:opacity-60 whitespace-nowrap"
                      >
                        {smsCooldown > 0 ? `${smsCooldown}s` : '获取验证码'}
                      </button>
                    )}
                  </div>

                  {phoneAuthMode === 'otp' ? (
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={authOtp}
                        onChange={(e) => onAuthOtpChange(e.target.value.replace(/\D/g, '').slice(0, 8))}
                        placeholder="输入短信验证码"
                        className="w-full min-w-0 bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
                      />
                      <button
                        type="button"
                        onClick={onVerifyPhoneOtp}
                        disabled={authLoading}
                        className="text-xs px-3 py-2 rounded-lg bg-[#87A878] text-white hover:bg-[#6d8f60] disabled:opacity-60 whitespace-nowrap"
                      >
                        登录 / 注册
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-[1fr_auto] gap-2">
                        <div className="relative min-w-0">
                          <input
                            type={showPhoneLoginPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={phoneLoginPassword}
                            onChange={(e) => setPhoneLoginPassword(e.target.value)}
                            placeholder="输入密码"
                            className="w-full min-w-0 bg-white border border-gray-200 rounded-lg pl-3 pr-9 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPhoneLoginPassword((visible) => !visible)}
                            aria-label={showPhoneLoginPassword ? '隐藏密码' : '显示密码'}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                          >
                            {showPhoneLoginPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={handlePhonePasswordLogin}
                          disabled={phoneLoginLoading}
                          className="text-xs px-3 py-2 rounded-lg bg-[#87A878] text-white hover:bg-[#6d8f60] disabled:opacity-60 whitespace-nowrap"
                        >
                          登录
                        </button>
                      </div>
                      <p className="text-[11px] text-gray-500 leading-relaxed">
                        忘记密码？切到「短信验证码」登录，进去后在这里重新设置即可。
                      </p>
                    </>
                  )}

                  {phoneLoginMessage && (
                    <p className="text-[11px] text-gray-600 leading-relaxed">{phoneLoginMessage}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onShowEmailFallbackChange(!showEmailFallback)}
                  className="text-xs text-gray-500 underline underline-offset-2"
                >
                  {showEmailFallback ? '收起邮箱密码兜底' : '收不到短信？使用邮箱密码兜底'}
                </button>

                {showEmailFallback && (
                  <div className="rounded-xl border border-gray-100 bg-gray-50 px-3 py-3 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-gray-900">邮箱密码登录</p>
                        <p className="mt-1 text-[11px] text-gray-500 leading-relaxed">
                          注册后需要点击确认邮件，确认成功会自动回到 CycleFlow。
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onAuthModeChange('login')}
                        className={cn('text-xs px-2.5 py-1 rounded-full', authMode === 'login' ? 'bg-[#87A878] text-white' : 'bg-white text-gray-600')}
                      >
                        登录
                      </button>
                      <button
                        type="button"
                        onClick={() => onAuthModeChange('signup')}
                        className={cn('text-xs px-2.5 py-1 rounded-full', authMode === 'signup' ? 'bg-[#87A878] text-white' : 'bg-white text-gray-600')}
                      >
                        注册
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="email"
                        value={authEmail}
                        onChange={(e) => onAuthEmailChange(e.target.value)}
                        placeholder="邮箱"
                        className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
                      />
                      <input
                        type="password"
                        value={authPassword}
                        onChange={(e) => onAuthPasswordChange(e.target.value)}
                        placeholder="密码（至少 6 位）"
                        className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={onAuthSubmit}
                        disabled={authLoading}
                        className="text-xs px-3 py-2 rounded-lg bg-[#87A878] text-white hover:bg-[#6d8f60] disabled:opacity-60 whitespace-nowrap"
                      >
                        {authMode === 'signup' ? '注册' : '登录'}
                      </button>
                      <button
                        type="button"
                        onClick={onResendSignupMail}
                        className="text-xs px-3 py-2 rounded-lg bg-white text-gray-700 hover:bg-gray-100"
                      >
                        重发确认邮件
                      </button>
                      {authMode === 'login' && (
                        <button
                          type="button"
                          onClick={onSendPasswordReset}
                          disabled={authLoading}
                          className="text-xs px-3 py-2 rounded-lg bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-60"
                        >
                          忘记密码
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {!supabaseUserId && supabaseConfigError && (
              <div className="rounded-xl border border-dashed border-gray-200 bg-[#f7f8f3] px-3 py-3 text-xs text-gray-500 leading-relaxed">
                当前没有配置 Supabase，所以登录入口不会显示。这个 demo 仍然可以本地使用，周期设置会继续保存在本机。
              </div>
            )}

            {authMessage && (
              <p className="text-xs text-gray-600">{authMessage}</p>
            )}
          </div>
        </div>

        <div className="mb-5 rounded-2xl border border-[#87A878]/20 bg-white/90 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-black/5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-[#87A878]/12 text-[#6d8f60] flex items-center justify-center flex-shrink-0">
                <Heart className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900">我的 Bestie</p>
                <p className="text-xs text-gray-500 leading-relaxed mt-1">
                  已连接 {acceptedBestieCount}/3 位。她们只会看到 PMS / 经期状态，不会看到年龄、体重或症状细节。
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRefreshBesties}
              disabled={bestieLoading || !supabaseUserId}
              className="p-2 rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-50"
              aria-label="刷新 Bestie 列表"
            >
              <RefreshCw className={cn('w-4 h-4', bestieLoading && 'animate-spin')} />
            </button>
          </div>

          <div className="px-4 py-4 space-y-4">
            {!supabaseUserId ? (
              <div className="rounded-xl border border-dashed border-gray-200 bg-[#f7f8f3] px-3 py-3 text-xs text-gray-500 leading-relaxed">
                登录后可以邀请 Bestie，并在 PMS 或经期第一天自动发送状态提醒。
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <BestieRelationshipSection
                    id="besties-i-care-for"
                    title="我在关心她"
                    relationships={relationshipsICareFor}
                    displayNames={bestieDisplayNames}
                    isExpanded={isCaringForExpanded}
                    onToggle={() => setIsCaringForExpanded((expanded) => !expanded)}
                    direction="i-care-for"
                    emptyMessage="还没有需要你关心的 Bestie。收到邀请并绑定后，她会出现在这里。"
                    bestieLoading={bestieLoading}
                    onDeleteBestie={onDeleteBestie}
                  />
                  <BestieRelationshipSection
                    id="besties-caring-for-me"
                    title="她在关心我"
                    relationships={relationshipsCaringForMe}
                    displayNames={bestieDisplayNames}
                    isExpanded={isCaringForMeExpanded}
                    onToggle={() => setIsCaringForMeExpanded((expanded) => !expanded)}
                    direction="caring-for-me"
                    emptyMessage="还没有正在关心你的 Bestie。你可以通过下方链接或二维码邀请她。"
                    bestieLoading={bestieLoading}
                    onDeleteBestie={onDeleteBestie}
                  />
                </div>

                <div className={cn('rounded-xl border px-3 py-3', canInviteBestie ? 'border-[#87A878]/20 bg-[#f3f6ef]' : 'border-gray-200 bg-gray-50')}>
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-20 rounded-xl bg-white border border-black/5 flex items-center justify-center overflow-hidden flex-shrink-0">
                      {bestieInviteQrUrl && canInviteBestie ? (
                        <img src={bestieInviteQrUrl} alt="Bestie 邀请二维码" className="w-full h-full object-cover" />
                      ) : (
                        <QrCode className="w-8 h-8 text-gray-300" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-[#4a6e3d]">
                        <Link2 className="w-3.5 h-3.5 flex-shrink-0" />
                        <p className="text-xs font-medium">邀请链接 / 二维码</p>
                      </div>
                      <p className="text-xs text-gray-500 leading-relaxed mt-1">
                        {acceptedBestieCount >= 3
                          ? '已达到 3 位 Bestie 上限，删除一个关系后可以继续邀请。'
                          : '发给对方后，她需要用同一个 app 接受邀请。'}
                      </p>
                      {bestieInviteLink && (
                        <p className="mt-2 text-[10px] text-gray-400 break-all line-clamp-2">{bestieInviteLink}</p>
                      )}
                      <button
                        type="button"
                        onClick={onCopyBestieInviteLink}
                        disabled={!canInviteBestie}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#87A878] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#6d8f60] disabled:bg-gray-200 disabled:text-gray-400"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        复制邀请链接
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-black/5 bg-[#fcfcf9] px-3 py-3">
                  <div className="flex items-center gap-1.5 text-[#4a6e3d]">
                    <Link2 className="w-3.5 h-3.5 flex-shrink-0" />
                    <p className="text-xs font-medium">输入邀请码 / 粘贴邀请链接</p>
                  </div>
                  <p className="text-xs text-gray-500 leading-relaxed mt-1">
                    收到 Bestie 的邀请链接或邀请码，粘贴到这里就能连接。
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="text"
                      value={bestieInviteInput}
                      onChange={(e) => onBestieInviteInputChange(e.target.value)}
                      placeholder="粘贴邀请链接或邀请码"
                      disabled={bestieLoading}
                      className="flex-1 min-w-0 rounded-lg border border-black/10 bg-white px-3 py-1.5 text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#87A878] disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={onSubmitBestieInviteCode}
                      disabled={bestieLoading || !bestieInviteInput.trim()}
                      className="flex-shrink-0 rounded-lg bg-[#87A878] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#6d8f60] disabled:bg-gray-200 disabled:text-gray-400"
                    >
                      连接
                    </button>
                  </div>
                </div>
              </>
            )}

            {bestieMessage && (
              <p className="text-xs text-gray-600">{bestieMessage}</p>
            )}
          </div>
        </div>

        {/* Page 1: 基础信息 */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#87A878]/15 bg-[#f7f9f4] px-3 py-3 text-xs text-gray-600 leading-relaxed">
              如果这个月月经还没来，最近一次请填上个月那次；再上一次请填更早那次。这里不要填写预测日期。
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">再上一次经期开始日期</label>
              <input
                type="date"
                value={lastPeriodStartDate}
                // 只挡未来日期，不用另一个字段当 max。
                // 曾经写的是 max={currentPeriodStartDate}，结果两个字段互相锁死：
                // 存量数据停在 4 月时，用户从上往下改，这个框里 5 月之后全是灰的，
                // 看不出原因也没有报错，只能干瞪眼。两者的先后关系由 validate()
                // 检查并给出中文提示，比在日历上静默禁用要好得多。
                max={formatDate(new Date())}
                onChange={(e) => { setLastPeriodStartDate(e.target.value); setValidationError(null); }}
                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
              />
              <p className="text-xs text-gray-400 mt-1">用于和最近一次经期一起估算你的平均周期。</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">最近一次已经开始的经期日期</label>
              <input
                type="date"
                value={currentPeriodStartDate}
                // 同上：不拿 lastPeriodStartDate 当 min，只挡未来日期。
                max={formatDate(new Date())}
                onChange={(e) => { setCurrentPeriodStartDate(e.target.value); setValidationError(null); }}
                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
              />
              <p className="text-xs text-gray-400 mt-1">用于计算当前周期天数与预测下次经期。</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">平均周期长度 (天)</label>
              <input
                type="number"
                min={1}
                max={120}
                value={cycleLength}
                onChange={(e) => { setCycleLengthTouched(true); setCycleLength(e.target.value); setValidationError(null); }}
                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <p className="text-xs text-gray-400">
                  {autoCycleLength ? `按上面两次日期自动计算：${autoCycleLength} 天` : '也可以直接手动填写你常见的周期长度。'}
                </p>
                {autoCycleLength && cycleLengthTouched && (
                  <button
                    type="button"
                    onClick={() => {
                      setCycleLength(String(autoCycleLength));
                      setCycleLengthTouched(false);
                      setValidationError(null);
                    }}
                    className="text-xs text-[#6d8f60] underline underline-offset-2 whitespace-nowrap"
                  >
                    使用自动值
                  </button>
                )}
              </div>
            </div>

            {validationError && (
              <div className="px-4 py-2 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600">
                {validationError}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">年龄 (可选)</label>
              <div className="flex gap-2 mb-3">
                <button
                  type="button"
                  onClick={() => setAgeInputMode('slider')}
                  className={cn(
                    'flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                    ageInputMode === 'slider' ? 'bg-[#87A878] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  )}
                >
                  滑动选择
                </button>
                <button
                  type="button"
                  onClick={() => setAgeInputMode('birthdate')}
                  className={cn(
                    'flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                    ageInputMode === 'birthdate' ? 'bg-[#87A878] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  )}
                >
                  出生日期
                </button>
              </div>
              {ageInputMode === 'slider' ? (
                <>
                  <input
                    type="range"
                    min="15"
                    max="55"
                    value={age}
                    onChange={(e) => setAge(parseInt(e.target.value))}
                    className="w-full"
                  />
                  <div className="text-center text-2xl font-serif text-gray-700 mt-2">{age} 岁</div>
                </>
              ) : (
                <>
                  <input
                    type="date"
                    value={birthdate}
                    onChange={(e) => handleBirthdateChange(e.target.value)}
                    max={formatDate(new Date())}
                    className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
                  />
                  {birthdate && (
                    <div className="text-center text-2xl font-serif text-gray-700 mt-2">{age} 岁</div>
                  )}
                </>
              )}
            </div>

            <button
              onClick={handleNextFromPage1}
              className="w-full bg-[#87A878] text-white rounded-xl py-4 font-medium mt-4 hover:bg-[#6d8f60] transition-colors"
            >
              下一步：个性化设置 →
            </button>
          </div>
        )}

        {/* Page 2: 个性化设置 */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">我的补剂库</label>
              <div className="flex flex-wrap gap-2 mb-3">
                {mySupplements.map((sup, idx) => (
                  <span key={idx} className="bg-[#87A878]/10 text-[#87A878] px-3 py-1 rounded-full text-sm flex items-center gap-1">
                    {SUPPLEMENT_DATABASE[sup]?.name || sup}
                    <button onClick={() => setMySupplements(mySupplements.filter((_, i) => i !== idx))} className="hover:text-red-600">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(SUPPLEMENT_DATABASE).map(([key, sup]) => (
                  <button
                    key={key}
                    onClick={() => { if (!mySupplements.includes(key)) setMySupplements([...mySupplements, key]); }}
                    disabled={mySupplements.includes(key)}
                    className={cn(
                      "text-xs p-2 rounded-lg border transition-colors text-left",
                      mySupplements.includes(key)
                        ? "bg-gray-100 text-gray-400 border-gray-200"
                        : "bg-white border-gray-200 hover:border-[#87A878] hover:bg-[#87A878]/5"
                    )}
                  >
                    {sup.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">我想改善的问题</label>
              <div className="flex flex-wrap gap-2 mb-3">
                {improvementGoals.map((goal, idx) => (
                  <span key={idx} className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-sm flex items-center gap-1">
                    {IMPROVEMENT_GOALS[goal as keyof typeof IMPROVEMENT_GOALS] || goal}
                    <button onClick={() => setImprovementGoals(improvementGoals.filter((_, i) => i !== idx))} className="hover:text-red-600">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(IMPROVEMENT_GOALS).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => { if (!improvementGoals.includes(key)) setImprovementGoals([...improvementGoals, key]); }}
                    disabled={improvementGoals.includes(key)}
                    className={cn(
                      "text-xs p-2 rounded-lg border transition-colors",
                      improvementGoals.includes(key)
                        ? "bg-gray-100 text-gray-400 border-gray-200"
                        : "bg-white border-gray-200 hover:border-emerald-500 hover:bg-emerald-50"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">运动目标</label>
              <select
                value={fitnessGoal}
                onChange={(e) => setFitnessGoal(e.target.value as FitnessGoal)}
                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#87A878]/20"
              >
                <option value="maintain">保持健康</option>
                <option value="lose_fat">减脂</option>
                <option value="build_muscle">增肌</option>
              </select>
            </div>

            {/* PMS 关怀模式 */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700">PMS 关怀模式</label>
                </div>
                <button
                  type="button"
                  onClick={() => setPmsEnabled(!pmsEnabled)}
                  className={cn(
                    "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none",
                    pmsEnabled ? "bg-[#87A878]" : "bg-gray-200"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
                      pmsEnabled ? "translate-x-6" : "translate-x-1"
                    )}
                  />
                </button>
              </div>
              <p className="text-xs text-gray-500 leading-relaxed mb-1">
                开启后，系统会在识别到你可能处于 PMS 时期时，询问是否需要 AI 陪伴搭子。
              </p>
              <p className="text-xs text-gray-400 leading-relaxed">
                常见 PMS 症状：情绪波动、焦虑、烦躁、失眠、灾难化思维等。
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">特殊状态（可选）</label>
              <div className="space-y-3">
                {[
                  { value: 'none', title: '无特殊状态', symptoms: ['月经周期规律，无明显不适'] },
                  { value: 'pcos', title: '多囊卵巢综合征 PCOS', symptoms: ['月经不规律或长期不来', '体毛较多、痤疮明显', '体重容易增加难以减少', '曾被医生诊断或怀疑'] },
                  { value: 'endometriosis', title: '子宫内膜异位症', symptoms: ['经期疼痛剧烈，需要止痛药', '非经期也有盆腔疼痛', '性交时疼痛', '曾被医生诊断或怀疑'] },
                  { value: 'perimenopause', title: '围绝经期', symptoms: ['月经开始不规律', '潮热、夜间盗汗', '睡眠变差、情绪波动明显', '年龄在 40 岁以上'] },
                ].map((condition) => (
                  <button
                    key={condition.value}
                    type="button"
                    onClick={() => setSpecialCondition(condition.value as SpecialCondition)}
                    className={cn(
                      'w-full text-left p-4 rounded-xl border-2 transition-all',
                      specialCondition === condition.value ? 'border-[#87A878] bg-[#87A878]/5' : 'border-gray-200 bg-white hover:border-gray-300'
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <h3 className="font-medium text-gray-900">{condition.title}</h3>
                      <div className={cn('w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0', specialCondition === condition.value ? 'border-[#87A878] bg-[#5A5A40]' : 'border-gray-300')}>
                        {specialCondition === condition.value && <Check className="w-3 h-3 text-white" />}
                      </div>
                    </div>
                    <ul className="space-y-1">
                      {condition.symptoms.map((symptom, idx) => (
                        <li key={idx} className="text-xs text-gray-600 flex items-start">
                          <span className="mr-1.5 mt-0.5">•</span>
                          <span>{symptom}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-3 text-center">以上仅供自查参考，如有疑问请咨询医生</p>
            </div>

            <div className="flex gap-3 mt-4">
              <button
                onClick={() => setStep(1)}
                className="flex-1 bg-gray-100 text-gray-700 rounded-xl py-4 font-medium hover:bg-gray-200 transition-colors"
              >
                ← 上一步
              </button>
              <button
                onClick={handleSave}
                className="flex-[2] bg-[#87A878] text-white rounded-xl py-4 font-medium hover:bg-[#6d8f60] transition-colors"
              >
                保存设置
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

function AlertModal({ title, message, onClose }: { title: string, message: string, onClose: () => void }) {
  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6"
    >
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl text-center"
      >
        <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h3 className="text-xl font-serif font-medium mb-2">{title}</h3>
        <p className="text-sm text-gray-600 leading-relaxed mb-6">{message}</p>
        <button
          onClick={onClose}
          className="w-full bg-gray-100 text-gray-800 rounded-xl py-3 font-medium hover:bg-gray-200 transition-colors"
        >
          我知道了
        </button>
      </motion.div>
    </motion.div>
  );
}

function PeriodConfirmationModal({ onClose, onConfirm }: { onClose: () => void, onConfirm: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="period-confirmation-title"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl text-center"
      >
        <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <Calendar className="w-6 h-6" />
        </div>
        <h3 id="period-confirmation-title" className="text-xl font-serif font-medium mb-2">确认今天来月经了吗？</h3>
        <p className="text-sm text-gray-600 leading-relaxed mb-6">
          确认后会从今天重新计算周期。如果点错，仍可点击首页按钮撤回并恢复原来的周期阶段。
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 bg-gray-100 text-gray-700 rounded-xl py-3 font-medium hover:bg-gray-200 transition-colors"
          >
            先不标记
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 bg-[#87A878] text-white rounded-xl py-3 font-medium hover:bg-[#6d8f60] transition-colors"
          >
            确认来月经
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function PeriodAlertModal({ interval, onClose }: { interval: number, onClose: () => void }) {
  const isShort = interval < 18;
  const title = isShort ? `间隔仅 ${interval} 天，周期偏短` : `间隔 ${interval} 天，周期偏长`;

  const reasons = isShort
    ? [
        { emoji: '😮‍💨', label: '压力过大', desc: '可能导致黄体期缩短，周期提前' },
        { emoji: '😴', label: '睡眠不足', desc: '睡眠紊乱直接影响激素分泌节律' },
        { emoji: '⚖️', label: '体重变化', desc: '短期内体重明显增减会影响雌激素水平' },
        { emoji: '💊', label: '服药影响', desc: '抗生素、激素类药物、避孕药调整等' },
        { emoji: '🕰️', label: '年龄因素', desc: '35岁后卵泡期自然缩短，周期偏短属正常范围' },
      ]
    : [
        { emoji: '😮‍💨', label: '压力过大', desc: '皮质醇升高会抑制排卵，导致周期延长' },
        { emoji: '😴', label: '睡眠不足', desc: '睡眠紊乱直接影响激素分泌节律' },
        { emoji: '⚖️', label: '体重变化', desc: '短期内体重明显增减会影响雌激素水平' },
        { emoji: '💊', label: '服药影响', desc: '抗生素、激素类药物、避孕药调整等' },
        { emoji: '🔍', label: 'PCOS 可能性', desc: '多囊卵巢综合征是周期偏长最常见原因之一', bold: true },
      ];

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl overflow-y-auto max-h-[90vh]"
      >
        <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h3 className="text-xl font-serif font-medium mb-2 text-center">{title}</h3>
        <p className="text-sm text-gray-500 text-center mb-5">周期变化有很多原因，先来看看最常见的：</p>
        <div className="space-y-2 mb-5">
          {reasons.map(item => (
            <div key={item.label} className="flex items-start gap-3 p-3 bg-gray-50 rounded-xl">
              <span className="text-lg">{item.emoji}</span>
              <div>
                <p className={cn("text-sm text-gray-800", item.bold && "font-semibold")}>{item.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
        {!isShort && (
          <div className="p-3 bg-amber-50 rounded-xl mb-5 border border-amber-100">
            <p className="text-xs text-amber-800 leading-relaxed">
              如果周期持续偏长，建议到医院检查激素六项，排查 PCOS 等内分泌问题。
            </p>
          </div>
        )}
        <div className="p-3 bg-rose-50 rounded-xl mb-5 border border-rose-100">
          <p className="text-xs text-rose-700 leading-relaxed">
            如果以上都不符合，且你有性生活，可以考虑排除妊娠可能。如周期持续异常，建议咨询妇科医生。
          </p>
        </div>
        <button onClick={onClose} className="w-full bg-gray-100 text-gray-800 rounded-xl py-3 font-medium hover:bg-gray-200 transition-colors">
          我知道了
        </button>
      </motion.div>
    </motion.div>
  );
}

function EventDateModal({ onClose, onConfirm }: { onClose: () => void, onConfirm: (date: string) => void }) {
  const [date, setDate] = useState('');
  const today = formatDate(new Date());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (date) {
      onConfirm(date);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl"
      >
        <h3 className="text-xl font-serif font-medium mb-4 text-center">规划重要行程</h3>
        <form onSubmit={handleSubmit}>
          <input
            type="date"
            min={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 mb-4 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
          />
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-100 text-gray-700 rounded-xl py-3 font-medium hover:bg-gray-200 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={!date}
              className="flex-1 bg-purple-600 text-white rounded-xl py-3 font-medium hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              确认
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

function ConflictModal({ data, onClose, onConfirm }: { data: { eventDate: string, predictedDate: string, suggestedStart: string }, onClose: () => void, onConfirm: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl"
      >
        <div className="w-12 h-12 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <Calendar className="w-6 h-6" />
        </div>
        <h3 className="text-xl font-serif font-medium mb-3 text-center">行程与经期时间接近</h3>
        <p className="text-sm text-gray-600 leading-relaxed mb-4">
          根据当前记录，你的经期可能在 <span className="font-medium text-gray-800">{data.predictedDate}</span> 前后，与你的行程时间有些接近。周期预测存在误差，实际日期可能提前或延后。
        </p>
        <p className="text-sm text-gray-700 leading-relaxed mb-4">
          如考虑通过药物调整经期，系统给出的<span className="font-medium text-purple-700">参考开始时间是 {data.suggestedStart}</span>。请在此之前咨询医生或药师，确认是否适合以及实际开始时间。
        </p>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-3 mb-5">
          <p className="text-sm text-amber-900 leading-relaxed">
            这不是完整的专家处方，也不构成专业医疗推荐。具体是否适合用药，以及药物、剂量、实际开始和停止时间，必须由医生或药师结合你的病史、用药和个人风险确认；不要只依据 App 提示自行开始或停用激素类药物。
          </p>
        </div>
        <div className="flex gap-3 mb-3">
          <button
            onClick={onClose}
            className="flex-1 bg-gray-100 text-gray-700 rounded-xl py-3 font-medium hover:bg-gray-200 transition-colors"
          >
            取消
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 bg-purple-600 text-white rounded-xl py-3 font-medium hover:bg-purple-700 transition-colors"
          >
            记录参考时间
          </button>
        </div>
        <p className="text-xs text-gray-400 text-center">该提醒不是诊断，也不能替代专业医疗建议</p>
      </motion.div>
    </motion.div>
  );
}

// ── Celebration Modal ─────────────────────────────────────────────────────────

const CELEBRATION_MESSAGES = [
  '新的周期，新的开始，辛苦啦我的身体。',
  '欢迎回来🩸 这不是考核日，是身体在和你打招呼。',
  '月经来访日，给认真生活的你和身体都点个赞。',
  '今天先温柔一点点，你已经很棒了。',
  '身体在按自己的节奏前进，这就很好。',
  '周期更新成功✨ 我们继续按你的节奏来。',
];

function CelebrationModal({ onClose }: { onClose: () => void }) {
  const msg = CELEBRATION_MESSAGES[Math.floor(Math.random() * CELEBRATION_MESSAGES.length)];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm p-6"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white w-full max-w-sm rounded-3xl p-7 shadow-2xl text-center"
      >
        <div className="text-4xl mb-4">🌸</div>
        <p className="text-lg font-serif font-medium text-gray-800 leading-relaxed mb-4">
          {msg}
        </p>
        <p className="text-xs text-gray-400 leading-relaxed mb-6 bg-rose-50 rounded-xl px-4 py-3">
          周期有波动很常见，28天只是参考，不是唯一标准。
        </p>
        <button
          onClick={onClose}
          className="w-full bg-[#F4A7B9]/20 text-[#c47a8a] rounded-xl py-3 font-medium hover:bg-[#F4A7B9]/30 transition-colors"
        >
          谢谢，我知道了 🌿
        </button>
      </motion.div>
    </motion.div>
  );
}

// ── PMS Bestie Modal Components ──────────────────────────────────────────────

function PMSBestiePromptModal({ onClose, onConfirm }: { onClose: () => void; onConfirm: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl"
      >
        <div className="text-center mb-5">
          <div className="text-4xl mb-3">🌿</div>
          <h3 className="text-xl font-serif font-medium mb-2">需要 PMS Bestie 陪你吗？</h3>
          <p className="text-sm text-gray-600 leading-relaxed">
            检测到你可能正在经历情绪波动，要不要让 PMS Bestie 陪你待一会儿？
          </p>
        </div>
        <div className="space-y-3">
          <button
            onClick={onConfirm}
            className="w-full bg-[#87A878] text-white rounded-xl py-3 font-medium hover:bg-[#6d8f60] transition-colors"
          >
            好，我想要搭子
          </button>
          <button
            onClick={onClose}
            className="w-full bg-gray-100 text-gray-600 rounded-xl py-3 font-medium hover:bg-gray-200 transition-colors"
          >
            不用了，谢谢
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function PMSBestieSelectModal({ onClose, onConfirm }: { onClose: () => void; onConfirm: (besties: BestieType[]) => void }) {
  const [selected, setSelected] = useState<BestieType[]>([]);

  const besties: { type: BestieType; emoji: string; name: string; desc: string }[] = [
    {
      type: 'faze',
      emoji: '🔥',
      name: '发疯 Bestie',
      desc: '今天有人惹你了？还是就是莫名想炸？没关系，我陪你骂。不讲道理，不叫你冷静，不分析对错。',
    },
    {
      type: 'trehole',
      emoji: '🌊',
      name: '树洞 Bestie',
      desc: '说不清楚也可以说。你不需要把情绪整理好再开口。我就在这里，认真听你说每一句话。',
    },
    {
      type: 'bailang',
      emoji: '🌿',
      name: '摆烂 Bestie',
      desc: '什么都不想做？太好了，我也是。今天不振作，不打鸡血，不谈明天。就陪你一起躺着。',
    },
  ];

  const toggle = (type: BestieType) => {
    setSelected((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-4"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-[#fcfcf9] w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-xl font-serif font-medium">选择你的搭子</h2>
          <button onClick={onClose} className="p-2 bg-gray-100 rounded-full">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-gray-400 mb-5">情绪太复杂？可以多选，我们都陪着你</p>

        <div className="space-y-3 mb-5">
          {besties.map((b) => {
            const isSelected = selected.includes(b.type);
            return (
              <motion.button
                key={b.type}
                whileTap={{ scale: 0.98 }}
                onClick={() => toggle(b.type)}
                className={cn(
                  'w-full text-left p-4 rounded-2xl border-2 transition-all',
                  isSelected ? 'border-[#87A878] bg-[#87A878]/8' : 'border-gray-200 bg-white hover:border-gray-300'
                )}
              >
                <div className="flex items-start gap-3">
                  <span className="text-2xl flex-shrink-0">{b.emoji}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <p className="font-medium text-gray-900">{b.name}</p>
                      <div
                        className={cn(
                          'w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0',
                          isSelected ? 'border-[#87A878] bg-[#5A5A40]' : 'border-gray-300'
                        )}
                      >
                        {isSelected && <Check className="w-3 h-3 text-white" />}
                      </div>
                    </div>
                    <p className="text-xs text-gray-600 leading-relaxed">{b.desc}</p>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>

        <p className="text-xs text-gray-400 text-center mb-4">
          这里是 3 种 AI 陪伴设定，不是真人，但我们认真在这里
        </p>

        <button
          disabled={selected.length === 0}
          onClick={() => onConfirm(selected)}
          className={cn(
            'w-full rounded-xl py-4 font-medium transition-colors',
            selected.length > 0
              ? 'bg-[#87A878] text-white hover:bg-[#6d8f60]'
              : 'bg-gray-100 text-gray-400 cursor-not-allowed'
          )}
        >
          开始陪伴
        </button>
      </motion.div>
    </motion.div>
  );
}

// Bestie display name helper
function getBestieName(type: BestieType): string {
  const names: Record<BestieType, string> = {
    faze: '发疯 Bestie 🔥',
    trehole: '树洞 Bestie 🌊',
    bailang: '摆烂 Bestie 🌿',
  };
  return names[type];
}

function SurveySingleChoiceQuestion({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <p className="text-sm font-medium text-gray-800 mb-3 leading-relaxed">{title}</p>
      <div className="space-y-2">
        {options.map((option) => {
          const selected = value === option;
          return (
            <button
              key={option}
              type="button"
              onClick={() => onChange(option)}
              className={cn(
                'w-full text-left p-3 rounded-xl border transition-all text-sm',
                selected
                  ? 'border-[#87A878] bg-[#87A878]/8 text-gray-900'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <span>{option}</span>
                <span className={cn(
                  'w-4 h-4 rounded-full border flex-shrink-0',
                  selected ? 'border-[#87A878] bg-[#87A878]' : 'border-gray-300'
                )} />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SurveyMultiChoiceQuestion({
  title,
  options,
  values,
  onToggle,
}: {
  title: string;
  options: readonly string[];
  values: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div>
      <p className="text-sm font-medium text-gray-800 mb-3 leading-relaxed">{title}</p>
      <div className="grid grid-cols-2 gap-2">
        {options.map((option) => {
          const selected = values.includes(option);
          return (
            <button
              key={option}
              type="button"
              onClick={() => onToggle(option)}
              className={cn(
                'text-sm p-3 rounded-xl border transition-all',
                selected
                  ? 'border-[#87A878] bg-[#87A878]/8 text-gray-900'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SurveyTextQuestion({
  title,
  value,
  onChange,
}: {
  title: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <p className="text-sm font-medium text-gray-800 mb-3 leading-relaxed">{title}</p>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#87A878]/20 resize-y"
        placeholder="想写多少都可以"
      />
    </div>
  );
}

function PMSChatModal({
  session,
  todayStr,
  onClose,
  onChangeBestie,
  onSessionUpdate,
}: {
  session: PMSChatSession;
  todayStr: string;
  onClose: () => void;
  onChangeBestie: () => void;
  onSessionUpdate: (updated: PMSChatSession) => void;
}) {
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [showResources, setShowResources] = useState(false);
  const messagesEndRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);

  const isMaxTurns = session.turnCount >= 30;

  // Auto-scroll to bottom when messages change
  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session.messages, isLoading]);

  // Send opening message if session is brand new
  React.useEffect(() => {
    if (session.messages.length === 0 && !isLoading) {
      sendOpeningMessage();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickRandomBestie = (): BestieType => {
    const { selectedBesties } = session;
    return selectedBesties[Math.floor(Math.random() * selectedBesties.length)];
  };

  const requestBestieReply = async (
    bestieType: BestieType,
    messages: { role: 'user' | 'assistant'; content: string }[],
    turnCount: number
  ) => {
    const accessToken = await getCurrentAccessToken();
    if (!accessToken) throw new Error('请先登录后使用 PMS Bestie');
    const res = await fetch('/api/pms-chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        bestieType,
        messages,
        turnCount,
      }),
    });
    const data = await res.json() as { ok: boolean; content?: string; error?: string };
    if (!res.ok || !data.ok || !data.content) {
      throw new Error(data.error || 'PMS chat request failed');
    }
    return data.content;
  };

  const sendOpeningMessage = async () => {
    const currentBestie = pickRandomBestie();
    setIsLoading(true);
    setChatError(null);

    try {
      const content = await requestBestieReply(currentBestie, [], session.turnCount);
      const bestieMsg: PMSChatMessage = {
        id: Date.now().toString(),
        role: 'bestie',
        content,
        bestieType: currentBestie,
        timestamp: new Date().toISOString(),
      };
      const updated: PMSChatSession = {
        ...session,
        messages: [bestieMsg],
      };
      onSessionUpdate(updated);
    } catch {
      setChatError('Bestie 现在没连上。请确认后端服务已启动，或者 DeepSeek key 已经保存并重启后端。');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text || isLoading || isMaxTurns) return;

    const userMsg: PMSChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    const currentBestie = pickRandomBestie();
    const newTurnCount = session.turnCount + 1;

    const sessionWithUser: PMSChatSession = {
      ...session,
      messages: [...session.messages, userMsg],
      turnCount: newTurnCount,
    };
    onSessionUpdate(sessionWithUser);
    setInputText('');
    setIsLoading(true);
    setChatError(null);

    try {
      const apiMessages = sessionWithUser.messages.map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.content,
      })) as { role: 'user' | 'assistant'; content: string }[];

      const content = await requestBestieReply(currentBestie, apiMessages, newTurnCount);
      const bestieMsg: PMSChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'bestie',
        content,
        bestieType: currentBestie,
        timestamp: new Date().toISOString(),
      };
      const finalSession: PMSChatSession = {
        ...sessionWithUser,
        messages: [...sessionWithUser.messages, bestieMsg],
      };
      onSessionUpdate(finalSession);
    } catch {
      setChatError('这条消息已经记下来了，但 Bestie 暂时没有回上。请确认后端服务或 DeepSeek key 后再试一次。');
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const headerTitle =
    session.selectedBesties.length === 1
      ? getBestieName(session.selectedBesties[0])
      : session.selectedBesties.map((b) => getBestieName(b)).join(' · ');

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col bg-[#fcfcf9]"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-12 pb-4 border-b border-black/5 bg-[#fcfcf9]/90 backdrop-blur-sm">
        <div>
          <h2 className="font-serif text-lg font-medium leading-tight">{headerTitle}</h2>
          <p className="text-xs text-gray-400 mt-0.5">今天已聊 {session.turnCount}/30 轮</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onChangeBestie}
            className="text-xs text-gray-500 hover:text-gray-700 px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors"
          >
            换搭子
          </button>
          <button onClick={onClose} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {session.messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div key={msg.id} className={cn('flex', isUser ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[80%]', isUser ? '' : 'flex flex-col items-start')}>
                {!isUser && msg.bestieType && session.isGroupMode && (
                  <span className="text-[10px] text-gray-400 mb-1 px-1">
                    {getBestieName(msg.bestieType)}
                  </span>
                )}
                <div
                  className={cn(
                    'px-4 py-3 rounded-2xl text-sm leading-relaxed',
                    isUser
                      ? 'bg-[#87A878] text-white rounded-tr-sm'
                      : 'bg-white border border-black/5 shadow-sm text-gray-800 rounded-tl-sm'
                  )}
                >
                  {msg.content}
                </div>
              </div>
            </div>
          );
        })}

        {/* Loading indicator */}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white border border-black/5 shadow-sm rounded-2xl rounded-tl-sm px-4 py-3">
              <div className="flex gap-1 items-center h-4">
                {[0, 1, 2].map((i) => (
                  <motion.div
                    key={i}
                    className="w-1.5 h-1.5 rounded-full bg-gray-400"
                    animate={{ y: [0, -4, 0] }}
                    transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Max turns reached */}
        {isMaxTurns && (
          <div className="text-center py-4">
            <p className="text-sm text-gray-400">今天聊了很多，先去休息一下，明天我还在 🌿</p>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Safety Resources Footer */}
      <div className="px-4 pb-2">
        <button
          onClick={() => setShowResources(!showResources)}
          className="w-full text-center text-xs text-gray-400 hover:text-gray-500 transition-colors py-1"
        >
          如果你现在感觉很不好 → 这里有一些支持资源
        </button>
        <AnimatePresence>
          {showResources && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 mt-1 space-y-1">
                <p className="text-xs text-amber-800">全国心理援助热线：400-161-9995</p>
                <p className="text-xs text-amber-800">北京心理危机热线：010-82951332</p>
                <p className="text-xs text-amber-700 mt-1 italic">或者告诉一个你信任的人，你现在的状态</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Input area */}
      <div className="px-4 pb-8 pt-2 border-t border-black/5 bg-[#fcfcf9]">
        {chatError && (
          <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
            {chatError}
          </div>
        )}
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              if (chatError) setChatError(null);
            }}
            onKeyDown={handleKeyDown}
            disabled={isMaxTurns || isLoading}
            placeholder={isMaxTurns ? '今天先休息一下 🌿' : '说点什么…'}
            rows={1}
            className="flex-1 bg-white border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#87A878]/20 resize-none leading-relaxed disabled:bg-gray-50 disabled:text-gray-400"
            style={{ minHeight: '44px', maxHeight: '120px' }}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement;
              target.style.height = 'auto';
              target.style.height = Math.min(target.scrollHeight, 120) + 'px';
            }}
          />
          <motion.button
            whileTap={{ scale: 0.92 }}
            onClick={handleSend}
            disabled={!inputText.trim() || isLoading || isMaxTurns}
            className={cn(
              'w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-colors',
              inputText.trim() && !isLoading && !isMaxTurns
                ? 'bg-[#87A878] text-white hover:bg-[#6d8f60]'
                : 'bg-gray-100 text-gray-300'
            )}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
            </svg>
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
}
