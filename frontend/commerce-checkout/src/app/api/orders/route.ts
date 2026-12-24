import { createOrder, type CreateOrderInput } from '@/server/orders'
import { requireIdempotencyKey, respond } from '@/server/respond'
import { getStore } from '@/server/store'

export async function POST(request: Request) {
  const key = requireIdempotencyKey(request)
  if (key instanceof Response) return key
  const input = (await request.json()) as CreateOrderInput
  return respond(() => createOrder(getStore(), key, input))
}
