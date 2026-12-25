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

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ code: err.code, message: err.message })
    return
  }
  // express.json()이 잘못된 JSON 본문을 만나면 type 'entity.parse.failed'인 SyntaxError를 던진다
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ code: 'INVALID_JSON', message: '요청 본문이 올바른 JSON이 아닙니다' })
    return
  }
  // ✍️ 사용자가 아직 채우지 않은 함수
  if (err instanceof Error && err.message.startsWith('TODO: ✍️')) {
    res.status(501).json({ code: 'TODO', message: err.message })
    return
  }
  console.error(err)
  res.status(500).json({ code: 'INTERNAL', message: '서버 오류' })
}
