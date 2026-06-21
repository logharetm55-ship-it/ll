import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const { phone, purpose = 'register' } = req.body || {}
  if (!phone || !/^01[0-9]{9}$/.test(phone)) return err(res, 'رقم التليفون غلط', 400)

  const supabase = getAdminSupabase()

  const { data: existing } = await supabase.from('users').select('id').eq('phone', phone).maybeSingle()

  if (purpose === 'register' && existing) return err(res, 'رقم التليفون ده مسجل قبل كده — سجل دخول', 409)
  if (purpose === 'login' && !existing) return err(res, 'الرقم ده مش مسجل — سجّل حساب جديد أول', 404)

  const otp = Math.floor(100000 + Math.random() * 900000).toString()
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()

  // Store OTP in DB (best effort)
  await supabase.from('otp_store').upsert({
    phone, otp, expires_at: expiresAt, created_at: new Date().toISOString(),
  }).catch(() => {})

  console.log(`[OTP] ${phone} → ${otp}`)

  return json(res, {
    success: true,
    message: `📋 تم إنشاء الكود — شوف الـ server logs`,
    smsSent: false,
    devOtp: process.env.NODE_ENV !== 'production' ? otp : undefined,
  })
}
