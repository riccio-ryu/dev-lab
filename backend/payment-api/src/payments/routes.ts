import { Router, type Request, type Response } from 'express'
import type { CardNetwork } from '../card/fakeCard.ts'
import type { Pool } from '../db.ts'
import type { ApiResult } from '../http/errors.ts'
import { parseCancel, parseConfirm, parseCreate, parseListQuery, requireIdempotencyKey } from '../http/validate.ts'
import { hashRequest, runIdempotent } from '../idempotency.ts'
import { cancelPayment } from './cancel.ts'
import { confirmPayment, type CardOptions } from './confirm.ts'
import { createPayment } from './create.ts'
import { decodeCursor } from './cursor.ts'
import { getPayment } from './get.ts'
import { listPayments } from './list.ts'

function send(res: Response, result: ApiResult) {
  // 요청 로그에 남길 값: 에러 코드(402 거절처럼 정상 응답 안의 code 포함), 결제 키
  const body = result.body as { code?: unknown; paymentKey?: unknown } | null
  if (typeof body?.code === 'string') res.locals.code = body.code
  if (typeof body?.paymentKey === 'string') res.locals.paymentKey = body.paymentKey
  res.status(result.status).json(result.body)
}

// 실패해도 로그에 결제 키가 남도록 요청에서 먼저 넣어 둔다
function notePaymentKey(res: Response, key: unknown) {
  if (typeof key === 'string') res.locals.paymentKey = key
}

// 실험용: 카드사 상황을 헤더로 만든다 (X-Fake-Card: decline | fail, X-Fake-Card-Delay: ms)
function cardOptions(req: Request): CardOptions {
  const mode = req.get('X-Fake-Card')
  const delay = Number(req.get('X-Fake-Card-Delay') ?? 0)
  return { decline: mode === 'decline', fail: mode === 'fail', delayMs: Number.isFinite(delay) && delay > 0 ? delay : 0 }
}

function requestHash(req: Request): string {
  return hashRequest(req.method, req.originalUrl.split('?')[0], req.body)
}

export function paymentsRouter({ pool, card }: { pool: Pool; card: CardNetwork }): Router {
  const r = Router()

  r.post('/v1/payments', async (req, res) => send(res, await createPayment(pool, parseCreate(req.body))))

  r.post('/v1/payments/confirm', async (req, res) => {
    notePaymentKey(res, req.body?.paymentKey)
    const key = requireIdempotencyKey(req.get('Idempotency-Key'))
    const input = parseConfirm(req.body)
    const opts = cardOptions(req)
    send(res, await runIdempotent(pool, key, requestHash(req), () => confirmPayment(pool, card, input, opts)))
  })

  r.post('/v1/payments/:paymentKey/cancel', async (req, res) => {
    notePaymentKey(res, req.params.paymentKey)
    const key = requireIdempotencyKey(req.get('Idempotency-Key'))
    const input = parseCancel(req.body)
    const { paymentKey } = req.params
    send(res, await runIdempotent(pool, key, requestHash(req), () => cancelPayment(pool, paymentKey, input)))
  })

  r.get('/v1/payments', async (req, res) => {
    const q = parseListQuery(req.query as Record<string, unknown>)
    send(res, await listPayments(pool, { ...q, cursor: q.cursor ? decodeCursor(q.cursor) : undefined }))
  })

  r.get('/v1/payments/:paymentKey', async (req, res) => {
    notePaymentKey(res, req.params.paymentKey)
    send(res, await getPayment(pool, req.params.paymentKey))
  })

  return r
}
