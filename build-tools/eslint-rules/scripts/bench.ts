// 같은 위반 예제(examples/bad)에 도구 4개를 돌려 걸린 시간을 비교한다.
// 각 명령을 1번 데우고(캐시·JIT) 5번 재서 중앙값을 낸다. lint 에러가 있으면 종료 코드가 1이지만 시간만 본다.
import { spawnSync } from 'node:child_process'

// npx는 매번 패키지를 찾느라 수백 ms가 더 든다. 설치된 실행 파일을 직접 부른다.
const bin = (name: string) => `node_modules/.bin/${name}`

const RUNS = 5

const commands: Record<string, string[]> = {
  'ESLint (+플러그인 4개, 커스텀 룰)': [bin('eslint'), '--no-ignore', 'examples/bad'],
  'Oxlint (+같은 플러그인, JS 커스텀 룰)': [bin('oxlint'), 'examples/bad'],
  'Biome lint (+GritQL 플러그인)': [bin('biome'), 'lint', 'examples/bad'],
  'Prettier --check (포맷만)': [bin('prettier'), '--check', 'examples/bad'],
  'Biome format (포맷만)': [bin('biome'), 'format', 'examples/bad'],
}

function timeOnce([cmd, ...args]: string[]): number {
  const start = performance.now()
  spawnSync(cmd, args, { stdio: 'ignore' })
  return performance.now() - start
}

const rows = Object.entries(commands).map(([name, command]) => {
  timeOnce(command)
  const times = Array.from({ length: RUNS }, () => timeOnce(command)).sort((a, b) => a - b)
  return { 도구: name, '중앙값(ms)': Math.round(times[Math.floor(RUNS / 2)]) }
})

console.table(rows)
console.log('프로세스 시작 비용이 포함된 시간이다. 파일이 5개뿐이라 도구 자체 속도보다 시작 비용(특히 Node로 도는 ESLint·Prettier)이 크게 보인다.')
