import type { Variant } from './events'

export const VISITOR_COOKIE = 'visitor_id'
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 30 // 30일

// 실험마다 쿠키를 따로 둬서 두 실험의 그룹이 섞이지 않게 한다
export const EXPERIMENTS = {
  server: { name: 'server-button', cookie: 'ab_server' },
  client: { name: 'client-button', cookie: 'ab_client' },
} as const

export const BUTTON_LABEL: Record<Variant, string> = { A: '구매하기', B: '지금 바로 구매' }

// 브라우저에서만 쓴다 (document.cookie)
export function readBrowserCookie(name: string): string | undefined {
  const found = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`))
  return found?.slice(name.length + 1)
}

export function writeBrowserCookie(name: string, value: string): void {
  document.cookie = `${name}=${value}; path=/; max-age=${COOKIE_MAX_AGE}; samesite=lax`
}
