import { getAdminSupabase } from '../../_lib/supabase'
import { setCors, err, json, requireAuth } from '../../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['CLIENT'])
  if (!user) return

  const orderId = req.query.id as string
  const { rating, comment } = req.body || {}
  if (!rating || rating < 1 || rating > 5) return err(res, 'التقييم لازم بين 1 و 5', 400)

  const supabase = getAdminSupabase()

  const { data: order } = await supabase
    .from('orders').select('courier_id, status, client_id').eq('id', orderId).single()
  if (!order) return err(res, 'الأوردر مش موجود', 404)
  if (order.client_id !== user.userId) return err(res, 'مش بتاعك', 403)
  if (order.status !== 'DELIVERED') return err(res, 'لازم يكون متسلّم الأوردر الأول', 400)

  await supabase.from('orders')
    .update({ rating, rating_comment: comment || null, updated_at: new Date().toISOString() })
    .eq('id', orderId)

  if (order.courier_id) {
    const { data: ratings } = await supabase
      .from('orders').select('rating')
      .eq('courier_id', order.courier_id).not('rating', 'is', null)
    if (ratings?.length) {
      const avg = ratings.reduce((s: number, r: any) => s + (r.rating || 0), 0) / ratings.length
      await supabase.from('couriers')
        .update({ rating: Math.round(avg * 10) / 10 })
        .eq('id', order.courier_id)
    }
  }

  return json(res, { success: true, message: 'شكراً على التقييم!' })
}
