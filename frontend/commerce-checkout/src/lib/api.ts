import type { CartLine, Coupon, CouponCode, Order } from './types'

export type Cart = { lines: CartLine[]; ownedPoint: number; coupons: Coupon[] }

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  })
  if (res.status === 204) return undefined as T
  const body = await res.json()
  if (!res.ok) throw new ApiError(res.status, body.code ?? 'UNKNOWN', body.message ?? res.statusText)
  return body as T
}

export const fetchCart = () => request<Cart>('/api/cart')

export const patchQuantity = (productId: string, quantity: number) =>
  request<Cart>(`/api/cart/items/${productId}`, { method: 'PATCH', body: JSON.stringify({ quantity }) })

export const postOrder = (
  idempotencyKey: string,
  input: { couponCode: CouponCode | null; point: number; expectedTotal: number },
) =>
  request<{ orderId: string; total: number; orderName: string }>('/api/orders', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(input),
  })

export const fetchOrder = (orderId: string) => request<Order>(`/api/orders/${orderId}`)

export const postAuthorize = (input: { orderId: string; amount: number; result: 'success' | 'insufficient_balance' }) =>
  request<{ redirectUrl: string }>('/api/fake-pg/authorize', { method: 'POST', body: JSON.stringify(input) })

export type ConfirmResult = { orderId: string; status: 'PAID'; total: number; approvedAt: string }

export const postConfirm = (
  idempotencyKey: string,
  input: { orderId: string; paymentKey: string; amount: number },
  opts: { scenario?: string; signal?: AbortSignal } = {},
) =>
  request<ConfirmResult>(`/api/payments/confirm${opts.scenario ? `?scenario=${opts.scenario}` : ''}`, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(input),
    signal: opts.signal,
  })

export const postReset = () => request<void>('/api/dev/reset', { method: 'POST' })
