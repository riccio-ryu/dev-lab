import type { Pool } from '../db.ts'
import { HttpError, type ApiResult } from '../http/errors.ts'
import { toPaymentResponse, type CancelRow, type PaymentRow } from './response.ts'

export async function findPayment(pool: Pool, paymentKey: string) {
  const { rows } = await pool.query<PaymentRow>('SELECT * FROM payments WHERE payment_key = $1', [paymentKey])
  if (!rows[0]) return null
  const cancels = await pool.query<CancelRow>(
    'SELECT cancel_amount, reason, created_at FROM payment_cancels WHERE payment_key = $1 ORDER BY id',
    [paymentKey],
  )
  return toPaymentResponse(rows[0], cancels.rows)
}

export async function getPayment(pool: Pool, paymentKey: string): Promise<ApiResult> {
  const payment = await findPayment(pool, paymentKey)
  if (!payment) throw new HttpError(404, 'PAYMENT_NOT_FOUND', '없는 결제입니다')
  return { status: 200, body: payment }
}
