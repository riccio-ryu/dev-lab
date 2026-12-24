import { authorize, type AuthorizeInput } from '@/server/orders'
import { respond } from '@/server/respond'
import { getStore } from '@/server/store'

export async function POST(request: Request) {
  const input = (await request.json()) as AuthorizeInput
  return respond(() => authorize(getStore(), input))
}
