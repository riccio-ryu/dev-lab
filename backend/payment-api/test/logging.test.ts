import { Writable } from 'node:stream'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import { createFakeCard } from '../src/card/fakeCard.ts'
import { createPool } from '../src/db.ts'
import { createLogger } from '../src/logger.ts'
import { resetDb } from './helpers.ts'

// 로그를 메모리로 받는 앱 (다른 테스트는 LOG_LEVEL=silent)
type Line = Record<string, unknown>
const raw: string[] = []
const stream = new Writable({
  write(chunk, _enc, cb) {
    raw.push(...chunk.toString().split('\n').filter(Boolean))
    cb()
  },
})
const pool = createPool(process.env.DATABASE_URL_TEST!)
const app = createApp({ pool, card: createFakeCard(), logger: createLogger('info', stream) })
beforeEach(async () => {
  await resetDb(pool)
  raw.length = 0
})
afterAll(() => pool.end())

const lines = (): Line[] => raw.map((l) => JSON.parse(l))
const requestLines = () => lines().filter((l) => l.msg === 'request')
const lastRequest = () => requestLines().at(-1)!
const tick = () => new Promise((r) => setImmediate(r))

async function readyPayment() {
  const orderId = `order_${crypto.randomUUID()}`
  const res = await request(app).post('/v1/payments').send({ orderId, orderName: '상품', amount: 50000 })
  return { paymentKey: res.body.paymentKey as string, orderId, amount: 50000 }
}

describe('request logging', () => {
  it('402 decline → info, route, status, code, durationMs', async () => {
    const p = await readyPayment()
    await request(app).post('/v1/payments/confirm').set('Idempotency-Key', 'k1').set('X-Fake-Card', 'decline').send(p)
    await tick()
    expect(lastRequest()).toMatchObject({
      level: 'info',
      method: 'POST',
      route: '/v1/payments/confirm',
      status: 402,
      code: 'CARD_DECLINED',
      paymentKey: p.paymentKey,
    })
    expect(typeof lastRequest().durationMs).toBe('number')
  })

  it('502 card error → error', async () => {
    const p = await readyPayment()
    await request(app).post('/v1/payments/confirm').set('Idempotency-Key', 'k1').set('X-Fake-Card', 'fail').send(p)
    await tick()
    expect(lastRequest()).toMatchObject({ level: 'error', status: 502, code: 'CARD_UNAVAILABLE' })
  })

  it('5xx line has no fake err/stack from pino-http', async () => {
    const p = await readyPayment()
    await request(app).post('/v1/payments/confirm').set('Idempotency-Key', 'k1').set('X-Fake-Card', 'fail').send(p)
    await tick()
    expect(lastRequest()).not.toHaveProperty('err')
  })

  it('409 already approved → warn', async () => {
    const p = await readyPayment()
    await request(app).post('/v1/payments/confirm').set('Idempotency-Key', 'k1').send(p)
    await request(app).post('/v1/payments/confirm').set('Idempotency-Key', 'k2').send(p)
    await tick()
    expect(lastRequest()).toMatchObject({ level: 'warn', status: 409, code: 'PAYMENT_NOT_READY' })
  })

  it('400 invalid input → warn with code INVALID_INPUT', async () => {
    await request(app).post('/v1/payments').send({ orderId: 'o', orderName: 'x', amount: 0 })
    await tick()
    expect(lastRequest()).toMatchObject({ level: 'warn', status: 400, code: 'INVALID_INPUT', route: '/v1/payments' })
  })

  it('route is the pattern, not the actual path', async () => {
    await request(app).post('/v1/payments/pay_x/cancel').set('Idempotency-Key', 'k1').send({ reason: 'x' })
    await tick()
    expect(lastRequest().route).toBe('/v1/payments/:paymentKey/cancel')
  })

  it('GET /health → no log line', async () => {
    await request(app).get('/health')
    await tick()
    expect(requestLines()).toHaveLength(0)
  })

  it('every line is JSON with string level and no nested req/res', async () => {
    await readyPayment()
    await tick()
    expect(raw.length).toBeGreaterThan(0)
    for (const l of lines()) {
      expect(typeof l.level).toBe('string')
      expect(l.req).toBeUndefined()
      expect(l.res).toBeUndefined()
    }
  })
})
