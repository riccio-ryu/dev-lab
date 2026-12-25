import type { CardNetwork, CardResult } from '../card/fakeCard.ts'
import type { Pool } from '../db.ts'
import { HttpError, type ApiResult } from '../http/errors.ts'
import { toPaymentResponse, type PaymentRow } from './response.ts'

export type CardOptions = { delayMs?: number; decline?: boolean; fail?: boolean }

// ✍️ Task 4: 결제 승인. ??? 를 채운다.
// READY → IN_PROGRESS(바로 커밋) → 트랜잭션 밖에서 카드사 호출 → APPROVED / ABORTED
export async function confirmPayment(
  pool: Pool,
  card: CardNetwork,
  input: { paymentKey: string; orderId: string; amount: number },
  cardOpts: CardOptions,
): Promise<ApiResult> {
  // 1. 확인. 실패하면 HttpError를 던진다 → runIdempotent가 키 행을 지워서 저장되지 않는다
  const { rows } = await pool.query<PaymentRow>('SELECT * FROM payments WHERE payment_key = $1', [input.paymentKey])
  const payment = rows[0]
  if (!payment) throw new HttpError(404, 'PAYMENT_NOT_FOUND', '없는 결제입니다')
  if (payment.order_id !== input.orderId || payment.amount !== input.amount)
    throw new HttpError(400, 'PAYMENT_MISMATCH', '주문번호나 금액이 결제와 다릅니다')
  if (payment.status === 'IN_PROGRESS') throw new HttpError(409, 'PAYMENT_IN_PROGRESS', '승인 처리 중인 결제입니다')
  if (payment.status !== 'READY')
    throw new HttpError(409, 'PAYMENT_NOT_READY', `승인할 수 없는 결제입니다(${payment.status})`)

  // 2. READY → IN_PROGRESS. 조건부 UPDATE라서 두 요청이 동시에 와도 한쪽만 바뀐다(rowCount 1)
  const started = await pool.query(
    `UPDATE payments SET status = 'IN_PROGRESS' WHERE payment_key = $1 AND status = 'READY'`,
    [input.paymentKey],
  )
  if (started.rowCount === 0) throw new HttpError(409, 'PAYMENT_IN_PROGRESS', '승인 처리 중인 결제입니다')

  // 3. 트랜잭션 밖에서 카드사 호출 (기다리는 동안 DB 연결·잠금을 붙잡지 않는다)
  let result: CardResult
  try {
    result = await card.approve({ amount: payment.amount, ...cardOpts })
  } catch {
    // 결제는 IN_PROGRESS로 남는다 (실제로는 카드사에 다시 물어보거나 망취소해야 한다)
    throw new HttpError(502, 'CARD_UNAVAILABLE', '카드사가 응답하지 않습니다')
  }

  // 4. 결과 반영
  if (!result.ok) {
    await pool.query(`UPDATE payments SET status = 'ABORTED' WHERE payment_key = $1 AND status = 'IN_PROGRESS'`, [
      input.paymentKey,
    ])
    // throw가 아니라 return: 카드사까지 다녀온 「처리 끝난 결과」라서 멱등성 키에 저장된다
    return { status: 402, body: { code: 'CARD_DECLINED', message: '카드사가 승인을 거절했습니다' } }
  }
  // RETURNING으로 바뀐 행을 바로 받아 응답을 만든다 (승인 뒤 따로 조회하다 실패하는 지점을 없앤다)
  const approved = await pool.query<PaymentRow>(
    `UPDATE payments SET status = 'APPROVED', approved_at = $2 WHERE payment_key = $1 AND status = 'IN_PROGRESS' RETURNING *`,
    [input.paymentKey, result.approvedAt],
  )
  return { status: 200, body: toPaymentResponse(approved.rows[0], []) }
}
