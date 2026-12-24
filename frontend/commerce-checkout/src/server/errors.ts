import type { ApiResult } from '@/lib/types'

export function fail(status: number, code: string, message = code): ApiResult {
  return { status, body: { code, message } }
}
