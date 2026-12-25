import { createHash } from 'node:crypto'
import type { Pool } from './db.ts'
import { HttpError, type ApiResult } from './http/errors.ts'

// 같은 키로 「다른 요청」이 왔는지 알아보는 지문. 경로를 넣어서, 같은 키·같은 본문으로 다른 결제를 취소하면 다르게 나온다
export function hashRequest(method: string, path: string, body: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify([method, path, body ?? null]))
    .digest('hex')
}

type IdempotencyRow = {
  key: string
  request_hash: string
  status: 'processing' | 'done'
  response_status: number | null
  response_body: unknown
}

// ✍️ Task 4: 멱등성 키로 work()를 한 번만 실행한다. ??? 를 채운다.
export async function runIdempotent(
  pool: Pool,
  key: string,
  requestHash: string,
  work: () => Promise<ApiResult>,
): Promise<ApiResult> {
  // 1. 키 자리를 먼저 차지한다. 이미 있는 키면 아무것도 안 들어가고 rowCount가 0이다.
  //    (두 요청이 동시에 와도 PRIMARY KEY 때문에 한쪽만 들어간다 → 메모리 플래그가 필요 없다)
  const inserted = await pool.query(
    `INSERT INTO idempotency_keys (key, request_hash, status) VALUES ($1, $2, 'processing')
     ON CONFLICT (key) DO NOTHING`,
    [key, requestHash],
  )

  if (inserted.rowCount === 0) {
    // 2. 이미 있는 키: 저장된 행을 보고 판단한다
    const { rows } = await pool.query<IdempotencyRow>('SELECT * FROM idempotency_keys WHERE key = $1', [key])
    const saved = rows[0]
    // (그 사이 첫 요청이 거절되어 행이 지워졌을 수 있다)
    if (!saved) throw new HttpError(409, 'IDEMPOTENCY_IN_PROGRESS', '같은 요청을 처리하고 있습니다')
    if (saved.request_hash !== requestHash)
      throw new HttpError(422, 'IDEMPOTENCY_KEY_REUSED', '같은 키로 다른 요청을 보낼 수 없습니다')
    if (saved.status === 'processing')
      throw new HttpError(409, 'IDEMPOTENCY_IN_PROGRESS', '같은 요청을 처리하고 있습니다')
    return { status: saved.response_status!, body: saved.response_body }
  }

  // 3. 처음 온 키: 실제 일을 한다
  let result: ApiResult
  try {
    result = await work()
  } catch (e) {
    // 처리 전 거절(HttpError)·장애는 저장하지 않는다 → 올바른 요청이 다시 오면 처리된다
    await pool.query('DELETE FROM idempotency_keys WHERE key = $1', [key])
    throw e
  }

  // 4. 처리 끝난 결과를 저장한다 (성공, 카드 거절 402)
  await pool.query('UPDATE idempotency_keys SET status = $4, response_status = $2, response_body = $3 WHERE key = $1', [
    key,
    result.status,
    result.body,
    'done',
  ])
  return result
}
