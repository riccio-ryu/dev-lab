import type { Pool } from '../db.ts'
import { HttpError, type ApiResult } from '../http/errors.ts'
import { toPaymentResponse, type PaymentRow } from './response.ts'

// 결제창 단계: READY 결제를 만들고 paymentKey를 발급한다
export async function createPayment(
  pool: Pool,
  input: { orderId: string; orderName: string; amount: number },
): Promise<ApiResult> {
  try {
    const { rows } = await pool.query<PaymentRow>(
      `INSERT INTO payments (payment_key, order_id, order_name, amount, balance_amount, status)
       VALUES ($1, $2, $3, $4, $4, 'READY') RETURNING *`,
      [`pay_${crypto.randomUUID()}`, input.orderId, input.orderName, input.amount],
    )
    return { status: 201, body: toPaymentResponse(rows[0], []) }
  } catch (e) {
    // 23505 = unique_violation (order_id UNIQUE)
    if ((e as { code?: string }).code === '23505')
      throw new HttpError(409, 'DUPLICATE_ORDER_ID', '이미 결제가 만들어진 주문입니다')
    throw e
  }
}
