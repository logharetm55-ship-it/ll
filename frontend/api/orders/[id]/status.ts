import { getAdminSupabase } from '../../_lib/supabase'
import { setCors, err, json, requireAuth } from '../../_lib/helpers'
import { createNotification } from '../../_lib/notifications'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'PATCH') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['COURIER', 'ADMIN'])
  if (!user) return

  const orderId = req.query.id as string
  const { status } = req.body || {}
  if (!['PICKED_UP', 'DELIVERED', 'CANCELLED'].includes(status))
    return err(res, 'حالة غير صحيحة', 400)

  const supabase = getAdminSupabase()

  if (user.role === 'COURIER') {
    const { data: courier } = await supabase
      .from('couriers').select('id').eq('user_id', user.userId).single()
    if (!courier) return err(res, 'بروفايل المندوب مش موجود', 400)
    const { data: order } = await supabase
      .from('orders').select('id').eq('id', orderId).eq('courier_id', courier.id).maybeSingle()
    if (!order) return err(res, 'الأوردر مش موجود أو مش بتاعك', 404)
  }

  const updates: Record<string, unknown> = { status, updated_at: new Date().toISOString() }
  if (status === 'DELIVERED') updates.completed_at = new Date().toISOString()
  if (status === 'CANCELLED') updates.cancelled_at = new Date().toISOString()

  const { data: updated, error } = await supabase
    .from('orders').update(updates).eq('id', orderId)
    .select('client_id, order_number').single()
  if (error) return err(res, 'مقدرناش نحدث الحالة', 500)

  if (status === 'DELIVERED' && user.role === 'COURIER') {
    const { data: courier } = await supabase
      .from('couriers').select('id, total_deliveries').eq('user_id', user.userId).single()
    if (courier) {
      await supabase.from('couriers')
        .update({ total_deliveries: (courier.total_deliveries || 0) + 1 })
        .eq('id', courier.id)
    }
  }

  if (updated) {
    const msgs: Record<string, any> = {
      PICKED_UP: { title: '📦 تم استلام طلبك', message: `المندوب استلم طلبك ${updated.order_number}`, icon: '📦' },
      DELIVERED: { title: '🎉 تم التوصيل بنجاح', message: `طلبك ${updated.order_number} وصل!`, icon: '🎉' },
      CANCELLED: { title: '❌ تم إلغاء الطلب', message: `طلبك ${updated.order_number} تم إلغاؤه`, icon: '❌' },
    }
    const n = msgs[status]
    if (n) createNotification(supabase, updated.client_id, status === 'DELIVERED' ? 'success' : 'order', n.title, n.message, n.icon).catch(() => {})
  }

  return json(res, { success: true, message: 'تم تحديث الحالة' })
}
