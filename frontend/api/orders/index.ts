import { getAdminSupabase } from '../_lib/supabase'
import { setCors, err, json, requireAuth } from '../_lib/helpers'
import { createNotification } from '../_lib/notifications'
import { calculateDistance, calculateDeliveryFee, calculateShoppingFee, detectZone } from '../_lib/pricing'

export default async function handler(req: any, res: any) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return err(res, 'Method not allowed', 405)

  const user = await requireAuth(req, res, ['CLIENT', 'ADMIN'])
  if (!user) return

  const body = req.body || {}
  const { type, pickupLat, pickupLng, notes, adId } = body

  if (!type || !['SHOPPING', 'DELIVERY'].includes(type))
    return err(res, 'نوع الأوردر غلط', 400)
  if (typeof pickupLat !== 'number' || typeof pickupLng !== 'number')
    return err(res, 'إحداثيات الاستلام مطلوبة', 400)

  const supabase = getAdminSupabase()
  const zone = detectZone({ lat: pickupLat, lng: pickupLng })

  const { data: pricing } = await supabase
    .from('admin_pricing')
    .select('*')
    .eq('zone', zone)
    .eq('is_active', true)
    .maybeSingle()

  // Use default pricing if zone pricing not configured
  const pricingData = pricing || {
    zone: 'default',
    price_per_km: 5,
    minimum_fee: 20,
    maximum_fee: 200,
    price_per_shop: 10,
    base_fee_shopping: 30,
  }

  const orderId = crypto.randomUUID()
  const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`
  const now = new Date().toISOString()

  let orderData: Record<string, unknown>
  let orderItems: any[] = []

  if (type === 'SHOPPING') {
    const { shops, clientAddress } = body
    if (!Array.isArray(shops) || shops.length === 0) return err(res, 'المنتجات مطلوبة', 400)
    const numShops = shops.length
    const priceResult = calculateShoppingFee(numShops, pricingData)
    const notesWithAd = [notes, adId ? `adref_${adId}` : ''].filter(Boolean).join(' ') || null

    if (adId) {
      supabase.from('ad_offers').select('click_count').eq('id', adId).single().then(({ data: ad }) => {
        if (ad) supabase.from('ad_offers').update({ click_count: (ad.click_count || 0) + 1 }).eq('id', adId).then(() => {})
      })
    }

    orderData = {
      id: orderId, order_number: orderNumber, client_id: user.userId,
      type: 'SHOPPING', status: 'PENDING',
      pickup_lat: pickupLat, pickup_lng: pickupLng,
      delivery_lat: pickupLat, delivery_lng: pickupLng,
      pickup_details: clientAddress || `عميل يطلب من ${numShops} محل`,
      delivery_details: clientAddress || '',
      distance_km: 0, delivery_fee: priceResult.finalFee,
      notes: notesWithAd, num_shops: numShops,
      created_at: now, updated_at: now,
    }

    for (const shop of shops) {
      for (const item of (shop.items || [])) {
        orderItems.push({
          id: crypto.randomUUID(), order_id: orderId,
          name: item.name, quantity: item.quantity || 1,
          price: item.price, shop_name: shop.shopName,
          shop_address: shop.shopAddress,
        })
      }
    }
  } else {
    const { pickupAddress, pickupPhone, deliveryAddress, deliveryPhone, deliveryLat, deliveryLng } = body
    if (!pickupAddress || !deliveryAddress) return err(res, 'العناوين مطلوبة', 400)
    const dLat = typeof deliveryLat === 'number' ? deliveryLat : pickupLat
    const dLng = typeof deliveryLng === 'number' ? deliveryLng : pickupLng
    const distanceKm = calculateDistance({ lat: pickupLat, lng: pickupLng }, { lat: dLat, lng: dLng })
    const priceResult = calculateDeliveryFee(distanceKm, pricingData)

    orderData = {
      id: orderId, order_number: orderNumber, client_id: user.userId,
      type: 'DELIVERY', status: 'PENDING',
      pickup_lat: pickupLat, pickup_lng: pickupLng,
      delivery_lat: dLat, delivery_lng: dLng,
      pickup_details: `${pickupAddress}${pickupPhone ? ' | تليفون: ' + pickupPhone : ''}`,
      delivery_details: `${deliveryAddress}${deliveryPhone ? ' | تليفون: ' + deliveryPhone : ''}`,
      recipient_phone: deliveryPhone || null,
      distance_km: distanceKm, delivery_fee: priceResult.finalFee,
      notes: notes || null, num_shops: 0,
      created_at: now, updated_at: now,
    }
  }

  let { data: order, error: orderErr } = await supabase
    .from('orders').insert(orderData).select().single()

  if (orderErr?.message?.includes('column')) {
    const fb = { ...orderData }
    delete fb.num_shops; delete fb.recipient_phone
    const r2 = await supabase.from('orders').insert(fb).select().single()
    order = r2.data; orderErr = r2.error
  }

  if (orderErr || !order) {
    console.error('Order create error:', orderErr)
    return err(res, 'مقدرناش ننشئ الأوردر', 500)
  }

  if (orderItems.length > 0) {
    const { error: itemErr } = await supabase.from('order_items').insert(orderItems)
    if (itemErr) {
      await supabase.from('orders').delete().eq('id', orderId)
      return err(res, 'مقدرناش نحفظ المنتجات', 500)
    }
  }

  createNotification(supabase, user.userId, 'order',
    '✅ تم استلام طلبك',
    `طلبك ${orderNumber} قيد الانتظار — سيتولاه أقرب مندوب قريباً`, '📦'
  ).catch(() => {})

  ;(async () => {
    const { data: couriers } = await supabase.from('couriers').select('user_id').eq('status', 'APPROVED')
    if (couriers?.length) {
      await Promise.all(couriers.map(c =>
        createNotification(supabase, c.user_id, 'order',
          '🛵 أوردر جديد — احجزه الأول!',
          `طلب ${orderNumber} متاح دلوقتي — كن أول من يقبله`, '🔔')
      ))
    }
  })().catch(() => {})

  return json(res, { success: true, order, message: 'تم تسجيل الطلب بنجاح!' }, 201)
}
