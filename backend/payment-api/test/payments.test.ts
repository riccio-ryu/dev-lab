import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createFakeCard } from '../src/card/fakeCard.ts'
import { hashRequest } from '../src/idempotency.ts'
import { makeTestApp, resetDb } from './helpers.ts'

const { app, pool } = makeTestApp()
beforeEach(() => resetDb(pool))
afterAll(() => pool.end())

const body = { orderId: 'order_1', orderName: '티셔츠 외 1건', amount: 50000 }

describe('POST /v1/payments', () => {
  it('201 READY, balanceAmount = amount', async () => {
    const res = await request(app).post('/v1/payments').send(body)
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ orderId: 'order_1', amount: 50000, balanceAmount: 50000, status: 'READY', cancels: [] })
    expect(res.body.paymentKey).toMatch(/^pay_/)
    expect(res.body.approvedAt).toBeNull()
  })

  it('amounts are numbers', async () => {
    const res = await request(app).post('/v1/payments').send(body)
    expect(typeof res.body.amount).toBe('number')
    expect(typeof res.body.balanceAmount).toBe('number')
  })

  it('duplicate orderId → 409 DUPLICATE_ORDER_ID', async () => {
    await request(app).post('/v1/payments').send(body)
    const res = await request(app).post('/v1/payments').send(body)
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('DUPLICATE_ORDER_ID')
  })

  it.each([
    ['amount as string', { ...body, amount: '50000' }],
    ['amount 0', { ...body, amount: 0 }],
    ['amount negative', { ...body, amount: -1 }],
    ['amount decimal', { ...body, amount: 1.5 }],
    ['amount too large', { ...body, amount: 100_000_001 }],
    ['orderId missing', { orderName: 'x', amount: 1000 }],
    ['orderName empty', { ...body, orderName: '' }],
  ])('invalid body (%s) → 400 INVALID_INPUT', async (_name, payload) => {
    const res = await request(app).post('/v1/payments').send(payload)
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_INPUT')
  })

  it('malformed JSON → 400 INVALID_JSON', async () => {
    const res = await request(app).post('/v1/payments').set('Content-Type', 'application/json').send('{"amount":')
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_JSON')
  })
})

describe('bad input never becomes 500', () => {
  it('cursor with an invalid date → 400 INVALID_CURSOR', async () => {
    const cursor = Buffer.from(JSON.stringify({ requestedAt: 'abc', paymentKey: 'x' })).toString('base64url')
    const res = await request(app).get(`/v1/payments?from=2026-01-01&to=2026-02-01&cursor=${cursor}`)
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_CURSOR')
  })

  it.each([
    ['no offset', 'from=2026-01-01T00:00&to=2026-02-01'],
    ['not ISO', 'from=January%201%202026&to=2026-02-01'],
  ])('list date (%s) → 400 INVALID_INPUT', async (_name, query) => {
    const res = await request(app).get(`/v1/payments?${query}`)
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_INPUT')
  })

  it('body over 100kb → 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await request(app)
      .post('/v1/payments')
      .send({ ...body, orderName: 'x'.repeat(120_000) })
    expect(res.status).toBe(413)
    expect(res.body.code).toBe('PAYLOAD_TOO_LARGE')
  })
})

describe('GET /v1/payments/:paymentKey', () => {
  it('200 with cancels: []', async () => {
    const created = await request(app).post('/v1/payments').send(body)
    const res = await request(app).get(`/v1/payments/${created.body.paymentKey}`)
    expect(res.status).toBe(200)
    expect(res.body).toEqual(created.body)
  })

  it('unknown key → 404 PAYMENT_NOT_FOUND', async () => {
    const res = await request(app).get('/v1/payments/pay_nope')
    expect(res.status).toBe(404)
    expect(res.body.code).toBe('PAYMENT_NOT_FOUND')
  })
})

describe('confirm / cancel routes', () => {
  it('confirm without Idempotency-Key → 400 IDEMPOTENCY_KEY_REQUIRED', async () => {
    const res = await request(app).post('/v1/payments/confirm').send({ paymentKey: 'pay_x', orderId: 'o', amount: 1000 })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED')
  })

  it('cancel without Idempotency-Key → 400 IDEMPOTENCY_KEY_REQUIRED', async () => {
    const res = await request(app).post('/v1/payments/pay_x/cancel').send({ reason: '고객 요청' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED')
  })

  it('cancel with invalid cancelAmount → 400 INVALID_INPUT', async () => {
    const res = await request(app)
      .post('/v1/payments/pay_x/cancel')
      .set('Idempotency-Key', 'k1')
      .send({ cancelAmount: 0, reason: '고객 요청' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_INPUT')
  })

  it('list with limit 101 → 400 INVALID_INPUT', async () => {
    const res = await request(app).get('/v1/payments?from=2026-01-01&to=2026-02-01&limit=101')
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_INPUT')
  })
})

describe('hashRequest', () => {
  it('differs by path, same body', () => {
    const b = { cancelAmount: 1000, reason: 'x' }
    expect(hashRequest('POST', '/v1/payments/pay_a/cancel', b)).not.toBe(hashRequest('POST', '/v1/payments/pay_b/cancel', b))
  })

  it('same input → same hash', () => {
    expect(hashRequest('POST', '/a', { x: 1 })).toBe(hashRequest('POST', '/a', { x: 1 }))
  })
})

describe('fake card', () => {
  it('approves, declines, fails, delays, counts calls', async () => {
    const card = createFakeCard()
    expect(await card.approve({ amount: 1000 })).toMatchObject({ ok: true })
    expect(await card.approve({ amount: 1000, decline: true })).toEqual({ ok: false, code: 'CARD_DECLINED' })
    await expect(card.approve({ amount: 1000, fail: true })).rejects.toThrow('card network error')
    const start = Date.now()
    await card.approve({ amount: 1000, delayMs: 100 })
    expect(Date.now() - start).toBeGreaterThanOrEqual(95)
    expect(card.calls).toBe(4)
  })
})

describe.todo('✍️ Task 4·5·7: confirm / cancel / list')
