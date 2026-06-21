import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

declare global {
  interface Window { __supabase_client__?: SupabaseClient }
}

function createSafeClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn('[Supabase] Missing env vars — running in offline mode')
    return null
  }
  try {
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        flowType: 'pkce',
        detectSessionInUrl: true,
        storageKey: 'mandoubak_supabase_auth',
      },
      realtime: {
        params: { eventsPerSecond: 10 },
      },
    })
  } catch (e) {
    console.error('[Supabase] Failed to init client:', e)
    return null
  }
}

if (!window.__supabase_client__) {
  const client = createSafeClient()
  if (client) window.__supabase_client__ = client
}

export const supabase = window.__supabase_client__ as SupabaseClient
