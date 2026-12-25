import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createPool } from '../src/db.ts'
import { HttpError } from '../src/http/errors.ts'
import { hashRequest, runIdempotent } from '../src/idempotency.ts'
import { resetDb } from './helpers.ts'

const pool = createPool(process.env.DATABASE_URL_TEST!)
beforeEach(() => resetDb(pool))
afterAll(() => pool.end())

describe('runIdempotent (최종 리뷰)', () => {
  it('error after the side effect → key kept, retry does not run work again', async () => {
    let sideEffects = 0
    const work = async () => {
      sideEffects += 1 // 예: 취소 COMMIT까지 끝남
      throw new Error('connection reset') // 그 뒤 응답을 만들다 실패
    }
    await expect(runIdempotent(pool, 'k1', 'h1', work)).rejects.toThrow('connection reset')
    await expect(runIdempotent(pool, 'k1', 'h1', work)).rejects.toMatchObject({ status: 409 })
    expect(sideEffects).toBe(1)
  })

  it('HttpError (rejected before processing) → key deleted, retry runs work', async () => {
    let calls = 0
    const reject = async () => {
      calls += 1
      throw new HttpError(400, 'PAYMENT_MISMATCH')
    }
    await expect(runIdempotent(pool, 'k1', 'h1', reject)).rejects.toMatchObject({ status: 400 })
    const ok = await runIdempotent(pool, 'k1', 'h1', async () => ({ status: 200, body: { ok: true } }))
    expect(ok.status).toBe(200)
    expect(calls).toBe(1)
  })
})

describe('hashRequest (최종 리뷰)', () => {
  it('same body with different key order → same hash', () => {
    expect(hashRequest('POST', '/a', { reason: 'x', cancelAmount: 1000 })).toBe(
      hashRequest('POST', '/a', { cancelAmount: 1000, reason: 'x' }),
    )
  })
})
