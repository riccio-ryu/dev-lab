import type { AmountBreakdown, ApiResult, CartLine, CouponCode, Order, Coupon } from '@/lib/types'
import { fail } from './errors'
import type { Store } from './store'
import { cartLines } from './cart'
import { calculateTotal, PricingError } from '@/lib/pricing'

export type CreateOrderInput = { couponCode: CouponCode | null; point: number; expectedTotal: number }
export type AuthorizeInput = { orderId: string; amount: number; result: 'success' | 'insufficient_balance' }
export type ConfirmInput = { orderId: string; paymentKey: string; amount: number }

// 「티셔츠 외 1건」
export function orderNameOf(lines: CartLine[]): string {
  if (lines.length === 0) return ''
  return lines.length === 1 ? lines[0].name : `${lines[0].name} 외 ${lines.length - 1}건`
}

// ✍️ Task 4: 주문 생성 + 멱등성. 성공하면 201 { orderId, total, orderName }
export function createOrder(store: Store, idempotencyKey: string, input: CreateOrderInput): ApiResult {
  const fingerprint = JSON.stringify({
    couponCode: input.couponCode,
    point: input.point,
    expectedTotal: input.expectedTotal,
  })
  const saved = store.orderKeys.get(idempotencyKey)
  if (saved) {
    if (saved.fingerprint !== fingerprint)
      return fail(422, 'IDEMPOTENCY_KEY_REUSED', '같은 키로 다른 주문을 만들 수 없습니다')
    return saved.result
  }

  const lines = cartLines(store)
  if (lines.length === 0) return fail(400, 'EMPTY_CART', '장바구니가 비어 있습니다')
  let coupon: Coupon | null = null
  if (input.couponCode !== null) {
    coupon = store.coupons.get(input.couponCode) ?? null
    if (!coupon) return fail(400, 'COUPON_NOT_FOUND', '없는 쿠폰입니다')
  }

  let breakdown: AmountBreakdown
  try {
    breakdown = calculateTotal(lines, coupon, input.point, store.ownedPoint)
  } catch (e) {
    if (e instanceof PricingError) return fail(400, e.code, e.message)
    throw e
  }

  if (breakdown.total !== input.expectedTotal) return fail(409, 'TOTAL_MISMATCH', '주문 금액이 예상과 다릅니다')

  const order: Order = {
    orderId: `order_${crypto.randomUUID()}`,
    orderName: orderNameOf(lines),
    status: 'READY',
    breakdown,
    couponCode: input.couponCode,
    approvedAt: null,
  }
  store.orders.set(order.orderId, order)

  const result: ApiResult = {
    status: 201,
    body: { orderId: order.orderId, total: breakdown.total, orderName: order.orderName },
  }
  store.orderKeys.set(idempotencyKey, { fingerprint, result }) // 성공한 결과만 저장
  return result
}

// 가짜 PG의 결제창 버튼이 부른다. 실제 PG에서는 PG 서버가 하는 일이다.
export function authorize(store: Store, input: AuthorizeInput): ApiResult {
  const order = store.orders.get(input.orderId)
  if (!order) return fail(404, 'ORDER_NOT_FOUND', '없는 주문입니다')
  if (order.status !== 'READY') return fail(409, 'ORDER_NOT_READY', `결제할 수 없는 주문입니다(${order.status})`)
  if (input.amount !== order.breakdown.total) return fail(400, 'AMOUNT_MISMATCH', '결제 금액이 주문 금액과 다릅니다')

  if (input.result === 'insufficient_balance') {
    order.status = 'FAILED'
    return { status: 200, body: { redirectUrl: `/checkout/fail?code=INSUFFICIENT_BALANCE&orderId=${order.orderId}` } }
  }

  const paymentKey = `pay_${crypto.randomUUID()}`
  store.payments.set(paymentKey, { orderId: order.orderId, amount: input.amount })
  const params = new URLSearchParams({ orderId: order.orderId, paymentKey, amount: String(input.amount) })
  return { status: 200, body: { redirectUrl: `/checkout/success?${params}` } }
}

// ✍️ Task 5: 승인 + 멱등성. 성공하면 200 { orderId, status: 'PAID', total, approvedAt }
export async function confirmPayment(
  store: Store,
  idempotencyKey: string,
  input: ConfirmInput,
  opts: { delayMs?: number } = {},
): Promise<ApiResult> {
  ;(void store, idempotencyKey, input, opts)
  throw new Error('TODO: ✍️ confirmPayment')
}

export function getOrder(store: Store, orderId: string): ApiResult {
  const order = store.orders.get(orderId)
  return order ? { status: 200, body: order } : fail(404, 'ORDER_NOT_FOUND', '없는 주문입니다')
}
