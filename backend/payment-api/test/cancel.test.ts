import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { approvedPayment, makeTestApp, resetDb } from './helpers.ts'

// ── 준비물 (그대로 쓰면 된다) ─────────────────────────────
const { app, pool } = makeTestApp()
beforeEach(() => resetDb(pool))
afterAll(() => pool.end())

function cancel(paymentKey: string, key: string, body: object) {
  return request(app).post(`/v1/payments/${paymentKey}/cancel`).set('Idempotency-Key', key).send(body)
}
// ─────────────────────────────────────────────────────────

describe('POST /v1/payments/:paymentKey/cancel', () => {
  it('partial 30000 → 200, balance 20000, PARTIAL_CANCELED, 1 cancel', async () => {
    const { paymentKey } = await approvedPayment(app, 50000)
    const res = await cancel(paymentKey, 'c1', { cancelAmount: 30000, reason: '고객 요청' })
    expect(res.status).toBe(200)
    expect(res.body.balanceAmount).toBe(20000)
    expect(res.body.status).toBe('PARTIAL_CANCELED')
    expect(res.body.cancels).toHaveLength(1)
  })

  it('full (no cancelAmount) → CANCELED, balance 0', async () => {
    const { paymentKey } = await approvedPayment(app, 50000)
    const res = await cancel(paymentKey, 'c1', { reason: '고객 요청' })
    expect(res.body.status).toBe('CANCELED')
    expect(res.body.balanceAmount).toBe(0)
  })

  it('exceeds balance → 400 CANCEL_AMOUNT_EXCEEDED', async () => {
    const { paymentKey } = await approvedPayment(app, 50000)
    const res = await cancel(paymentKey, 'c1', { cancelAmount: 60000, reason: '고객 요청' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('CANCEL_AMOUNT_EXCEEDED')
  })

  it('concurrent 30000 × 2 (different keys) → one 200 one 400, balance 20000, 1 cancel', async () => {
    const { paymentKey } = await approvedPayment(app, 50000)
    // Promise.all: 두 요청을 동시에 출발시킨다
    const [a, b] = await Promise.all([
      cancel(paymentKey, 'c1', { cancelAmount: 30000, reason: '고객 요청' }),
      cancel(paymentKey, 'c2', { cancelAmount: 30000, reason: '고객 요청' }),
    ])
    expect([a.status, b.status].sort()).toEqual([200, 400])
    const payment = await request(app).get(`/v1/payments/${paymentKey}`)
    expect(payment.body.balanceAmount).toBe(20000)
    expect(payment.body.cancels).toHaveLength(1)
  })

  it('same cancel key twice → deducted once', async () => {
    const { paymentKey } = await approvedPayment(app, 50000)
    await cancel(paymentKey, 'c1', { cancelAmount: 10000, reason: '고객 요청' })
    const second = await cancel(paymentKey, 'c1', { cancelAmount: 10000, reason: '고객 요청' })
    expect(second.status).toBe(200)
    expect(second.body.balanceAmount).toBe(40000)
  })

  it('same key + same body on another payment → 422', async () => {
    const a = await approvedPayment(app, 50000)
    const b = await approvedPayment(app, 50000)
    await cancel(a.paymentKey, 'c1', { cancelAmount: 10000, reason: '고객 요청' })
    const res = await cancel(b.paymentKey, 'c1', { cancelAmount: 10000, reason: '고객 요청' })
    expect(res.status).toBe(422)
    expect(res.body.code).toBe('IDEMPOTENCY_KEY_REUSED')
  })

  it('cancel READY payment → 409 PAYMENT_NOT_CANCELABLE', async () => {
    const created = await request(app)
      .post('/v1/payments')
      .send({ orderId: 'order_ready', orderName: 'x', amount: 50000 })
    const res = await cancel(created.body.paymentKey, 'c1', { reason: '고객 요청' })
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('PAYMENT_NOT_CANCELABLE')
  })

  it('pool survives failed cancels', async () => {
    // 연결을 2개만 가진 앱. 실패할 때 연결을 안 돌려주면 세 번째부터 영원히 기다린다
    const small = makeTestApp({ poolMax: 2 })
    try {
      const { paymentKey } = await approvedPayment(small.app, 50000)
      for (let i = 0; i < 5; i++) {
        const res = await request(small.app)
          .post(`/v1/payments/${paymentKey}/cancel`)
          .set('Idempotency-Key', `over_${i}`)
          .send({ cancelAmount: 60000, reason: '초과' })
        expect(res.status).toBe(400)
      }
      const health = await request(small.app).get('/health')
      expect(health.status).toBe(200)
    } finally {
      await small.pool.end()
    }
  }, 10_000)
})
