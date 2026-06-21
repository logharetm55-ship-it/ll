import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['ADMIN'])
  if (!user) return

  const supabase = getAdminSupabase()

  const [ordersRes, couriersRes, adsRes, revenueRes, clientsRes] = await Promise.all([
    supabase.from('orders').select('status'),
    supabase.from('couriers').select('status'),
    supabase.from('ad_offers').select('is_active, click_count'),
    supabase.from('orders').select('delivery_fee').eq('status', 'DELIVERED'),
    supabase.from('users').select('role, last_seen_at').eq('role', 'CLIENT'),
  ])

  const orders = ordersRes.data || []
  const couriers = couriersRes.data || []
  const ads = adsRes.data || []
  const revenue = revenueRes.data || []
  const clients = clientsRes.data || []

  const fifteenAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString()
  const totalRevenue = revenue.reduce((s: number, o: any) => s + (o.delivery_fee || 0), 0)
  const activeClients = clients.filter((u: any) => u.last_seen_at && u.last_seen_at > fifteenAgo).length

  return json(res, {
    success: true,
    stats: {
      orders: {
        total: orders.length,
        pending: orders.filter((o: any) => o.status === 'PENDING').length,
        accepted: orders.filter((o: any) => o.status === 'ACCEPTED').length,
        delivered: orders.filter((o: any) => o.status === 'DELIVERED').length,
        cancelled: orders.filter((o: any) => o.status === 'CANCELLED').length,
      },
      couriers: {
        total: couriers.length,
        approved: couriers.filter((c: any) => c.status === 'APPROVED').length,
        pending: couriers.filter((c: any) => c.status === 'PENDING_REVIEW').length,
        suspended: couriers.filter((c: any) => c.status === 'SUSPENDED').length,
      },
      clients: { total: clients.length, activeNow: activeClients },
      ads: {
        total: ads.length,
        active: ads.filter((a: any) => a.is_active).length,
        totalClicks: ads.reduce((s: number, a: any) => s + (a.click_count || 0), 0),
      },
      revenue: { total: Math.round(totalRevenue * 100) / 100, currency: 'EGP' },
    },
  })
}
