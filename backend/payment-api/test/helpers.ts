import type { Express } from 'express'
import { createApp } from '../src/app.ts'
import { createPool, type Pool } from '../src/db.ts'

export function makeTestApp(opts: { poolMax?: number } = {}): { app: Express; pool: Pool } {
  const pool = createPool(process.env.DATABASE_URL_TEST!, opts.poolMax)
  return { app: createApp({ pool }), pool }
}

// 테스트마다 데이터를 비운다. 스키마(✍️ Task 2)가 아직 없으면 건너뛴다
export async function resetDb(pool: Pool): Promise<void> {
  const { rows } = await pool.query<{ exists: boolean }>("SELECT to_regclass('payments') IS NOT NULL AS exists")
  if (!rows[0].exists) return
  await pool.query('TRUNCATE payments, payment_cancels, idempotency_keys RESTART IDENTITY CASCADE')
}
