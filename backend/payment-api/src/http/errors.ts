import type { ErrorRequestHandler } from 'express'

// 서비스 함수가 돌려주는 값. 라우트가 그대로 HTTP 응답으로 바꾼다
export type ApiResult = { status: number; body: unknown }

// 처리 전 검사에서 거절할 때 던진다. 멱등성 키에 저장되지 않는다(runIdempotent가 키 행을 지운다)
export class HttpError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message = code) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
  }
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  // 요청 로그(pino-http)에 에러 코드가 남도록 res.locals에도 넣는다
  const reply = (status: number, code: string, message: string) => {
    res.locals.code = code
    res.status(status).json({ code, message })
  }
  if (err instanceof HttpError) {
    reply(err.status, err.code, err.message)
    return
  }
  // express.json()이 잘못된 JSON 본문을 만나면 type 'entity.parse.failed'인 SyntaxError를 던진다
  if (err?.type === 'entity.parse.failed') {
    reply(400, 'INVALID_JSON', '요청 본문이 올바른 JSON이 아닙니다')
    return
  }
  // 그 밖의 본문 오류(100kb 초과 → 413, 지원하지 않는 charset → 415 등)는 express가 정한 4xx 상태를 그대로 쓴다
  if (typeof err?.type === 'string' && typeof err?.status === 'number' && err.status >= 400 && err.status < 500) {
    const code = err.type === 'entity.too.large' ? 'PAYLOAD_TOO_LARGE' : 'INVALID_BODY'
    reply(err.status, code, '요청 본문을 읽을 수 없습니다')
    return
  }
  // ✍️ 사용자가 아직 채우지 않은 함수
  if (err instanceof Error && err.message.startsWith('TODO: ✍️')) {
    reply(501, 'TODO', err.message)
    return
  }
  req.log.error({ err }, 'unhandled error')
  reply(500, 'INTERNAL', '서버 오류')
}
