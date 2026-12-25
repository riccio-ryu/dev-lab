import type { PaymentStatus } from '../http/validate.ts'

export type PaymentRow = {
  payment_key: string
  order_id: string
  order_name: string
  amount: number
  balance_amount: number
  status: PaymentStatus
  requested_at: Date
  approved_at: Date | null
}
export type CancelRow = { cancel_amount: number; reason: string; created_at: Date }

export type PaymentResponse = {
  paymentKey: string
  orderId: string
  orderName: string
  amount: number
  balanceAmount: number
  status: PaymentStatus
  requestedAt: string
  approvedAt: string | null
  cancels: { cancelAmount: number; reason: string; createdAt: string }[]
}

// DB 행(snake_case) → API 응답(camelCase)
export function toPaymentResponse(row: PaymentRow, cancels: CancelRow[]): PaymentResponse {
  return {
    paymentKey: row.payment_key,
    orderId: row.order_id,
    orderName: row.order_name,
    amount: row.amount,
    balanceAmount: row.balance_amount,
    status: row.status,
    requestedAt: row.requested_at.toISOString(),
    approvedAt: row.approved_at?.toISOString() ?? null,
    cancels: cancels.map((c) => ({ cancelAmount: c.cancel_amount, reason: c.reason, createdAt: c.created_at.toISOString() })),
  }
}
