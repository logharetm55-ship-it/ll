import { getAdminSupabase } from '../../_lib/supabase'
import { setCors, err, json, requireAuth } from '../../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()

  const adId = req.query.id as string
  const supabase = getAdminSupabase()

  if (req.method === 'GET') {
    // GET /api/admin/ads/:id/orders
    const { data, error } = await supabase
      .from('orders')
      .select('id, order_number, status, created_at, delivery_fee')
      .ilike('notes', `%adref_${adId}%`)
      .order('created_at', { ascending: false })
    if (error) return err(res, 'مقدرناش نجيب الأوردرات', 500)
    return json(res, { success: true, orders: data || [] })
  }

  const user = await requireAuth(req, res, ['ADMIN'])
  if (!user) return

  if (req.method === 'PUT' || req.method === 'PATCH') {
    const { title, description, imageUrl, category, isActive, offerPrice } = req.body || {}
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (title !== undefined) updates.title = title
    if (description !== undefined) updates.description = description
    if (imageUrl !== undefined) updates.image_url = imageUrl
    if (category !== undefined) updates.category = category
    if (isActive !== undefined) updates.is_active = isActive
    if (offerPrice !== undefined) updates.offer_price = offerPrice

    const { error } = await supabase.from('ad_offers').update(updates).eq('id', adId)
    if (error) return err(res, 'فشل التحديث', 500)
    return json(res, { success: true, message: 'تم تحديث الإعلان' })
  }

  if (req.method === 'DELETE') {
    const { error } = await supabase.from('ad_offers').delete().eq('id', adId)
    if (error) return err(res, 'فشل الحذف', 500)
    return json(res, { success: true, message: 'تم حذف الإعلان' })
  }

  return err(res, 'Method not allowed', 405)
}
