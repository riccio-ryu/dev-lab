// 기간 검색 쿼리 4개의 실행 계획(EXPLAIN ANALYZE)을 본다. 시드(npm run db:seed)를 먼저 넣는다.
//   npm run db:explain          요약 (계획의 맨 위 노드, 실행 시간)
//   npm run db:explain -- --full 전체 실행 계획
import pg from 'pg'

const full = process.argv.includes('--full')
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()

const { rows: indexes } = await client.query<{ indexdef: string }>(
  "SELECT indexdef FROM pg_indexes WHERE tablename = 'payments' ORDER BY indexname",
)
console.log('payments 인덱스:')
for (const i of indexes) console.log('  ' + i.indexdef.replace('CREATE ', '').replace(' ON public.payments USING', ''))

// 한 달 기간: 60일 전 ~ 30일 전
const monthFrom = "now() - interval '60 days'"
const monthTo = "now() - interval '30 days'"
const ORDER = 'ORDER BY requested_at DESC, payment_key DESC'

// ④에 쓸 cursor: 1년 전체를 최신순으로 줄 세웠을 때 100,000번째 행 (offset 100,000과 같은 위치)
const { rows: at } = await client.query<{ ts: string; key: string }>(
  `SELECT requested_at::text AS ts, payment_key AS key FROM payments ${ORDER} OFFSET 99999 LIMIT 1`,
)
const cursor = at[0]

const queries: [string, string, unknown[]][] = [
  [
    '① 한 달 기간, 최신순 20건',
    `SELECT * FROM payments WHERE requested_at >= ${monthFrom} AND requested_at < ${monthTo} ${ORDER} LIMIT 21`,
    [],
  ],
  [
    "② ① + status = 'APPROVED'",
    `SELECT * FROM payments WHERE requested_at >= ${monthFrom} AND requested_at < ${monthTo} AND status = 'APPROVED' ${ORDER} LIMIT 21`,
    [],
  ],
  ['③ 1년 전체, OFFSET 100,000 다음 20건', `SELECT * FROM payments ${ORDER} LIMIT 20 OFFSET 100000`, []],
  [
    '④ 1년 전체, cursor로 같은 위치 다음 20건',
    `SELECT * FROM payments WHERE (requested_at, payment_key) < ($1::timestamptz, $2) ${ORDER} LIMIT 20`,
    [cursor?.ts, cursor?.key],
  ],
]

for (const [title, sql, params] of queries) {
  const { rows } = await client.query<{ 'QUERY PLAN': string }>(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`, params)
  const lines = rows.map((r) => r['QUERY PLAN'])
  console.log(`\n${title}`)
  if (full) {
    for (const l of lines) console.log('  ' + l)
    continue
  }
  // 요약: 실제로 데이터를 읽는 노드(Scan)들과 실행 시간
  const scans = lines.filter((l) => /Scan/.test(l)).map((l) => l.replace(/^\s*(->\s*)?/, '').replace(/\s+\(cost=.*$/, ''))
  const time = lines.find((l) => l.startsWith('Execution Time'))
  for (const s of scans) console.log(`  ${s}`)
  console.log(`  ${time}`)
}
await client.end()
