// 실험: 카드사 응답을 「트랜잭션을 연 채로」 기다리면?
// 연결 5개짜리 풀에서 서로 다른 결제 10건을 동시에 승인한다. 카드사는 3초 걸린다.
// 그동안(0.5초 뒤) 다른 요청이 DB에 간단한 조회(SELECT 1)를 한다.
//   (A) BEGIN → SELECT ... FOR UPDATE → 카드사 3초 → UPDATE → COMMIT   (연결·잠금을 3초 붙잡는다)
//   (B) 실제 API의 confirmPayment: READY→IN_PROGRESS 바로 커밋 → 트랜잭션 밖에서 카드사 → APPROVED
import { createFakeCard } from '../src/card/fakeCard.ts'
import { createPool, type Pool } from '../src/db.ts'
import { confirmPayment } from '../src/payments/confirm.ts'

const POOL_MAX = 5
const COUNT = 10
const CARD_DELAY_MS = 3000
const PREFIX = 'exp_card_'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const card = createFakeCard()

async function readyPayments(pool: Pool, label: string): Promise<string[]> {
  const keys = Array.from({ length: COUNT }, (_, i) => `${PREFIX}${label}_${Date.now()}_${i}`)
  for (const key of keys)
    await pool.query(
      `INSERT INTO payments (payment_key, order_id, order_name, amount, balance_amount, status)
       VALUES ($1, $1, '실험 상품', 10000, 10000, 'READY')`,
      [key],
    )
  return keys
}

async function confirmHoldingTx(pool: Pool, key: string) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT * FROM payments WHERE payment_key = $1 FOR UPDATE', [key])
    await card.approve({ amount: 10000, delayMs: CARD_DELAY_MS }) // 연결과 행 잠금을 쥔 채로 기다린다
    await client.query(`UPDATE payments SET status = 'APPROVED', approved_at = now() WHERE payment_key = $1`, [key])
    await client.query('COMMIT')
  } catch (e) {
    await client.query('ROLLBACK')
    throw e
  } finally {
    client.release()
  }
}

async function run(title: string, confirmOne: (pool: Pool, key: string) => Promise<unknown>) {
  const pool = createPool(process.env.DATABASE_URL!, POOL_MAX)
  // 실패해도 실험 데이터가 개발 DB(시드 100만 건)에 남지 않게 finally에서 지운다
  try {
    const keys = await readyPayments(pool, title.slice(1, 2))
    let maxWaiting = 0
    const watch = setInterval(() => (maxWaiting = Math.max(maxWaiting, pool.waitingCount)), 20)

    const start = Date.now()
    const all = Promise.all(keys.map((k) => confirmOne(pool, k)))
    await sleep(500)
    const q = Date.now()
    await pool.query('SELECT 1')
    const queryMs = Date.now() - q
    await all
    const totalMs = Date.now() - start
    clearInterval(watch)

    console.log(`\n${title}`)
    console.log(`  승인 ${COUNT}건 전체: ${(totalMs / 1000).toFixed(1)}초`)
    console.log(`  그동안 들어온 SELECT 1: ${queryMs}ms`)
    console.log(`  연결을 기다린 요청 수(최대): ${maxWaiting}`)
  } finally {
    await pool.query('DELETE FROM payments WHERE starts_with(payment_key, $1)', [PREFIX])
    await pool.end()
  }
}

await run('(A) 트랜잭션을 연 채로 카드사 대기', confirmHoldingTx)
await run('(B) 실제 API: IN_PROGRESS로 커밋하고 트랜잭션 밖에서 대기', (pool, key) =>
  confirmPayment(pool, card, { paymentKey: key, orderId: key, amount: 10000 }, { delayMs: CARD_DELAY_MS }),
)
console.log(`\n(카드사 ${CARD_DELAY_MS / 1000}초, 연결 ${POOL_MAX}개, 승인 ${COUNT}건)`)
