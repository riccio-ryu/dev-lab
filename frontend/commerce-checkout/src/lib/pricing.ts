import type { AmountBreakdown, CartLine, Coupon, PricingErrorCode } from './types'

// 규칙을 어긴 입력(쿠폰 최소 금액 미달, 포인트 초과 등)은 이 에러로 던진다.
// 서버는 code를 그대로 400 응답에 싣고, 화면은 code로 메시지를 고른다.
export class PricingError extends Error {
  readonly code: PricingErrorCode

  constructor(code: PricingErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'PricingError'
    this.code = code
  }
}

const FREE_SHIPPING_THRESHOLD = 50000
const SHIPPING_FEE = 3000
const MIN_PAYMENT = 100

// ✍️ Task 3에서 사용자가 구현한다. 화면(/checkout)과 서버(createOrder)가 같이 쓴다.
// 규칙: 상품 합계 → 쿠폰 할인 → 배송비(할인 후 50,000원 이상이면 0원) → 포인트 → 최종(최소 100원)
export function calculateTotal(
  lines: CartLine[],
  coupon: Coupon | null,
  point: number,
  ownedPoint: number,
): AmountBreakdown {
  // void lines, coupon, point, ownedPoint
  // throw new Error('TODO: ✍️ calculateTotal')
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0)

  let couponDiscount = 0
  if (coupon) {
    if (coupon.used) throw new PricingError('COUPON_USED')
    if (subtotal < coupon.minSubtotal) throw new PricingError('COUPON_MIN_NOT_MET')
    if (coupon.kind === 'fixed') {
      couponDiscount = coupon.value
    } else {
      couponDiscount = Math.floor((subtotal * coupon.value) / 100)
      if (coupon.maxDiscount !== null) {
        couponDiscount = Math.min(couponDiscount, coupon.maxDiscount)
      }
    }
  }

  const afterDiscount = subtotal - couponDiscount
  const shippingFee = afterDiscount >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE

  if (!Number.isInteger(point) || point < 0) throw new PricingError('POINT_INVALID')
  if (point > ownedPoint) throw new PricingError('POINT_EXCEEDS_OWNED')
  if (point > afterDiscount + shippingFee - MIN_PAYMENT) throw new PricingError('POINT_EXCEEDS_LIMIT')

  return {
    subtotal,
    couponDiscount,
    shippingFee,
    pointUsed: point,
    total: afterDiscount + shippingFee - point,
  }
}
