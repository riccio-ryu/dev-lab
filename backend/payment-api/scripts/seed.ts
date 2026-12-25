// 개발 DB(payment)에 결제 1,000,000건을 넣는다. 기존 결제·취소·멱등성 키는 모두 지운다.
// 기간: 지난 1년, 상태: APPROVED 70% / CANCELED 10% / PARTIAL_CANCELED 5% / ABORTED 5% / READY 10%
import pg from 'pg'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL이 없습니다')
if (new URL(url).pathname.includes('test')) throw new Error('테스트 DB에는 시드를 넣지 않습니다')

const COUNT = Number(process.env.SEED_COUNT ?? 1_000_000)
const client = new pg.Client({ connectionString: url })
await client.connect()
console.log(`기존 데이터를 지우고 결제 ${COUNT.toLocaleString()}건을 넣습니다 (개발 DB)`)

const start = Date.now()
await client.query('TRUNCATE payments, payment_cancels, idempotency_keys RESTART IDENTITY CASCADE')
await client.query(
  `INSERT INTO payments (payment_key, order_id, order_name, amount, balance_amount, status, requested_at, approved_at)
   SELECT 'seed_' || g,
          'seed_order_' || g,
          '상품 ' || (g % 100),
          amt,
          CASE st WHEN 'CANCELED' THEN 0 WHEN 'PARTIAL_CANCELED' THEN amt / 2 ELSE amt END,
          st,
          ts,
          CASE WHEN st IN ('APPROVED', 'CANCELED', 'PARTIAL_CANCELED') THEN ts + interval '5 seconds' END
     FROM (
       SELECT g,
              1000 * (1 + floor(random() * 100)::int) AS amt,
              CASE WHEN r < 0.70 THEN 'APPROVED'
                   WHEN r < 0.80 THEN 'CANCELED'
                   WHEN r < 0.85 THEN 'PARTIAL_CANCELED'
                   WHEN r < 0.90 THEN 'ABORTED'
                   ELSE 'READY' END AS st,
              now() - random() * interval '365 days' AS ts
         FROM (SELECT g, random() AS r FROM generate_series(1, $1::int) AS g) s
     ) t`,
  [COUNT],
)
// 통계를 새로 모아야 플래너가 행 수를 제대로 알고 실행 계획을 고른다
await client.query('ANALYZE payments')
const { rows } = await client.query('SELECT status, count(*)::int AS n FROM payments GROUP BY status ORDER BY n DESC')
console.log(`완료: ${((Date.now() - start) / 1000).toFixed(1)}초`)
for (const r of rows) console.log(`  ${r.status.padEnd(17)} ${r.n.toLocaleString()}`)
await client.end()
