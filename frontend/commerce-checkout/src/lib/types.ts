export type ProductId = 'tshirt' | 'jeans' | 'socks'
export type Product = { id: ProductId; name: string; price: number }
export type CartLine = { productId: ProductId; name: string; price: number; quantity: number }

export type CouponCode = 'FIX5000' | 'RATE10'
export type Coupon = {
  code: CouponCode
  kind: 'fixed' | 'rate'
  value: number // fixed: 원, rate: %
  minSubtotal: number
  maxDiscount: number | null
  used: boolean
}

export type AmountBreakdown = {
  subtotal: number
  couponDiscount: number
  shippingFee: number
  pointUsed: number
  total: number
}

export type OrderStatus = 'READY' | 'PAID' | 'FAILED'
export type Order = {
  orderId: string
  orderName: string
  status: OrderStatus
  breakdown: AmountBreakdown
  couponCode: CouponCode | null
  approvedAt: string | null
}

// 서버 함수가 돌려주는 값. Route Handler가 그대로 HTTP 응답으로 바꾼다
export type ApiResult = { status: number; body: unknown }

export type PricingErrorCode =
  | 'COUPON_MIN_NOT_MET'
  | 'COUPON_USED'
  | 'POINT_INVALID'
  | 'POINT_EXCEEDS_OWNED'
  | 'POINT_EXCEEDS_LIMIT'
