// 실험: 잠금 없이 부분 취소를 동시에 두 번 하면?
// 50,000원 승인 결제에 30,000원 취소 2건을 동시에 보낸다. 잔액은 20,000원이라 한 건만 성공해야 한다.
//   ① 잠금 없음 + 읽은 잔액으로 덮어쓰기 (balance = 읽은값 - 취소액)
//   ② 잠금 없음 + DB에서 빼기 (balance = balance - 취소액)
//   ③ 실제 API의 cancelPayment (SELECT ... FOR UPDATE)
// 깨진 버전은 「읽기」와 「쓰기」 사이에 100ms를 일부러 쉬어서, 두 요청이 같은 잔액을 읽게 만든다.
import { createPool, type Pool } from '../src/db.ts'
import { cancelPayment } from '../src/payments/cancel.ts'

const pool = createPool(process.env.DATABASE_URL!)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const PREFIX = 'exp_cancel_'

async function approvedPayment(label: string): Promise<string> {
  const key = `${PREFIX}${label}_${Date.now()}`
  await pool.query(
    `INSERT INTO payments (payment_key, order_id, order_name, amount, balance_amount, status, approved_at)
     VALUES ($1, $1, '실험 상품', 50000, 50000, 'APPROVED', now())`,
    [key],
  )
  return key
}

type Mode = 'overwrite' | 'subtract'
async function cancelWithoutLock(db: Pool, key: string, amount: number, mode: Mode) {
  const { rows } = await db.query<{ balance_amount: number }>('SELECT balance_amount FROM payments WHERE payment_key = $1', [key])
  const balance = rows[0].balance_amount
  await sleep(100) // 그 사이 다른 요청도 같은 잔액(50,000)을 읽는다
  if (amount > balance) throw new Error('CANCEL_AMOUNT_EXCEEDED')
  await db.query('INSERT INTO payment_cancels (payment_key, cancel_amount, reason) VALUES ($1, $2, $3)', [key, amount, '실험'])
  if (mode === 'overwrite') {
    await db.query('UPDATE payments SET balance_amount = $2 WHERE payment_key = $1', [key, balance - amount])
  } else {
    await db.query('UPDATE payments SET balance_amount = balance_amount - $2 WHERE payment_key = $1', [key, amount])
  }
}

async function report(title: string, key: string, results: PromiseSettledResult<unknown>[]) {
  const { rows } = await pool.query<{ balance_amount: number; refunded: number; cancels: number }>(
    `SELECT p.balance_amount, COALESCE(SUM(c.cancel_amount), 0)::int AS refunded, COUNT(c.id)::int AS cancels
       FROM payments p LEFT JOIN payment_cancels c USING (payment_key)
      WHERE p.payment_key = $1 GROUP BY p.balance_amount`,
    [key],
  )
  const r = rows[0]
  console.log(`\n${title}`)
  results.forEach((x, i) =>
    console.log(`  요청 ${i + 1}: ${x.status === 'fulfilled' ? '성공' : `실패 (${describe(x.reason)})`}`),
  )
  console.log(`  남은 잔액 ${r.balance_amount.toLocaleString()}원 · 환불 합계 ${r.refunded.toLocaleString()}원 · 취소 이력 ${r.cancels}건`)
  const ok = r.refunded + r.balance_amount === 50000
  console.log(`  → ${ok ? '✅ 잔액 + 환불 = 50,000원' : `❌ 잔액 + 환불 = ${(r.refunded + r.balance_amount).toLocaleString()}원 (결제 금액과 안 맞음)`}`)
}

function describe(e: unknown): string {
  const err = e as { code?: string; message?: string }
  if (err.code === '23514') return 'CHECK 제약 위반 (balance_amount >= 0)'
  return err.code ?? err.message ?? String(e)
}

try {
  const k1 = await approvedPayment('overwrite')
  await report(
    '① 잠금 없음 + 읽은 잔액으로 덮어쓰기',
    k1,
    await Promise.allSettled([cancelWithoutLock(pool, k1, 30000, 'overwrite'), cancelWithoutLock(pool, k1, 30000, 'overwrite')]),
  )

  const k2 = await approvedPayment('subtract')
  await report(
    '② 잠금 없음 + DB에서 빼기',
    k2,
    await Promise.allSettled([cancelWithoutLock(pool, k2, 30000, 'subtract'), cancelWithoutLock(pool, k2, 30000, 'subtract')]),
  )

  const k3 = await approvedPayment('api')
  await report(
    '③ 실제 API (SELECT ... FOR UPDATE)',
    k3,
    await Promise.allSettled([
      cancelPayment(pool, k3, { cancelAmount: 30000, reason: '실험' }),
      cancelPayment(pool, k3, { cancelAmount: 30000, reason: '실험' }),
    ]),
  )
} finally {
  // LIKE의 _는 「아무 글자 하나」라서 starts_with로 정확히 접두사만 지운다
  await pool.query('DELETE FROM payment_cancels WHERE starts_with(payment_key, $1)', [PREFIX])
  await pool.query('DELETE FROM payments WHERE starts_with(payment_key, $1)', [PREFIX])
  await pool.end()
}
