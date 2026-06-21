import { getAdminSupabase } from '../_lib/supabase'
import { signJWT } from '../_lib/auth'
import { setCors, err, json } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const { phone, otp } = req.body || {}
  if (!phone || !otp) return err(res, 'بيانات غير صحيحة', 400)

  const supabase = getAdminSupabase()

  const { data: stored } = await supabase
    .from('otp_store').select('otp, expires_at').eq('phone', phone).maybeSingle()

  if (!stored) return err(res, 'الكود انتهت صلاحيته — اطلب كود جديد', 400)
  if (new Date(stored.expires_at) < new Date()) return err(res, 'الكود انتهت صلاحيته', 400)
  if (stored.otp !== otp) return err(res, 'الكود غلط، جرب تاني', 400)

  await supabase.from('otp_store').delete().eq('phone', phone).catch(() => {})

  const { data: userData } = await supabase
    .from('users')
    .select('id, phone, name, role, address, onboarded')
    .eq('phone', phone)
    .single()

  if (!userData) return err(res, 'الحساب مش موجود', 404)

  let courierData = null
  if (userData.role === 'COURIER') {
    const { data: c } = await supabase
      .from('couriers').select('id, status').eq('user_id', userData.id).single()
    courierData = c
  }

  const token = await signJWT({ userId: userData.id, phone: userData.phone, role: userData.role })

  return json(res, {
    success: true, token,
    user: {
      id: userData.id, phone: userData.phone, name: userData.name, role: userData.role,
      address: userData.address || null, onboarded: userData.onboarded,
      courierStatus: courierData?.status || null, courierId: courierData?.id || null,
    },
  })
}
