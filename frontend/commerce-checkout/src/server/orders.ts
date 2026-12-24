import type { ApiResult, CartLine, CouponCode } from '@/lib/types'
import { fail } from './errors'
import type { Store } from './store'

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
  void store, idempotencyKey, input
  throw new Error('TODO: ✍️ createOrder')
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
  void store, idempotencyKey, input, opts
  throw new Error('TODO: ✍️ confirmPayment')
}

export function getOrder(store: Store, orderId: string): ApiResult {
  const order = store.orders.get(orderId)
  return order ? { status: 200, body: order } : fail(404, 'ORDER_NOT_FOUND', '없는 주문입니다')
}
