import { resetStore } from '@/server/store'

// 시나리오를 처음부터 다시 해 보려고 저장소를 시드 상태로 되돌린다
export async function POST() {
  resetStore()
  return new Response(null, { status: 204 })
}
