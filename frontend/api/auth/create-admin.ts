import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const { secret, email } = req.body || {}
  const adminSecret = process.env.ADMIN_SECRET || 'mandoubak-admin-2024'
  if (secret !== adminSecret) return err(res, 'السر غلط', 403)
  if (!email) return err(res, 'الإيميل مطلوب', 400)

  const supabase = getAdminSupabase()

  const { data: existing } = await supabase
    .from('users').select('id, role').eq('email', email).maybeSingle()

  if (existing) {
    const { error } = await supabase
      .from('users')
      .update({ role: 'ADMIN', updated_at: new Date().toISOString() })
      .eq('id', existing.id)
    if (error) return err(res, 'فشل التحديث', 500)
    return json(res, { success: true, message: 'تم ترقية الحساب لأدمن' })
  }

  return err(res, 'الحساب مش موجود — سجّل أول', 404)
}
