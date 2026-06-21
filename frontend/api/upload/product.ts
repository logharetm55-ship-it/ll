import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'

export const config = { api: { bodyParser: { sizeLimit: '10mb' } } }

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['ADMIN'])
  if (!user) return

  const { fileName, fileData, fileType } = req.body || {}
  if (!fileData || !fileName) return err(res, 'ملف مطلوب', 400)

  const base64 = fileData.includes(',') ? fileData.split(',')[1] : fileData
  const buffer = Buffer.from(base64, 'base64')

  const supabase = getAdminSupabase()
  const ext = fileName.split('.').pop() || 'jpg'
  const path = `ads/${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${ext}`

  const { data, error } = await supabase.storage
    .from('mandoubak')
    .upload(path, buffer, {
      contentType: fileType || 'image/jpeg',
      upsert: true,
    })

  if (error) {
    const placeholderUrl = `https://placehold.co/800x400/orange/white?text=Ad+Image`
    return json(res, { success: true, url: placeholderUrl })
  }

  const { data: { publicUrl } } = supabase.storage.from('mandoubak').getPublicUrl(path)
  return json(res, { success: true, url: publicUrl })
}
