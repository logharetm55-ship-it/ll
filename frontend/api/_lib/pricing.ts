export type Coordinates = { lat: number; lng: number }
export type PricingZone = {
  zone: string
  price_per_km: number
  minimum_fee: number
  maximum_fee?: number | null
  price_per_shop?: number | null
  base_fee_shopping?: number | null
}

export function calculateDistance(from: Coordinates, to: Coordinates): number {
  const R = 6371
  const dLat = (to.lat - from.lat) * Math.PI / 180
  const dLng = (to.lng - from.lng) * Math.PI / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(from.lat * Math.PI / 180) * Math.cos(to.lat * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100
}

export function calculateDeliveryFee(distanceKm: number, p: PricingZone) {
  const calc = distanceKm * p.price_per_km
  let fee = Math.max(calc, p.minimum_fee)
  if (p.maximum_fee) fee = Math.min(fee, p.maximum_fee)
  return {
    distanceKm, zone: p.zone, finalFee: Math.ceil(fee),
    breakdown: `${distanceKm} كم × ${p.price_per_km} = ${Math.round(calc)} (أدنى: ${p.minimum_fee})`,
  }
}

export function calculateShoppingFee(numShops: number, p: PricingZone) {
  const base = p.base_fee_shopping ?? p.minimum_fee
  const perShop = p.price_per_shop ?? 5
  const shops = Math.max(1, Math.min(numShops, 4))
  const fee = Math.ceil(base + (shops - 1) * perShop)
  return {
    numShops: shops, zone: p.zone, finalFee: fee,
    breakdown: `${base} أساسي + ${shops - 1} × ${perShop} = ${fee}`,
  }
}

export function detectZone(coords: Coordinates): string {
  if (coords.lat >= 29.9 && coords.lat <= 30.1 && coords.lng >= 30.8 && coords.lng <= 31.1)
    return 'الجيزة'
  if (coords.lat >= 29.7 && coords.lat <= 30.3 && coords.lng >= 31.0 && coords.lng <= 31.6)
    return 'القاهرة'
  return 'default'
}
