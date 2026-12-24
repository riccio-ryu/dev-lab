import { getCart } from '@/server/cart'
import { respond } from '@/server/respond'
import { getStore } from '@/server/store'

export async function GET() {
  return respond(() => ({ status: 200, body: getCart(getStore()) }))
}
