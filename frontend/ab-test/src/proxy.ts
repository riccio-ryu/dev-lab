import { NextResponse, type NextRequest } from 'next/server'
import { COOKIE_MAX_AGE, EXPERIMENTS, VISITOR_COOKIE } from './lib/cookies'
import { assignVariant, newVisitorId, readVariant } from './lib/variant'

// 서버 분기: 페이지를 그리기 전, 요청 단계에서 그룹을 정한다
export function proxy(request: NextRequest) {
  const toSet: Record<string, string> = {}

  // 쿠키가 없거나 빈 값(visitor_id=)이면 새로 만들어 저장한다. has()로만 보면 빈 값이 영영 고쳐지지 않는다
  let visitorId = request.cookies.get(VISITOR_COOKIE)?.value
  if (!visitorId) {
    visitorId = newVisitorId()
    toSet[VISITOR_COOKIE] = visitorId
  }

  if (request.nextUrl.pathname === '/server') {
    const { name, cookie } = EXPERIMENTS.server
    // 쿠키가 없거나 조작된 값(ab_server=C 등)이면 다시 정한다
    if (readVariant(request.cookies.get(cookie)?.value) === null) toSet[cookie] = assignVariant(visitorId, name)
  }

  // 요청 쿠키에도 넣어야 첫 방문 요청에서 페이지의 cookies()가 새 값을 읽는다.
  // 응답 쿠키(Set-Cookie)만 넣으면 브라우저에는 저장되지만, 이번 요청의 페이지는 빈 값을 본다
  for (const [key, value] of Object.entries(toSet)) request.cookies.set(key, value)
  const response = NextResponse.next({ request: { headers: request.headers } })
  for (const [key, value] of Object.entries(toSet)) {
    response.cookies.set({ name: key, value, path: '/', maxAge: COOKIE_MAX_AGE, sameSite: 'lax' })
  }
  return response
}

export const config = { matcher: ['/server', '/client'] }
