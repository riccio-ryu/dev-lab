import express, { type Express } from 'express'
import type { Pool } from './db.ts'
import { errorHandler } from './http/errors.ts'

export type AppDeps = { pool: Pool }

export function createApp({ pool }: AppDeps): Express {
  const app = express()
  app.use(express.json())

  app.get('/health', async (_req, res) => {
    await pool.query('SELECT 1')
    res.json({ ok: true, db: true })
  })

  app.use(errorHandler)
  return app
}
