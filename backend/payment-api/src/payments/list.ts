import type { Pool } from '../db.ts'
import type { ApiResult } from '../http/errors.ts'
import type { Cursor } from './cursor.ts'

// ✍️ Task 7: 기간 검색. 최신순, cursor 페이지네이션 → { items, nextCursor }
export async function listPayments(
  pool: Pool,
  q: { from: Date; to: Date; status?: string; limit: number; cursor?: Cursor },
): Promise<ApiResult> {
  void pool, q
  throw new Error('TODO: ✍️ listPayments')
}
