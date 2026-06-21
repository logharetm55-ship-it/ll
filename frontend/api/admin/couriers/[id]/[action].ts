import { getAdminSupabase } from '../../../../_lib/supabase'
import { setCors, err, json, requireAuth } from '../../../../_lib/helpers'
import { createNotification } from '../../../../_lib/notifications'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()

  const user = await requireAuth(req, res, ['ADMIN'])
  if (!user) return

  const courierId = req.query.id as string
  const action = req.query.action as string
  const supabase = getAdminSupabase()

  if ((req.method === 'PATCH' || req.method === 'POST') && action === 'approve') {
    const { status, clearImages } = req.body || {}
    const validStatuses = ['APPROVED', 'REJECTED', 'SUSPENDED', 'PENDING_REVIEW']
    if (!validStatuses.includes(status)) return err(res, 'حالة غير صحيحة', 400)

    const dbUpdate: Record<string, unknown> = { status, updated_at: new Date().toISOString() }
    if (clearImages) { dbUpdate.id_front_image_url = null; dbUpdate.id_back_image_url = null }

    const { data: updated, error } = await supabase
      .from('couriers').update(dbUpdate).eq('id', courierId)
      .select('user_id, name').single()
    if (error) return err(res, 'مقدرناش نحدث الحالة', 500)

    if (updated?.user_id) {
      const msgs: Record<string, any> = {
        APPROVED: { title: '🎉 تمت الموافقة على حسابك', message: 'مبروك! يمكنك الآن قبول الطلبات', icon: '✅' },
        REJECTED: { title: '❌ تم رفض حسابك', message: 'تم رفض طلب انضمامك — تواصل معنا', icon: '❌' },
        SUSPENDED: { title: '⏸️ تم إيقاف حسابك', message: 'تم إيقاف حسابك مؤقتاً', icon: '⚠️' },
        PENDING_REVIEW: clearImages ? { title: '📋 يرجى إعادة رفع صور البطاقة', message: 'الصور غير واضحة — يرجى رفعها مجدداً', icon: '🔄' } : null,
      }
      const notif = msgs[status]
      if (notif) createNotification(supabase, updated.user_id, 'courier', notif.title, notif.message, notif.icon).catch(() => {})
    }

    const msgMap: Record<string, string> = {
      APPROVED: 'تم الموافقة على المندوب', REJECTED: 'تم رفض المندوب',
      SUSPENDED: 'تم إيقاف المندوب', PENDING_REVIEW: 'تم طلب إعادة إرسال البيانات',
    }
    return json(res, { success: true, message: msgMap[status] || 'تم التحديث' })
  }

  if (req.method === 'POST' && action === 'ban') {
    const { data: courier } = await supabase.from('couriers').select('user_id').eq('id', courierId).single()
    if (!courier?.user_id) return err(res, 'المندوب مش موجود', 404)
    await supabase.from('couriers').update({ status: 'SUSPENDED', updated_at: new Date().toISOString() }).eq('id', courierId)
    await supabase.from('users').update({ is_banned: true, updated_at: new Date().toISOString() }).eq('id', courier.user_id)
    createNotification(supabase, courier.user_id, 'courier', '🚫 تم حظر حسابك', 'تم حظر حسابك نهائياً', '🚫').catch(() => {})
    return json(res, { success: true, message: 'تم حظر المندوب' })
  }

  if (req.method === 'POST' && action === 'unban') {
    const { data: courier } = await supabase.from('couriers').select('user_id').eq('id', courierId).single()
    if (!courier?.user_id) return err(res, 'المندوب مش موجود', 404)
    await supabase.from('users').update({ is_banned: false, updated_at: new Date().toISOString() }).eq('id', courier.user_id)
    await supabase.from('couriers').update({ status: 'PENDING_REVIEW', updated_at: new Date().toISOString() }).eq('id', courierId)
    return json(res, { success: true, message: 'تم رفع الحظر' })
  }

  return err(res, 'إجراء غير معروف', 400)
}
