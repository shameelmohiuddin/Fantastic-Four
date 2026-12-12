import { createClient } from '@supabase/supabase-js';

const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.SUPABASE_KEY || '').trim();

export const supabase = url && key ? createClient(url, key) : null;

export async function isSupabaseTableReady(table) {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from(table).select('id').limit(1);
    return !error;
  } catch {
    return false;
  }
}
