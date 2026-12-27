import express, { type Express, type Request, type Response } from 'express'
import type { pino } from 'pino'
import { pinoHttp } from 'pino-http'
import { createFakeCard, type CardNetwork } from './card/fakeCard.ts'
import type { Pool } from './db.ts'
import { errorHandler } from './http/errors.ts'
import { createLogger } from './logger.ts'
import { paymentsRouter } from './payments/routes.ts'

export type AppDeps = { pool: Pool; card?: CardNetwork; logger?: pino.Logger }

// 등급: 2xx와 402(카드 거절, 정상적인 업무 결과) → info, 그 밖의 4xx → warn, 5xx → error
function levelFor(status: number): pino.Level {
  if (status >= 500) return 'error'
  if (status >= 400 && status !== 402) return 'warn'
  return 'info'
}

// 요청이 끝날 때 남기는 필드. route는 실제 경로가 아니라 패턴(/v1/payments/:paymentKey/cancel)이라 값 종류가 늘지 않는다
function requestFields(req: Request, res: Response) {
  return {
    method: req.method,
    route: req.route ? req.baseUrl + req.route.path : req.path,
    status: res.statusCode,
    code: res.locals.code as string | undefined,
    paymentKey: res.locals.paymentKey as string | undefined,
  }
}

export function createApp({ pool, card = createFakeCard(), logger = createLogger() }: AppDeps): Express {
  const app = express()
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === '/health' },
      customLogLevel: (_req, res, err) => (err ? 'error' : levelFor(res.statusCode)),
      customSuccessMessage: () => 'request',
      customErrorMessage: () => 'request',
      customAttributeKeys: { responseTime: 'durationMs' },
      // req·res 객체 통째로는 남기지 않고, 필요한 값만 평평하게 남긴다
      serializers: { req: () => undefined, res: () => undefined },
      customSuccessObject: (req, res, val) => ({ ...val, ...requestFields(req as Request, res as Response) }),
      // 5xx면 pino-http가 'failed with status code 502' 가짜 Error(로거 내부 스택)를 val.err에 넣는다. 진짜 원인은 code와
      // errorHandler의 'unhandled error' 줄에 있으니 빼고 응답 시간만 남긴다
      customErrorObject: (req, res, _err, val) => ({ durationMs: val.durationMs, ...requestFields(req as Request, res as Response) }),
    }),
  )
  app.use(express.json())

  app.get('/health', async (_req, res) => {
    await pool.query('SELECT 1')
    res.json({ ok: true, db: true })
  })
  app.use(paymentsRouter({ pool, card }))

  app.use(errorHandler)
  return app
}
