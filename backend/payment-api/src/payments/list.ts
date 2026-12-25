import type { Pool } from '../db.ts'
import type { ApiResult } from '../http/errors.ts'
import { encodeCursor, type Cursor } from './cursor.ts'
import { toPaymentResponse, type PaymentRow } from './response.ts'

// ✍️ Task 7: 기간 검색. 최신순, cursor 페이지네이션. ??? 를 채운다.
// 응답: { items: 결제[], nextCursor: 다음 페이지 cursor | null }
export async function listPayments(
  pool: Pool,
  q: { from: Date; to: Date; status?: string; limit: number; cursor?: Cursor },
): Promise<ApiResult> {
  // 조건과 파라미터를 하나씩 붙인다 ($1, $2, ... 번호는 params 길이로 정한다)
  const params: unknown[] = [q.from, q.to]
  let where = 'requested_at >= $1 AND requested_at < $2'

  if (q.status) {
    params.push(q.status)
    where += ` AND status = $${params.length}`
  }

  if (q.cursor) {
    // 「지난 페이지 마지막 행보다 뒤(= 더 옛날)」. 시각이 같으면 payment_key로 순서를 가른다
    params.push(q.cursor.requestedAt, q.cursor.paymentKey)
    where += ` AND (requested_at, payment_key) < ($${params.length - 1}::timestamptz, $${params.length})`
  }

  // 한 건 더 가져와서 다음 페이지가 있는지 본다
  params.push(q.limit + 1)
  const { rows } = await pool.query<PaymentRow & { requested_at_text: string }>(
    `SELECT *, requested_at::text AS requested_at_text
       FROM payments
      WHERE ${where}
      ORDER BY requested_at DESC, payment_key DESC
      LIMIT $${params.length}`,
    params,
  )

  const hasMore = rows.length > q.limit
  const page = hasMore ? rows.slice(0, q.limit) : rows
  const last = page.at(-1)

  return {
    status: 200,
    body: {
      items: page.map((r) => toPaymentResponse(r, [])), // 목록에는 취소 이력을 넣지 않는다
      // cursor에는 JS Date가 아니라 DB가 준 문자열(마이크로초까지)을 그대로 담는다
      nextCursor:
        hasMore && last ? encodeCursor({ requestedAt: last.requested_at_text, paymentKey: last.payment_key }) : null,
    },
  }
}
