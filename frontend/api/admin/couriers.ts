import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['ADMIN'])
  if (!user) return

  const supabase = getAdminSupabase()
  const status = req.query.status as string | undefined
  const validStatuses = ['PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED']
  if (status && !validStatuses.includes(status)) return err(res, 'حالة غير صحيحة', 400)

  let query = supabase
    .from('couriers')
    .select('id, name, phone, address, status, rating, total_deliveries, is_online, id_front_image_url, id_back_image_url, created_at, users(name, phone, address, last_seen_at)')
    .order('created_at', { ascending: false })

  if (status) query = (query as any).eq('status', status)

  const { data, error } = await query
  if (error) return err(res, 'مقدرناش نجيب المناديب', 500)
  return json(res, { success: true, couriers: data || [] })
}
