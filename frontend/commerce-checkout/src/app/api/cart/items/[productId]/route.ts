import { setQuantity } from '@/server/cart'
import { respond } from '@/server/respond'
import { getStore } from '@/server/store'

export async function PATCH(request: Request, ctx: { params: Promise<{ productId: string }> }) {
  const { productId } = await ctx.params
  const { quantity } = (await request.json()) as { quantity: number }
  return respond(() => setQuantity(getStore(), productId, quantity))
}
