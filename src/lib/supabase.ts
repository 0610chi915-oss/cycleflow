import { createClient, type AuthChangeEvent, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { BestieInboxNotification, BestieNotificationType, BestieRelationshipRow, BestieResponseFeedItem } from '../types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const APP_URL = import.meta.env.VITE_APP_URL as string | undefined;
const DEFAULT_APP_URL = 'https://cycleflow.asia';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export function getSupabaseConfigError() {
  if (isSupabaseConfigured) return null;
  return '缺少 Supabase 环境变量：VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY';
}

function isEmailPasswordUser(user: User | null | undefined) {
  if (!user) return false;
  const providers = user.app_metadata?.providers as string[] | undefined;
  const isAnonymous = providers?.includes('anonymous') || user.app_metadata?.provider === 'anonymous';
  return !isAnonymous;
}

function getAppBaseUrl() {
  if (APP_URL) return APP_URL;
  if (['localhost', '127.0.0.1'].includes(window.location.hostname)) return DEFAULT_APP_URL;
  return window.location.origin;
}

function getAuthRedirectUrl() {
  return new URL('/auth/callback', getAppBaseUrl()).toString();
}

function cleanAuthRedirectUrl() {
  if (typeof window === 'undefined') return;
  window.history.replaceState({}, document.title, '/');
}

export async function consumeAuthRedirectFromUrl(): Promise<{
  didHandle: boolean;
  session: Session | null;
  type: string | null;
}> {
  if (!supabase || typeof window === 'undefined') {
    return { didHandle: false, session: null, type: null };
  }

  const url = new URL(window.location.href);
  const query = url.searchParams;
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const errorMessage =
    query.get('error_description') ||
    query.get('error') ||
    hash.get('error_description') ||
    hash.get('error');

  if (errorMessage) {
    cleanAuthRedirectUrl();
    throw new Error(errorMessage);
  }

  const type = query.get('type') || hash.get('type');
  const code = query.get('code');
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    cleanAuthRedirectUrl();
    if (error) throw error;
    return { didHandle: true, session: data.session, type };
  }

  const accessToken = hash.get('access_token');
  const refreshToken = hash.get('refresh_token');
  if (accessToken && refreshToken) {
    const { data, error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    cleanAuthRedirectUrl();
    if (error) throw error;
    return { didHandle: true, session: data.session, type };
  }

  return { didHandle: false, session: null, type: null };
}

export async function getCurrentUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !isEmailPasswordUser(data.user)) return null;
  return data.user.id;
}

export async function getCurrentAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session?.access_token ?? null;
}

export function onSupabaseAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
  if (!supabase) return { data: { subscription: { unsubscribe: () => {} } } };
  return supabase.auth.onAuthStateChange((event, session) => {
    const safeSession = isEmailPasswordUser(session?.user) ? session : null;
    callback(event, safeSession);
  });
}

export async function signUpWithEmail(email: string, password: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: getAuthRedirectUrl(),
    },
  });
  if (error) throw error;
  return data;
}

export async function resendSignupConfirmation(email: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: {
      emailRedirectTo: getAuthRedirectUrl(),
    },
  });
  if (error) throw error;
}

export async function sendPasswordResetEmail(email: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: getAuthRedirectUrl(),
  });
  if (error) throw error;
}

export async function updateCurrentUserPassword(password: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  return data;
}

export async function sendPhoneLoginOtp(phone: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { data, error } = await supabase.auth.signInWithOtp({
    phone,
    options: {
      shouldCreateUser: true,
      channel: 'sms',
    },
  });
  if (error) throw error;
  return data;
}

export async function verifyPhoneLoginOtp(phone: string, token: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { data, error } = await supabase.auth.verifyOtp({
    phone,
    token,
    type: 'sms',
  });
  if (error) throw error;
  return data;
}

export async function signInWithEmail(email: string, password: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  return data;
}

// Phone + password sign-in. The phone number stays the account identifier;
// the password is an additional credential, not a replacement for OTP.
// Callers must pass an already-normalized E.164 number (+86...), the same form
// used by sendPhoneLoginOtp, otherwise Supabase treats it as a different account.
export async function signInWithPhonePassword(phone: string, password: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { data, error } = await supabase.auth.signInWithPassword({
    phone,
    password,
  });
  if (error) throw error;
  return data;
}

export async function signOutFromSupabase() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export interface PersistedCycleStateRow {
  user_id: string;
  last_period_start_date: string;
  cycle_length_days: number;
  current_period_start_date: string;
  updated_at?: string;
}

export interface UserProfileRow {
  user_id: string;
  last_period_start_date: string;
  cycle_length_days: number;
  age_range: string | null;
  supplement_library: unknown;
  goals_or_issues: unknown;
  special_cycle_mode: unknown;
  created_at?: string;
  updated_at?: string;
}

export interface SurveyResponseInsert {
  user_id: string;
  answers: unknown;
  survey_version: string;
}

export interface UserDisplayNameRow {
  user_id: string;
  nickname: string;
}

export interface BestieNotificationRow {
  id: string;
  user_id: string;
  type: BestieNotificationType;
  triggered_at: string;
}

export interface BestieResponseRow {
  id: string;
  notification_id: string;
  responder_id: string;
  card_id: string | null;
  emoji: string | null;
  created_at: string;
}

export interface BestieResponseInsert {
  notification_id: string;
  responder_id: string;
  card_id?: string | null;
  emoji?: string | null;
}

export async function fetchUserCycleState(userId: string) {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('user_cycle_state')
    .select('user_id,last_period_start_date,cycle_length_days,current_period_start_date,updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as PersistedCycleStateRow | null;
}

export async function upsertUserCycleState(row: PersistedCycleStateRow) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { error } = await supabase
    .from('user_cycle_state')
    .upsert(
      {
        user_id: row.user_id,
        last_period_start_date: row.last_period_start_date,
        cycle_length_days: row.cycle_length_days,
        current_period_start_date: row.current_period_start_date,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  if (error) throw error;
}

export async function fetchPeriodRecords(userId: string) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('period_records')
    .select('period_start_date')
    .eq('user_id', userId)
    .order('period_start_date', { ascending: true });
  if (error) throw error;
  return (data || []).map((row: { period_start_date: string }) => row.period_start_date);
}

// ignoreDuplicates is deliberate, not a shortcut.
//
// The table is (user_id, period_start_date, created_at) with the first two as
// the primary key, so a conflicting row is byte-for-byte the row we would write
// anyway -- there is nothing to update. A plain upsert compiles to
// INSERT ... ON CONFLICT DO UPDATE, which Postgres refuses unless the role holds
// UPDATE on the table, even when zero rows actually conflict. Granting UPDATE to
// satisfy that would open a write path users never need (they only add or delete
// period dates). ON CONFLICT DO NOTHING keeps the privilege set minimal.
export async function upsertPeriodRecords(userId: string, dates: string[]) {
  if (!supabase || dates.length === 0) return;
  const { error } = await supabase.from('period_records').upsert(
    [...new Set(dates)].map((date) => ({ user_id: userId, period_start_date: date })),
    { onConflict: 'user_id,period_start_date', ignoreDuplicates: true }
  );
  if (error) throw error;
}

export async function deletePeriodRecord(userId: string, date: string) {
  if (!supabase) return;
  const { error } = await supabase
    .from('period_records')
    .delete()
    .eq('user_id', userId)
    .eq('period_start_date', date);
  if (error) throw error;
}

export async function fetchUserProfile(userId: string) {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('user_profiles')
    .select('user_id,last_period_start_date,cycle_length_days,age_range,supplement_library,goals_or_issues,special_cycle_mode,created_at,updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as UserProfileRow | null;
}

export async function upsertUserProfile(row: UserProfileRow) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { error } = await supabase
    .from('user_profiles')
    .upsert(
      {
        user_id: row.user_id,
        last_period_start_date: row.last_period_start_date,
        cycle_length_days: row.cycle_length_days,
        age_range: row.age_range,
        supplement_library: row.supplement_library,
        goals_or_issues: row.goals_or_issues,
        special_cycle_mode: row.special_cycle_mode,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  if (error) throw error;
}

export async function insertSurveyResponse(input: SurveyResponseInsert) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { error } = await supabase
    .from('survey_responses')
    .insert({
      user_id: input.user_id,
      answers: input.answers,
      survey_version: input.survey_version,
    });
  if (error) throw error;
}

export const DISPLAY_NAME_MAX_LENGTH = 20;

export async function fetchMyDisplayName(userId: string) {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('user_display_names')
    .select('user_id,nickname')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as UserDisplayNameRow | null)?.nickname ?? null;
}

export async function upsertMyDisplayName(userId: string, nickname: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const trimmed = nickname.trim();
  if (!trimmed || trimmed.length > DISPLAY_NAME_MAX_LENGTH) {
    throw new Error(`昵称需要 1-${DISPLAY_NAME_MAX_LENGTH} 个字`);
  }
  const { error } = await supabase
    .from('user_display_names')
    .upsert(
      {
        user_id: userId,
        nickname: trimmed,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  if (error) throw error;
  return trimmed;
}

// Returns a { userId: nickname } map for accepted besties only.
// Backed by a SECURITY DEFINER RPC so no direct table access to other users is
// granted; users who never set a nickname simply have no entry here.
export async function fetchBestieDisplayNames(): Promise<Record<string, string>> {
  if (!supabase) return {};
  const { data, error } = await supabase.rpc('fetch_bestie_display_names');
  if (error) throw error;
  return ((data || []) as UserDisplayNameRow[]).reduce((acc, row) => {
    if (row.nickname) acc[row.user_id] = row.nickname;
    return acc;
  }, {} as Record<string, string>);
}

export async function fetchBestieRelationships(userId: string) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('bestie_relationships')
    .select('id,user_id,bestie_id,status,created_at')
    .or(`user_id.eq.${userId},bestie_id.eq.${userId}`)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []) as BestieRelationshipRow[];
}

export async function acceptBestieInvite(inviterUserId: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { data, error } = await supabase.rpc('accept_bestie_invite', {
    inviter_user_id: inviterUserId,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] as BestieRelationshipRow | undefined : data as BestieRelationshipRow | undefined;
}

export async function deleteBestieRelationship(relationshipId: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { error } = await supabase
    .from('bestie_relationships')
    .delete()
    .eq('id', relationshipId);
  if (error) throw error;
}

export async function insertBestieNotificationForAcceptedBesties(userId: string, type: BestieNotificationType) {
  if (!supabase) return false;

  // 双向关系：自己发起邀请（user_id）或接受他人邀请（bestie_id）建立的
  // accepted 关系都算，否则接受方方向绑定的 bestie 永远收不到通知。
  const { data: acceptedBesties, error: relationshipError } = await supabase
    .from('bestie_relationships')
    .select('id')
    .eq('status', 'accepted')
    .or(`user_id.eq.${userId},bestie_id.eq.${userId}`)
    .limit(1);
  if (relationshipError) throw relationshipError;
  if (!acceptedBesties?.length) return false;

  const { error } = await supabase
    .from('bestie_notifications')
    .insert({
      user_id: userId,
      type,
    });
  if (error) throw error;
  return true;
}

export async function fetchBestieResponsesForOwner(userId: string) {
  if (!supabase) return [];

  const { data: notifications, error: notificationError } = await supabase
    .from('bestie_notifications')
    .select('id,type,triggered_at')
    .eq('user_id', userId)
    .order('triggered_at', { ascending: false })
    .limit(20);
  if (notificationError) throw notificationError;

  const notificationRows = (notifications || []) as BestieNotificationRow[];
  const notificationIds = notificationRows.map((notification) => notification.id);
  if (notificationIds.length === 0) return [];

  const notificationTypeById = notificationRows.reduce((acc, notification) => {
    acc[notification.id] = notification.type;
    return acc;
  }, {} as Record<string, BestieNotificationType>);

  const { data: responses, error: responseError } = await supabase
    .from('bestie_responses')
    .select('id,notification_id,responder_id,card_id,emoji,created_at')
    .in('notification_id', notificationIds)
    .order('created_at', { ascending: false })
    .limit(20);
  if (responseError) throw responseError;

  return ((responses || []) as BestieResponseRow[])
    .map((response) => ({
      ...response,
      notification_type: notificationTypeById[response.notification_id],
    }))
    .filter((response) => response.notification_type) as BestieResponseFeedItem[];
}

export async function fetchBestieNotificationInbox(userId: string) {
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('fetch_bestie_notifications');
  if (error) throw error;

  const notifications = (data || []) as BestieInboxNotification[];
  const notificationIds = notifications.map((notification) => notification.notification_id);
  if (notificationIds.length === 0) return [];

  const { data: responses, error: responseError } = await supabase
    .from('bestie_responses')
    .select('notification_id')
    .eq('responder_id', userId)
    .in('notification_id', notificationIds);
  if (responseError) throw responseError;

  const respondedIds = new Set(((responses || []) as Pick<BestieResponseRow, 'notification_id'>[])
    .map((response) => response.notification_id));
  return notifications.filter((notification) => !respondedIds.has(notification.notification_id));
}

export async function insertBestieResponse(input: BestieResponseInsert) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');

  const { error } = await supabase
    .from('bestie_responses')
    .insert({
      notification_id: input.notification_id,
      responder_id: input.responder_id,
      card_id: input.card_id ?? null,
      emoji: input.emoji ?? null,
    });
  if (error) throw error;
}
