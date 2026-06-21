import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res)
  if (!user) return

  const supabase = getAdminSupabase()

  if (user.role === 'COURIER') {
    const { data: courier } = await supabase
      .from('couriers').select('id').eq('user_id', user.userId).single()
    if (!courier) return json(res, { success: true, orders: [] })

    const { data: orders, error } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('courier_id', courier.id)
      .order('created_at', { ascending: false })
      .limit(20)

    if (error) return err(res, 'مقدرناش نجيب الأوردرات', 500)
    return json(res, { success: true, orders: orders || [] })
  }

  const { data: orders, error } = await supabase
    .from('orders')
    .select('*, order_items(*), couriers(name, phone, rating)')
    .eq('client_id', user.userId)
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) return err(res, 'مقدرناش نجيب الأوردرات', 500)
  return json(res, { success: true, orders: orders || [] })
}
