import { getAdminSupabase } from '../_lib/supabase'
import { setCors, json } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return json(res, { success: false }, 405)

  const { type, message, metadata } = req.body || {}

  try {
    const supabase = getAdminSupabase()
    await supabase.from('security_alerts').insert({
      id: crypto.randomUUID(),
      type: type || 'unknown',
      message: message || '',
      metadata: metadata || null,
      is_read: false,
      created_at: new Date().toISOString(),
    })
  } catch { /* best effort */ }

  return json(res, { success: true })
}
