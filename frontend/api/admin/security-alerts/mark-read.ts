import { getAdminSupabase } from '../../_lib/supabase'
import { setCors, err, json, requireAuth } from '../../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['ADMIN'])
  if (!user) return

  const supabase = getAdminSupabase()
  await supabase.from('security_alerts').update({ is_read: true }).eq('is_read', false)
  return json(res, { success: true })
}
