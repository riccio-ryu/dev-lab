import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { makeTestApp } from './helpers.ts'

const { app, pool } = makeTestApp()
afterAll(() => pool.end())

describe('GET /health', () => {
  it('200 with db: true', async () => {
    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true, db: true })
  })
})
