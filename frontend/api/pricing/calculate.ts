import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json } from '../_lib/helpers'
import { calculateDistance, calculateDeliveryFee, calculateShoppingFee, detectZone } from '../_lib/pricing'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') return err(res, 'Method not allowed', 405)

  const { pickupLat, pickupLng, deliveryLat, deliveryLng, numShops, type } = req.query

  const pLat = parseFloat(pickupLat)
  const pLng = parseFloat(pickupLng)
  if (isNaN(pLat) || isNaN(pLng)) return err(res, 'إحداثيات الاستلام مطلوبة', 400)

  const supabase = getAdminSupabase()
  const zone = detectZone({ lat: pLat, lng: pLng })

  const { data: pricing } = await supabase
    .from('admin_pricing').select('*').eq('zone', zone).eq('is_active', true).maybeSingle()

  const p = pricing || {
    zone: 'default', price_per_km: 5, minimum_fee: 20,
    maximum_fee: 200, price_per_shop: 10, base_fee_shopping: 30,
  }

  if (type === 'SHOPPING') {
    const shops = parseInt(numShops) || 1
    const result = calculateShoppingFee(shops, p)
    return json(res, { success: true, estimate: { ...result, deliveryFee: result.finalFee } })
  }

  const dLat = parseFloat(deliveryLat)
  const dLng = parseFloat(deliveryLng)
  if (isNaN(dLat) || isNaN(dLng)) {
    const result = calculateShoppingFee(1, p)
    return json(res, { success: true, estimate: { ...result, deliveryFee: result.finalFee } })
  }

  const distanceKm = calculateDistance({ lat: pLat, lng: pLng }, { lat: dLat, lng: dLng })
  const result = calculateDeliveryFee(distanceKm, p)
  return json(res, { success: true, estimate: { ...result, deliveryFee: result.finalFee } })
}
