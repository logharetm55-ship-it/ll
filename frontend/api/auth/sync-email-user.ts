import { getAdminSupabase } from '../_lib/supabase'
import { signJWT } from '../_lib/auth'
import { setCors, err, json } from '../_lib/helpers'
import { createNotification } from '../_lib/notifications'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const authHeader = req.headers['authorization'] || ''
  if (!authHeader.startsWith('Bearer ')) return err(res, 'توكن مش موجود', 401)
  const accessToken = authHeader.split(' ')[1]

  const supabase = getAdminSupabase()
  const { data: { user: authUser }, error: authErr } = await supabase.auth.getUser(accessToken)
  if (authErr || !authUser) return err(res, 'التوكن غلط أو منتهي', 401)

  const email = authUser.email || ''
  const uid = authUser.id
  const meta = (authUser.user_metadata || {}) as Record<string, string>

  const { data: existing } = await supabase
    .from('users')
    .select('id, name, role, address, phone, email, onboarded')
    .eq('clerk_id', uid)
    .maybeSingle()

  let userData: Record<string, unknown>

  if (existing) {
    userData = existing
    supabase.from('users')
      .update({ last_seen_at: new Date().toISOString() })
      .eq('id', existing.id).then(() => {}).catch(() => {})
  } else {
    const role = meta.role || 'CLIENT'
    const name = meta.name || `مستخدم_${email.split('@')[0]}`
    const address = meta.address || null
    const userId = crypto.randomUUID()
    const now = new Date().toISOString()

    const { data: newUser, error: insertErr } = await supabase
      .from('users')
      .insert({
        id: userId, clerk_id: uid, email, phone: null,
        name, role, address, onboarded: true, created_at: now, updated_at: now,
      })
      .select('id, name, role, address, phone, email, onboarded')
      .single()

    if (insertErr || !newUser) {
      console.error('sync-email-user insert:', insertErr)
      return err(res, 'فشل إنشاء الحساب، جرب تاني', 500)
    }
    userData = newUser

    if (role === 'COURIER') {
      const courierNow = new Date().toISOString()
      await supabase.from('couriers').insert({
        id: crypto.randomUUID(), user_id: newUser.id, name,
        phone: '', status: 'PENDING_REVIEW', address: '',
        id_front_image_url: '', id_back_image_url: '',
        created_at: courierNow, updated_at: courierNow,
      }).catch(() => {})

      const { data: admins } = await supabase.from('users').select('id').eq('role', 'ADMIN')
      if (admins?.length) {
        await Promise.all(admins.map(a =>
          createNotification(supabase, a.id, 'courier',
            '🛵 مندوب جديد ينتظر الموافقة',
            `${name} (${email}) سجّل وعايز موافقتك`, '⏳')
        ))
      }
    }
  }

  let courierData = null
  if (userData.role === 'COURIER') {
    const { data: c } = await supabase
      .from('couriers').select('id, status').eq('user_id', userData.id).single()
    courierData = c
  }

  const token = await signJWT({
    userId: userData.id,
    email: userData.email,
    role: userData.role,
  })

  return json(res, {
    success: true, token,
    user: {
      id: userData.id, email: userData.email, phone: userData.phone,
      name: userData.name, role: userData.role, address: userData.address,
      onboarded: userData.onboarded,
      courierStatus: courierData?.status || null,
      courierId: courierData?.id || null,
    },
  })
}
