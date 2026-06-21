import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['COURIER', 'ADMIN'])
  if (!user) return

  const supabase = getAdminSupabase()

  if (user.role === 'COURIER') {
    const { data: courier } = await supabase
      .from('couriers').select('status').eq('user_id', user.userId).single()
    if (!courier || courier.status !== 'APPROVED') {
      return json(res, {
        success: false,
        error: 'لم يتم الموافقة على حسابك بعد',
        courierStatus: courier?.status || 'NOT_REGISTERED',
      }, 403)
    }
  }

  const { data: orders, error } = await supabase
    .from('orders')
    .select(`
      id, order_number, type, status,
      pickup_lat, pickup_lng, delivery_lat, delivery_lng,
      pickup_details, delivery_details, recipient_phone,
      distance_km, delivery_fee, notes, num_shops, created_at,
      order_items(name, quantity, shop_name, shop_address)
    `)
    .eq('status', 'PENDING')
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    // fallback without newer columns
    const { data: orders2, error: err2 } = await supabase
      .from('orders')
      .select(`
        id, order_number, type, status,
        pickup_lat, pickup_lng, delivery_lat, delivery_lng,
        pickup_details, delivery_details,
        distance_km, delivery_fee, notes, created_at,
        order_items(name, quantity, shop_name)
      `)
      .eq('status', 'PENDING')
      .order('created_at', { ascending: false })
      .limit(50)
    if (err2) return err(res, 'مقدرناش نجيب الأوردرات', 500)
    return json(res, { success: true, orders: orders2 || [], fromCache: false })
  }

  return json(res, { success: true, orders: orders || [], fromCache: false })
}
