import { createClient, type AuthChangeEvent, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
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

export async function getCurrentUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !isEmailPasswordUser(data.user)) return null;
  return data.user.id;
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
  });
  if (error) throw error;
  return data;
}

export async function resendSignupConfirmation(email: string) {
  if (!supabase) throw new Error(getSupabaseConfigError() || 'Supabase is not configured');
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
  });
  if (error) throw error;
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
