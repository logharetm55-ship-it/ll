import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['COURIER', 'CLIENT'])
  if (!user) return

  const { name, address, idFrontImageUrl, idBackImageUrl } = req.body || {}
  if (!name || !address || !idFrontImageUrl || !idBackImageUrl)
    return err(res, 'بيانات ناقصة', 400)

  const supabase = getAdminSupabase()

  const { error: cErr } = await supabase.from('couriers')
    .update({
      name, address,
      id_front_image_url: idFrontImageUrl,
      id_back_image_url: idBackImageUrl,
      status: 'PENDING_REVIEW',
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', user.userId)

  if (cErr) {
    // courier record might not exist, try to insert
    await supabase.from('couriers').insert({
      id: crypto.randomUUID(),
      user_id: user.userId, name, address,
      phone: user.phone || '',
      id_front_image_url: idFrontImageUrl,
      id_back_image_url: idBackImageUrl,
      status: 'PENDING_REVIEW',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).catch(() => {})
  }

  await supabase.from('users')
    .update({ name, address, role: 'COURIER', updated_at: new Date().toISOString() })
    .eq('id', user.userId)

  return json(res, { success: true, message: 'تم تحديث البيانات وهيتراجع الأدمن' })
}
