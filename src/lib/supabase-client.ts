import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let browserClient: SupabaseClient | null = null;

export function getBrowserSupabase(): SupabaseClient | null {
  if (browserClient) return browserClient;
  const rawUrl = String(import.meta.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim()
    .replace(/\/+$/, '');
  const key = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();
  if (!rawUrl || !key) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  } catch {
    return null;
  }
  browserClient = createClient(rawUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return browserClient;
}
