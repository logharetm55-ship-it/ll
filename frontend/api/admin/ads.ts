import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()

  const supabase = getAdminSupabase()

  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('ad_offers')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) return err(res, 'مقدرناش نجيب الإعلانات', 500)
    return json(res, { success: true, ads: data || [] })
  }

  const user = await requireAuth(req, res, ['ADMIN'])
  if (!user) return

  if (req.method === 'POST') {
    const { title, description, imageUrl, category, isActive, offerPrice } = req.body || {}
    if (!title) return err(res, 'العنوان مطلوب', 400)
    const now = new Date().toISOString()
    const { data, error } = await supabase.from('ad_offers').insert({
      id: crypto.randomUUID(), title, description: description || null,
      image_url: imageUrl || null, category: category || null,
      is_active: isActive !== false, offer_price: offerPrice || null,
      click_count: 0, created_at: now, updated_at: now,
    }).select().single()
    if (error) return err(res, 'فشل إنشاء الإعلان', 500)
    return json(res, { success: true, ad: data }, 201)
  }

  return err(res, 'Method not allowed', 405)
}
