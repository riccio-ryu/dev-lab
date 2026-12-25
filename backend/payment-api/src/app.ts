import express, { type Express } from 'express'
import { createFakeCard, type CardNetwork } from './card/fakeCard.ts'
import type { Pool } from './db.ts'
import { errorHandler } from './http/errors.ts'
import { paymentsRouter } from './payments/routes.ts'

export type AppDeps = { pool: Pool; card?: CardNetwork }

export function createApp({ pool, card = createFakeCard() }: AppDeps): Express {
  const app = express()
  app.use(express.json())

  app.get('/health', async (_req, res) => {
    await pool.query('SELECT 1')
    res.json({ ok: true, db: true })
  })
  app.use(paymentsRouter({ pool, card }))

  app.use(errorHandler)
  return app
}
