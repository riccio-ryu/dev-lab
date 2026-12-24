import { getOrder } from '@/server/orders'
import { respond } from '@/server/respond'
import { getStore } from '@/server/store'

export async function GET(_request: Request, ctx: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await ctx.params
  return respond(() => getOrder(getStore(), orderId))
}
