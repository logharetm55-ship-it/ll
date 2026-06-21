import { verifyJWT } from './auth'
import { getAdminSupabase } from './supabase'

export type Req = any
export type Res = any

export function setCors(res: Res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
}

export function json(res: Res, data: unknown, status = 200) {
  res.status(status).json(data)
}

export function err(res: Res, message: string, status = 400) {
  res.status(status).json({ error: message })
}

export async function getAuthUser(
  req: Req
): Promise<{ userId: string; role: string; phone?: string | null } | null> {
  const authHeader = req.headers['authorization'] || ''
  if (!authHeader.startsWith('Bearer ')) return null
  const token = authHeader.split(' ')[1]

  // Try custom JWT first
  const payload = await verifyJWT(token)
  if (payload?.userId) {
    return {
      userId: payload.userId as string,
      role: payload.role as string,
      phone: payload.phone as string | null,
    }
  }

  // Try Supabase access token
  try {
    const supabase = getAdminSupabase()
    const { data: { user } } = await supabase.auth.getUser(token)
    if (!user) return null

    const { data: dbUser } = await supabase
      .from('users')
      .select('id, role, phone')
      .eq('clerk_id', user.id)
      .maybeSingle()

    if (dbUser) {
      return { userId: dbUser.id, role: dbUser.role, phone: dbUser.phone }
    }
  } catch { /* ignore */ }

  return null
}

export async function requireAuth(
  req: Req, res: Res,
  allowedRoles?: string[]
): Promise<{ userId: string; role: string; phone?: string | null } | null> {
  const user = await getAuthUser(req)
  if (!user) {
    err(res, 'مش مسجل دخول', 401)
    return null
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    err(res, 'مش مسموح ليك', 403)
    return null
  }
  return user
}
