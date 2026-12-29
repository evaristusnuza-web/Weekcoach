import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabaseConfig } from './env';
import { LocalRepository } from '../data/localRepository';
import { SupabaseRepository } from '../data/supabaseRepository';
import type { Repository } from '../data/repository';

/**
 * One Supabase client for the whole app, or null when .env is not filled in.
 * Only the public (publishable / anon) key is used here. The secret key never
 * appears in this project - Row Level Security does the protecting.
 */
export const supabase: SupabaseClient | null = supabaseConfig
  ? createClient(supabaseConfig.url, supabaseConfig.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

/** The id used for practice mode, where there is no real account. */
export const PRACTICE_USER_ID = 'practice-user';

/** Single place the screens get their storage from. */
export const repository: Repository = supabase
  ? new SupabaseRepository(supabase)
  : new LocalRepository();
