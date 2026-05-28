import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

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

export async function ensureAnonymousUser(): Promise<string | null> {
  if (!supabase) return null;
  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData.session?.user) return sessionData.session.user.id;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) return null;
  return data.user.id;
}

export interface PersistedCycleStateRow {
  user_id: string;
  last_period_start_date: string;
  cycle_length_days: number;
  current_period_start_date: string;
  updated_at?: string;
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
  if (!supabase) throw new Error('Supabase is not configured');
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
