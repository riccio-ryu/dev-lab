import { HttpError } from './errors.ts'

export const PAYMENT_STATUSES = ['READY', 'IN_PROGRESS', 'APPROVED', 'PARTIAL_CANCELED', 'CANCELED', 'ABORTED'] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]
const MAX_AMOUNT = 100_000_000

function invalid(message: string): never {
  throw new HttpError(400, 'INVALID_INPUT', message)
}

function str(v: unknown, field: string, max: number): string {
  if (typeof v !== 'string' || v.length < 1 || v.length > max) invalid(`${field}: 1~${max}자 문자열이어야 합니다`)
  return v
}

function amount(v: unknown, field: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > MAX_AMOUNT)
    invalid(`${field}: 1 ~ ${MAX_AMOUNT} 사이의 정수여야 합니다`)
  return v
}

function obj(v: unknown): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) invalid('요청 본문은 JSON 객체여야 합니다')
  return v as Record<string, unknown>
}

export function parseCreate(body: unknown) {
  const b = obj(body)
  return { orderId: str(b.orderId, 'orderId', 64), orderName: str(b.orderName, 'orderName', 64), amount: amount(b.amount, 'amount') }
}

export function parseConfirm(body: unknown) {
  const b = obj(body)
  return { paymentKey: str(b.paymentKey, 'paymentKey', 64), orderId: str(b.orderId, 'orderId', 64), amount: amount(b.amount, 'amount') }
}

export function parseCancel(body: unknown) {
  const b = obj(body)
  return {
    cancelAmount: b.cancelAmount === undefined ? undefined : amount(b.cancelAmount, 'cancelAmount'),
    reason: str(b.reason, 'reason', 200),
  }
}

// 날짜만(2026-01-01, UTC 0시로 본다) 또는 시간대가 붙은 ISO 시각(2026-01-01T09:00:00+09:00, ...Z)만 받는다.
// 시간대 없는 시각(2026-01-01T00:00)은 서버 시간대에 따라 범위가 달라져서 받지 않는다
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/

function date(v: unknown, field: string): Date {
  const d = typeof v === 'string' && ISO_DATE.test(v) ? new Date(v) : new Date(NaN)
  if (Number.isNaN(d.getTime())) invalid(`${field}: 2026-01-01 또는 시간대가 붙은 ISO 시각이어야 합니다`)
  return d
}

export function parseListQuery(q: Record<string, unknown>) {
  const from = date(q.from, 'from')
  const to = date(q.to, 'to')
  if (from >= to) invalid('from은 to보다 앞이어야 합니다')
  const limit = q.limit === undefined ? 20 : Number(q.limit)
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) invalid('limit: 1~100 사이의 정수여야 합니다')
  const status = q.status === undefined ? undefined : (q.status as string)
  if (status !== undefined && !PAYMENT_STATUSES.includes(status as PaymentStatus)) invalid('status: 알 수 없는 상태입니다')
  const cursor = q.cursor === undefined ? undefined : str(q.cursor, 'cursor', 500)
  return { from, to, limit, status, cursor }
}

// 승인·취소 요청에 반드시 있어야 한다
export function requireIdempotencyKey(v: string | undefined): string {
  if (!v || v.length > 200) throw new HttpError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key 헤더가 필요합니다')
  return v
}
