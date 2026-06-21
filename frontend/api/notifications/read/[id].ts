import { getAdminSupabase } from '../../../_lib/supabase'
import { setCors, err, json, requireAuth } from '../../../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res)
  if (!user) return

  const notifId = req.query.id as string
  const supabase = getAdminSupabase()

  await supabase.from('notifications')
    .update({ is_read: true })
    .eq('id', notifId)
    .eq('user_id', user.userId)
    .catch(() => {})

  return json(res, { success: true })
}
