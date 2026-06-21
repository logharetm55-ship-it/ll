import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()

  const user = await requireAuth(req, res, ['ADMIN'])
  if (!user) return

  const supabase = getAdminSupabase()

  if (req.method === 'GET') {
    const { data, error } = await supabase.from('admin_pricing').select('*').order('zone')
    if (error) return err(res, 'مقدرناش نجيب الأسعار', 500)
    return json(res, { success: true, pricing: data || [] })
  }

  if (req.method === 'POST' || req.method === 'PUT') {
    const body = req.body || {}
    const { zone, pricePerKm, minimumFee, maximumFee, pricePerShop, baseFeeShoppping, isActive } = body
    if (!zone || !pricePerKm || !minimumFee) return err(res, 'بيانات ناقصة', 400)

    const now = new Date().toISOString()
    const data = {
      zone, price_per_km: pricePerKm, minimum_fee: minimumFee,
      maximum_fee: maximumFee || null, price_per_shop: pricePerShop || null,
      base_fee_shopping: baseFeeShoppping || null, is_active: isActive !== false,
      updated_at: now,
    }

    const { data: existing } = await supabase.from('admin_pricing').select('id').eq('zone', zone).maybeSingle()
    if (existing) {
      const { error } = await supabase.from('admin_pricing').update(data).eq('zone', zone)
      if (error) return err(res, 'فشل التحديث', 500)
      return json(res, { success: true, message: 'تم تحديث الأسعار' })
    }

    const { error } = await supabase.from('admin_pricing').insert({ ...data, id: crypto.randomUUID(), created_at: now })
    if (error) return err(res, 'فشل الإنشاء', 500)
    return json(res, { success: true, message: 'تم إنشاء التسعيرة' })
  }

  return err(res, 'Method not allowed', 405)
}
