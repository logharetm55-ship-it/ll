import { getAdminSupabase } from '../../_lib/supabase'
import { setCors, err, json, requireAuth } from '../../_lib/helpers'
import { createNotification } from '../../_lib/notifications'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['COURIER'])
  if (!user) return

  const orderId = req.query.id as string
  if (!orderId) return err(res, 'معرّف أوردر غير صحيح', 400)

  const supabase = getAdminSupabase()

  const { data: courier } = await supabase
    .from('couriers').select('id, status').eq('user_id', user.userId).single()
  if (!courier) return err(res, 'بروفايل المندوب مش موجود', 400)
  if (courier.status !== 'APPROVED') return err(res, 'حسابك لسه تحت المراجعة', 403)

  const { data: activeOrder } = await supabase
    .from('orders').select('id, order_number')
    .eq('courier_id', courier.id)
    .in('status', ['ACCEPTED', 'PICKED_UP'])
    .limit(1).maybeSingle()

  if (activeOrder) {
    return json(res, {
      success: false,
      error: `عندك أوردر شغّال (${(activeOrder as any).order_number}) — سلّمه الأول`,
    }, 409)
  }

  const { data: currentOrder } = await supabase
    .from('orders').select('status').eq('id', orderId).single()
  if (!currentOrder || currentOrder.status !== 'PENDING')
    return json(res, { success: false, error: 'الأوردر مش متاح للحجز' }, 409)

  const { error: updateErr } = await supabase
    .from('orders')
    .update({
      courier_id: courier.id, status: 'ACCEPTED',
      accepted_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    })
    .eq('id', orderId)
    .eq('status', 'PENDING')

  if (updateErr) return err(res, 'خطأ في قبول الأوردر', 500)

  const { data: accepted } = await supabase
    .from('orders').select('client_id, order_number, couriers(name)').eq('id', orderId).single()
  if (accepted) {
    const courierName = (accepted.couriers as any)?.name || 'المندوب'
    createNotification(supabase, accepted.client_id, 'success',
      `🛵 ${courierName} في طريقه إليك`,
      `طلبك ${accepted.order_number} تم قبوله وسيصلك قريباً`, '🛵'
    ).catch(() => {})
  }

  return json(res, { success: true, message: 'تم قبول الأوردر بنجاح!', orderId })
}
