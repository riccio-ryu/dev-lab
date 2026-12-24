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
  const fingerprint = JSON.stringify({ orderId: input.orderId, paymentKey: input.paymentKey, amount: input.amount })
  const saved = store.confirmKeys.get(idempotencyKey)
  if (saved?.state === 'done') {
    // 같은 키인데 내용(금액)이 다르면 처음 결과를 돌려주지 않고 거절한다 (주문 생성과 같은 규칙)
    if (saved.fingerprint !== fingerprint)
      return fail(422, 'IDEMPOTENCY_KEY_REUSED', '같은 키로 다른 승인 요청을 보낼 수 없습니다')
    return saved.result
  }
  if (saved?.state === 'processing') return fail(409, 'IN_PROGRESS', '같은 승인 요청을 처리하고 있습니다')

  const order = store.orders.get(input.orderId)
  if (!order) return fail(404, 'ORDER_NOT_FOUND', '없는 주문입니다')
  if (order.status !== 'READY') return fail(409, 'ORDER_NOT_READY', `승인할 수 없는 주문입니다(${order.status})`)
  if (store.payments.get(input.paymentKey)?.orderId !== input.orderId)
    return fail(400, 'INVALID_PAYMENT_KEY', '이 주문의 결제 키가 아닙니다')
  if (input.amount !== order.breakdown.total) return fail(400, 'AMOUNT_MISMATCH', '결제 금액이 주문 금액과 다릅니다') // 장바구니가 아니라 "주문"의 금액

  const unavailable = checkStillAvailable(store, order)
  if (unavailable) return unavailable

  store.confirmKeys.set(idempotencyKey, { state: 'processing' })
  if (opts.delayMs) await new Promise((resolve) => setTimeout(resolve, opts.delayMs))

  // 기다리는 동안 다른 키의 요청이 이 주문을 승인했거나, 다른 주문이 쿠폰·포인트를 썼을 수 있다.
  // 바꾸기 직전에 다시 확인한다. 여기서 아래 갱신까지는 await가 없어 중간에 다른 요청이 끼어들지 못한다.
  // (13-1에서는 UPDATE ... WHERE status = 'READY'가 이 역할을 한다)
  const changed =
    order.status !== 'READY'
      ? fail(409, 'ORDER_NOT_READY', `승인할 수 없는 주문입니다(${order.status})`)
      : checkStillAvailable(store, order)
  if (changed) {
    store.confirmKeys.delete(idempotencyKey) // 거절은 저장하지 않는다
    return changed
  }

  order.status = 'PAID'
  order.approvedAt = new Date().toISOString()
  store.ownedPoint -= order.breakdown.pointUsed
  if (order.couponCode) store.coupons.get(order.couponCode)!.used = true
  store.cart.clear() // 장바구니 비우기 (Map 메서드)
  store.payments.delete(input.paymentKey) // 다 쓴 결제 키

  const result: ApiResult = {
    status: 200,
    body: { orderId: order.orderId, status: order.status, total: order.breakdown.total, approvedAt: order.approvedAt },
  }
  store.confirmKeys.set(idempotencyKey, { state: 'done', fingerprint, result })
  return result
}

// 주문을 만든 뒤 다른 주문이 쿠폰·포인트를 먼저 썼을 수 있다. 승인할 때 다시 확인한다.
function checkStillAvailable(store: Store, order: Order): ApiResult | null {
  if (order.couponCode && store.coupons.get(order.couponCode)!.used)
    return fail(409, 'COUPON_USED', '이미 사용한 쿠폰입니다')
  if (store.ownedPoint < order.breakdown.pointUsed) return fail(409, 'POINT_INSUFFICIENT', '포인트가 부족합니다')
  return null
}

export function getOrder(store: Store, orderId: string): ApiResult {
  const order = store.orders.get(orderId)
  return order ? { status: 200, body: order } : fail(404, 'ORDER_NOT_FOUND', '없는 주문입니다')
}
