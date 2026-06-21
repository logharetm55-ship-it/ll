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
  const pageRaw = parseInt(req.query.page || '1')
  const page = isNaN(pageRaw) || pageRaw < 1 ? 1 : Math.min(pageRaw, 1000)
  const limit = 20
  const offset = (page - 1) * limit

  const validStatuses = ['PENDING', 'ACCEPTED', 'PICKED_UP', 'DELIVERED', 'CANCELLED']
  if (status && !validStatuses.includes(status)) return err(res, 'حالة غير صحيحة', 400)

  let query = supabase
    .from('orders')
    .select(`
      id, order_number, type, status, delivery_fee, distance_km, num_shops,
      pickup_details, delivery_details, recipient_phone, notes, created_at, accepted_at, completed_at,
      order_items(name, quantity, price, shop_name),
      couriers(name, phone),
      users!orders_client_id_fkey(name, phone)
    `, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (status) query = (query as any).eq('status', status)

  const { data, error, count } = await query
  if (error) {
    // fallback without newer columns
    let q2 = supabase.from('orders')
      .select('id, order_number, type, status, delivery_fee, distance_km, pickup_details, delivery_details, notes, created_at, order_items(name, quantity, shop_name), couriers(name, phone)', { count: 'exact' })
      .order('created_at', { ascending: false }).range(offset, offset + limit - 1)
    if (status) q2 = (q2 as any).eq('status', status)
    const { data: d2, error: e2, count: c2 } = await q2
    if (e2) return err(res, 'مقدرناش نجيب الأوردرات', 500)
    return json(res, { success: true, orders: d2 || [], pagination: { page, limit, total: c2 || 0, pages: Math.ceil((c2 || 0) / limit) } })
  }

  return json(res, {
    success: true, orders: data || [],
    pagination: { page, limit, total: count || 0, pages: Math.ceil((count || 0) / limit) },
  })
}
