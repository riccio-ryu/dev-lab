import type { Pool } from '../db.ts'
import { HttpError, type ApiResult } from '../http/errors.ts'
import { findPayment } from './get.ts'
import type { PaymentRow } from './response.ts'

// ✍️ Task 5: 부분·전체 취소. ??? 를 채운다.
// 한 트랜잭션 안에서: 결제 행 잠금 → 상태·잔액 확인 → 취소 이력 INSERT → 잔액·상태 UPDATE → COMMIT
export async function cancelPayment(
  pool: Pool,
  paymentKey: string,
  input: { cancelAmount?: number; reason: string },
): Promise<ApiResult> {
  // 트랜잭션은 「같은 연결」에서 BEGIN~COMMIT을 해야 한다 → 풀에서 연결 하나를 빌린다
  const client = await pool.connect()
  let broken: Error | undefined
  try {
    await client.query('BEGIN')

    // 1. 결제 행을 잠그고 읽는다 (방식 a: 행 잠금)
    //    다른 트랜잭션이 같은 행을 잠그려 하면, 이 트랜잭션이 COMMIT/ROLLBACK할 때까지 기다린다.
    //    → 동시에 온 두 취소가 「같은 잔액」을 읽는 일이 없다
    const { rows } = await client.query<PaymentRow>('SELECT * FROM payments WHERE payment_key = $1 FOR UPDATE', [
      paymentKey,
    ])
    const payment = rows[0]
    if (!payment) throw new HttpError(404, 'PAYMENT_NOT_FOUND', '없는 결제입니다')
    if (payment.status !== 'APPROVED' && payment.status !== 'PARTIAL_CANCELED')
      throw new HttpError(409, 'PAYMENT_NOT_CANCELABLE', `취소할 수 없는 결제입니다(${payment.status})`)

    // 2. 취소 금액: 없으면 남은 금액 전체
    const cancelAmount = input.cancelAmount ?? payment.balance_amount
    if (cancelAmount > payment.balance_amount)
      throw new HttpError(400, 'CANCEL_AMOUNT_EXCEEDED', '취소 금액이 남은 금액보다 큽니다')
    const balance = payment.balance_amount - cancelAmount

    // 3. 이력 남기고 잔액·상태 바꾸기
    await client.query('INSERT INTO payment_cancels (payment_key, cancel_amount, reason) VALUES ($1, $2, $3)', [
      paymentKey,
      cancelAmount,
      input.reason,
    ])
    await client.query('UPDATE payments SET balance_amount = $2, status = $3 WHERE payment_key = $1', [
      paymentKey,
      balance,
      balance === 0 ? 'CANCELED' : 'PARTIAL_CANCELED',
    ])

    // 응답도 COMMIT 전에 같은 연결로 만든다.
    // COMMIT 뒤에 따로 조회하다 실패하면 「취소는 됐는데 에러」가 되어, 다시 보낸 요청이 한 번 더 취소할 수 있다
    const body = await findPayment(client, paymentKey)
    await client.query('COMMIT') // 확정
    return { status: 200, body }
  } catch (e) {
    // 연결이 죽었으면 ROLLBACK도 실패한다. 원래 에러를 가리지 않게 삼키고, 망가진 연결은 풀에 돌려보내지 않는다
    await client.query('ROLLBACK').catch((rollbackError: Error) => {
      broken = rollbackError
    })
    throw e
  } finally {
    // 빌린 연결을 풀에 돌려준다. 빠뜨리면 몇 번 실패한 뒤 풀이 바닥나 서버가 멈춘다.
    // release(에러)는 그 연결을 버리고 풀이 새 연결을 만들게 한다
    client.release(broken)
  }
}

/* 방식 b: 잠금 없이 「조건부 UPDATE」 한 줄로 잔액을 깎는다 (원하면 1~3을 이걸로 바꿔도 된다)

   UPDATE payments
      SET balance_amount = balance_amount - $2,
          status = CASE WHEN balance_amount - $2 = 0 THEN 'CANCELED' ELSE 'PARTIAL_CANCELED' END
    WHERE payment_key = $1
      AND status IN ('APPROVED', 'PARTIAL_CANCELED')
      AND balance_amount >= $2
   RETURNING *

   - 계산과 검사를 DB가 한 문장 안에서 한다. 동시에 두 개가 와도 두 번째는 바뀐 잔액을 보고 조건에 걸린다.
   - 바뀐 행이 0이면 「없는 결제 / 취소 불가 상태 / 잔액 초과」 중 무엇인지 다시 SELECT해서 에러를 골라야 한다.
   - 전체 취소(cancelAmount 없음)는 잔액을 먼저 알아야 해서 결국 한 번 읽어야 한다.
*/
