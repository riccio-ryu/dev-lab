import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTestApp, resetDb } from './helpers.ts'

// ── 준비물 (그대로 쓰면 된다) ─────────────────────────────
const { app, pool, card } = makeTestApp()
beforeEach(async () => {
  await resetDb(pool)
  card.calls = 0
})
afterAll(() => pool.end())

// READY 결제 하나를 만들고, 승인 요청에 쓸 본문을 돌려준다
async function readyPayment(amount = 50000) {
  const orderId = `order_${crypto.randomUUID()}`
  const res = await request(app).post('/v1/payments').send({ orderId, orderName: '티셔츠 외 1건', amount })
  return { paymentKey: res.body.paymentKey as string, orderId, amount }
}

// 승인 요청. headers에 'X-Fake-Card': 'decline' 같은 실험용 헤더를 넣을 수 있다
function confirm(key: string, body: object, headers: Record<string, string> = {}) {
  return request(app).post('/v1/payments/confirm').set('Idempotency-Key', key).set(headers).send(body)
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
// ─────────────────────────────────────────────────────────

describe('POST /v1/payments/confirm', () => {
  it('confirm → 200 APPROVED, approvedAt set', async () => {
    const p = await readyPayment()
    const res = await confirm('k1', p)
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('APPROVED')
    expect(res.body.approvedAt).not.toBeNull()
  })

  it('amount mismatch → 400, then same key correct → 200', async () => {
    const p = await readyPayment()
    const bad = await confirm('k1', { ...p, amount: p.amount + 1000 })
    expect(bad.status).toBe(400)
    expect(bad.body.code).toBe('PAYMENT_MISMATCH')
    // 처리 전 거절은 저장하지 않으므로, 같은 키로 올바르게 다시 보내면 승인된다
    const good = await confirm('k1', p)
    expect(good.status).toBe(200)
  })

  it('same key twice → same body, card called once', async () => {
    const p = await readyPayment()
    const first = await confirm('k1', p)
    const second = await confirm('k1', p)
    expect(second.body).toEqual(first.body)
    expect(card.calls).toBe(1)
  })

  it('same key while processing → 409 IDEMPOTENCY_IN_PROGRESS', async () => {
    const p = await readyPayment()
    // 첫 요청은 카드사에서 300ms 붙잡혀 있다. 기다리지 않고(await 없이) 보낸다
    // supertest는 await(또는 .then)를 해야 요청을 실제로 보낸다 → .then()으로 바로 출발시킨다
    const first = confirm('k1', p, { 'X-Fake-Card-Delay': '300' }).then((res) => res)
    await sleep(50)
    const second = await confirm('k1', p)
    expect(second.status).toBe(409)
    expect(second.body.code).toBe('IDEMPOTENCY_IN_PROGRESS')
    expect((await first).status).toBe(200)
  })

  it('same key, different body → 422 IDEMPOTENCY_KEY_REUSED', async () => {
    const p = await readyPayment()
    await confirm('k1', p)
    const other = await readyPayment()
    const res = await confirm('k1', other)
    expect(res.status).toBe(422)
    expect(res.body.code).toBe('IDEMPOTENCY_KEY_REUSED')
  })

  it('decline → 402 CARD_DECLINED, ABORTED, same key → 402 again, card called once', async () => {
    const p = await readyPayment()
    const first = await confirm('k1', p, { 'X-Fake-Card': 'decline' })
    expect(first.status).toBe(402)
    expect(first.body.code).toBe('CARD_DECLINED')
    const payment = await request(app).get(`/v1/payments/${p.paymentKey}`)
    expect(payment.body.status).toBe('ABORTED')
    // 거절도 「카드사까지 다녀온 결과」라서 저장된다 → 다시 보내도 카드사를 부르지 않는다
    const again = await confirm('k1', p)
    expect(again.status).toBe(402)
    expect(card.calls).toBe(1)
  })

  it('already APPROVED, new key → 409 PAYMENT_NOT_READY', async () => {
    const p = await readyPayment()
    await confirm('k1', p)
    const res = await confirm('k2', p)
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('PAYMENT_NOT_READY')
  })

  it('card error → 502, stays IN_PROGRESS; retry with new key → 409 PAYMENT_IN_PROGRESS', async () => {
    const p = await readyPayment()
    const first = await confirm('k1', p, { 'X-Fake-Card': 'fail' })
    expect(first.status).toBe(502)
    expect(first.body.code).toBe('CARD_UNAVAILABLE')
    const payment = await request(app).get(`/v1/payments/${p.paymentKey}`)
    expect(payment.body.status).toBe('IN_PROGRESS')
    const retry = await confirm('k2', p)
    expect(retry.status).toBe(409)
    expect(retry.body.code).toBe('PAYMENT_IN_PROGRESS')
  })
})
