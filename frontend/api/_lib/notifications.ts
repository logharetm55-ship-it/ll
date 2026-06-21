import type { SupabaseClient } from '@supabase/supabase-js'

export async function createNotification(
  supabase: SupabaseClient,
  userId: string,
  type: string,
  title: string,
  message: string,
  icon: string = '🔔'
): Promise<void> {
  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  try {
    await supabase.from('notifications').insert({
      id,
      user_id: userId,
      type,
      title,
      message,
      icon,
      is_read: false,
      created_at: now,
    })
  } catch {
    // table may not exist — silently ignore
  }
}
