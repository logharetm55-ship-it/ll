import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['ADMIN'])
  if (!user) return

  const supabase = getAdminSupabase()
  const fifteenAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString()

  const { data, error } = await supabase
    .from('users')
    .select('id, name, phone, email, address, last_seen_at, created_at, is_banned')
    .eq('role', 'CLIENT')
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) return err(res, 'مقدرناش نجيب العملاء', 500)

  const clients = (data || []).map((u: any) => ({
    ...u,
    isActiveNow: u.last_seen_at ? u.last_seen_at > fifteenAgo : false,
  }))

  return json(res, { success: true, clients })
}
