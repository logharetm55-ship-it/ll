import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res)
  if (!user) return

  const supabase = getAdminSupabase()
  const { data, error } = await supabase
    .from('users')
    .select('id, name, phone, email, role, address, onboarded, avatar_url, created_at')
    .eq('id', user.userId)
    .single()

  if (error || !data) return err(res, 'اليوزر مش موجود', 404)

  let courierData = null
  if (data.role === 'COURIER') {
    const { data: c } = await supabase
      .from('couriers').select('id, status, rating, total_deliveries').eq('user_id', data.id).single()
    courierData = c
  }

  supabase.from('users').update({ last_seen_at: new Date().toISOString() }).eq('id', user.userId).catch(() => {})

  return json(res, {
    success: true,
    user: {
      ...data,
      courierStatus: courierData?.status || null,
      courierId: courierData?.id || null,
      courierRating: courierData?.rating || null,
    },
  })
}
