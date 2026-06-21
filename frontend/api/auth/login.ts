import { getAdminSupabase } from '../_lib/supabase'
import { verifyPassword, signJWT } from '../_lib/auth'
import { setCors, err, json } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const { phone, password } = req.body || {}
  if (!phone || !password) return err(res, 'الرقم والباسورد مطلوبان', 400)
  if (!/^01[0-9]{9}$/.test(phone)) return err(res, 'رقم التليفون غلط', 400)

  const supabase = getAdminSupabase()

  const { data: userData, error: fetchErr } = await supabase
    .from('users')
    .select('id, phone, name, role, address, password_hash, avatar_url, onboarded')
    .eq('phone', phone)
    .maybeSingle()

  if (fetchErr || !userData) return err(res, 'الرقم أو الباسورد غلط', 401)

  let passwordHash = userData.password_hash as string | null
  let address = userData.address as string | null

  if (!passwordHash && userData.avatar_url) {
    const av = String(userData.avatar_url)
    if (av.startsWith('__mndwbk__:')) {
      try {
        const j = JSON.parse(av.replace('__mndwbk__:', ''))
        passwordHash = j.ph || null
        address = j.addr || null
      } catch { /* ignore */ }
    }
  }

  if (!passwordHash) return err(res, 'الحساب ده مش عنده باسورد — سجّل حساب جديد', 401)

  const valid = await verifyPassword(String(password), passwordHash)
  if (!valid) return err(res, 'الرقم أو الباسورد غلط', 401)

  supabase.from('users').update({ last_seen_at: new Date().toISOString() })
    .eq('id', userData.id).then(() => {}).catch(() => {})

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
      address: address || userData.address || null, onboarded: userData.onboarded,
      courierStatus: courierData?.status || null, courierId: courierData?.id || null,
    },
  })
}
