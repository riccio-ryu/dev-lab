import type { Pool } from '../db.ts'
import type { ApiResult } from '../http/errors.ts'

// ✍️ Task 5: 부분·전체 취소. 한 트랜잭션 안에서 잔액 확인·차감 + 이력 INSERT
export async function cancelPayment(
  pool: Pool,
  paymentKey: string,
  input: { cancelAmount?: number; reason: string },
): Promise<ApiResult> {
  void pool, paymentKey, input
  throw new Error('TODO: ✍️ cancelPayment')
}
