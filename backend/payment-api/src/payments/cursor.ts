import { HttpError } from '../http/errors.ts'

// requestedAt은 DB가 준 문자열(requested_at::text) 그대로 담는다.
// JS Date로 바꾸면 밀리초까지만 남아 Postgres의 마이크로초가 잘리고, 페이지 사이에 빠짐·중복이 생긴다.
export type Cursor = { requestedAt: string; paymentKey: string }

export function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url')
}

export function decodeCursor(s: string): Cursor {
  try {
    const c = JSON.parse(Buffer.from(s, 'base64url').toString('utf8'))
    // requestedAt이 날짜로 읽히지 않으면 DB가 22007 에러를 내서 500이 된다 → 여기서 400으로 거른다
    const valid =
      typeof c?.requestedAt === 'string' &&
      typeof c?.paymentKey === 'string' &&
      !Number.isNaN(new Date(c.requestedAt).getTime())
    if (valid) return c
  } catch {
    // 아래에서 400
  }
  throw new HttpError(400, 'INVALID_CURSOR', 'cursor가 올바르지 않습니다')
}
