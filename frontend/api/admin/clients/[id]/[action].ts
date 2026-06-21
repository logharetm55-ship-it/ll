import { getAdminSupabase } from '../../../../_lib/supabase'
import { setCors, err, json, requireAuth } from '../../../../_lib/helpers'
import { createNotification } from '../../../../_lib/notifications'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['ADMIN'])
  if (!user) return

  const clientId = req.query.id as string
  const action = req.query.action as string

  const supabase = getAdminSupabase()

  if (action === 'ban') {
    await supabase.from('users')
      .update({ is_banned: true, updated_at: new Date().toISOString() })
      .eq('id', clientId)
    createNotification(supabase, clientId, 'client', '🚫 تم حظر حسابك',
      'تم حظر حسابك نهائياً بسبب مخالفة شروط الاستخدام.', '🚫').catch(() => {})
    return json(res, { success: true, message: 'تم حظر العميل' })
  }

  if (action === 'unban') {
    await supabase.from('users')
      .update({ is_banned: false, updated_at: new Date().toISOString() })
      .eq('id', clientId)
    return json(res, { success: true, message: 'تم رفع الحظر' })
  }

  return err(res, 'إجراء غير معروف', 400)
}
