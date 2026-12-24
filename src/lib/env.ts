/**
 * Read the two public settings from the .env file.
 * If they are missing the app still runs - in practice mode, on this device only.
 */
const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const supabaseConfig =
  url.startsWith('http') && key.length > 20 ? { url, key } : null;

/** true when the builder filled in .env.local (or .env) with a real project. */
export const hasCloud = supabaseConfig !== null;
