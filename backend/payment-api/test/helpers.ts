import type { Express } from 'express'
import request from 'supertest'
import { createApp } from '../src/app.ts'
import { createFakeCard, type CardNetwork } from '../src/card/fakeCard.ts'
import { createPool, type Pool } from '../src/db.ts'

export function makeTestApp(opts: { poolMax?: number } = {}): { app: Express; pool: Pool; card: CardNetwork } {
  const pool = createPool(process.env.DATABASE_URL_TEST!, opts.poolMax)
  const card = createFakeCard()
  return { app: createApp({ pool, card }), pool, card }
}

// 테스트마다 데이터를 비운다. 스키마가 아직 없으면 건너뛴다
export async function resetDb(pool: Pool): Promise<void> {
  const { rows } = await pool.query<{ exists: boolean }>("SELECT to_regclass('payments') IS NOT NULL AS exists")
  if (!rows[0].exists) return
  await pool.query('TRUNCATE payments, payment_cancels, idempotency_keys RESTART IDENTITY CASCADE')
}

let seq = 0
// 결제를 만들고 승인까지 한 상태 (✍️ Task 4 승인이 구현된 뒤 동작)
export async function approvedPayment(app: Express, amount = 50000): Promise<{ paymentKey: string; orderId: string }> {
  const orderId = `order_${Date.now()}_${++seq}`
  const created = await request(app).post('/v1/payments').send({ orderId, orderName: '테스트 상품', amount })
  const paymentKey = created.body.paymentKey as string
  const confirmed = await request(app)
    .post('/v1/payments/confirm')
    .set('Idempotency-Key', `confirm_${paymentKey}`)
    .send({ paymentKey, orderId, amount })
  if (confirmed.status !== 200) throw new Error(`approvedPayment: 승인 실패 ${confirmed.status} ${JSON.stringify(confirmed.body)}`)
  return { paymentKey, orderId }
}
