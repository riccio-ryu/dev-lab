import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTestApp, resetDb } from './helpers.ts'

// ── 준비물 (그대로 쓰면 된다) ─────────────────────────────
const { app, pool } = makeTestApp()
beforeEach(() => resetDb(pool))
afterAll(() => pool.end())

let seq = 0
// 결제를 원하는 시각·상태로 직접 넣는다. 만든 payment_key를 돌려준다
async function insertAt(requestedAt: string, status = 'APPROVED'): Promise<string> {
  const key = `pay_list_${++seq}`
  await pool.query(
    `INSERT INTO payments (payment_key, order_id, order_name, amount, balance_amount, status, requested_at)
     VALUES ($1, $1, '상품', 10000, 10000, $2, $3)`,
    [key, status, requestedAt],
  )
  return key
}

// 기간 검색. query 예: 'from=2026-01-01&to=2026-02-01&limit=10'
function list(query: string) {
  return request(app).get(`/v1/payments?${query}`)
}

// nextCursor를 따라가며 모든 페이지를 모은다. 페이지별 개수와 전체 key 목록을 돌려준다
async function collectAll(query: string) {
  const sizes: number[] = []
  const keys: string[] = []
  let cursor: string | null = null
  do {
    const res = await list(cursor ? `${query}&cursor=${cursor}` : query)
    expect(res.status).toBe(200)
    sizes.push(res.body.items.length)
    keys.push(...res.body.items.map((p: { paymentKey: string }) => p.paymentKey))
    cursor = res.body.nextCursor
  } while (cursor)
  return { sizes, keys }
}
const JAN = 'from=2026-01-01&to=2026-02-01'
// ─────────────────────────────────────────────────────────

describe('GET /v1/payments', () => {
  it('returns only rows in range, newest first', async () => {
    await insertAt('2026-01-05T10:00:00Z')
    const newer = await insertAt('2026-01-15T10:00:00Z')
    await insertAt('2026-02-05T10:00:00Z') // 기간 밖
    const res = await list(JAN)
    expect(res.body.items).toHaveLength(2)
    expect(res.body.items[0].paymentKey).toBe(newer)
    expect(res.body.nextCursor).toBe(null)
  })

  it('status filter', async () => {
    await insertAt('2026-01-05T10:00:00Z', 'APPROVED')
    await insertAt('2026-01-06T10:00:00Z', 'APPROVED')
    await insertAt('2026-01-07T10:00:00Z', 'CANCELED')
    const res = await list(`${JAN}&status=APPROVED`)
    expect(res.body.items).toHaveLength(2)
  })

  it('cursor pages: 25 rows, limit 10 → 10 + 10 + 5, no dup, no gap', async () => {
    for (let i = 1; i <= 25; i++) await insertAt(`2026-01-${String(i).padStart(2, '0')}T10:00:00Z`)
    const { sizes, keys } = await collectAll(`${JAN}&limit=10`)
    expect(sizes).toEqual([10, 10, 5])
    expect(new Set(keys).size).toBe(25) // 중복 없이 25개
  })

  it('same requested_at across pages', async () => {
    // 12건이 모두 같은 시각. 시각만으로는 순서가 안 정해지니 payment_key로 가른다
    for (let i = 0; i < 12; i++) await insertAt('2026-01-10T10:00:00.123456Z')
    const { keys } = await collectAll(`${JAN}&limit=5`)
    expect(keys).toHaveLength(12)
    expect(new Set(keys).size).toBe(12)
  })

  it('invalid cursor → 400 INVALID_CURSOR', async () => {
    const res = await list(`${JAN}&cursor=invalid`)
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_CURSOR')
  })
})
