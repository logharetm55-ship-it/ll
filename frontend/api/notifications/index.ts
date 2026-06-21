import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res)
  if (!user) return

  const supabase = getAdminSupabase()
  const { data, error } = await supabase
    .from('notifications')
    .select('id, type, title, message, icon, is_read, created_at')
    .eq('user_id', user.userId)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) return json(res, { success: true, notifications: [] })
  return json(res, { success: true, notifications: data || [] })
}
