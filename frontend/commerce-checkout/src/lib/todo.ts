// ✍️ 사용자가 아직 채우지 않은 함수는 'TODO: ✍️ <이름>' 에러를 던진다
export function isTodoError(e: unknown): boolean {
  return e instanceof Error && e.message.startsWith('TODO: ✍️')
}
