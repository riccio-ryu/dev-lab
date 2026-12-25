import { createHash } from 'node:crypto'
import type { Pool } from './db.ts'
import type { ApiResult } from './http/errors.ts'

// 같은 키로 「다른 요청」이 왔는지 알아보는 지문. 경로를 넣어서, 같은 키·같은 본문으로 다른 결제를 취소하면 다르게 나온다
export function hashRequest(method: string, path: string, body: unknown): string {
  return createHash('sha256').update(JSON.stringify([method, path, body ?? null])).digest('hex')
}

// ✍️ Task 4: 멱등성 키로 work()를 한 번만 실행한다.
// 처리 끝난 결과(work가 돌려준 값)는 저장해 다시 돌려주고, work가 throw하면(처리 전 거절) 키 행을 지운다.
export async function runIdempotent(
  pool: Pool,
  key: string,
  requestHash: string,
  work: () => Promise<ApiResult>,
): Promise<ApiResult> {
  void pool, key, requestHash, work
  throw new Error('TODO: ✍️ runIdempotent')
}
