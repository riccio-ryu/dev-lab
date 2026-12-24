import { isTodoError } from '@/lib/todo'
import type { ApiResult } from '@/lib/types'
import { fail } from './errors'

// 서버 함수(ApiResult)를 HTTP 응답으로 바꾼다. ✍️ 미구현 함수가 던진 TODO 에러는 501로 돌려준다.
export async function respond(run: () => ApiResult | Promise<ApiResult>): Promise<Response> {
  let result: ApiResult
  try {
    result = await run()
  } catch (e) {
    if (!isTodoError(e)) throw e
    result = fail(501, 'TODO', (e as Error).message)
  }
  if (result.status === 204) return new Response(null, { status: 204 })
  return Response.json(result.body, { status: result.status })
}

export function requireIdempotencyKey(request: Request): string | Response {
  const key = request.headers.get('Idempotency-Key')
  if (key) return key
  return Response.json({ code: 'IDEMPOTENCY_KEY_REQUIRED', message: 'Idempotency-Key 헤더가 필요합니다' }, { status: 400 })
}
