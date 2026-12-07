// data/events.json에 쌓인 노출·클릭으로 실험마다 전환율과 z-검정 결과를 찍는다.
import { EVENTS_FILE, readEvents, summarize } from '../src/lib/events'
import { EXPERIMENTS } from '../src/lib/cookies'
import { conversionRate, zTest } from '../src/lib/stats'

const percent = (rate: number) => `${(rate * 100).toFixed(1)}%`

const events = await readEvents(EVENTS_FILE)

for (const { name } of Object.values(EXPERIMENTS)) {
  console.log(`\n## ${name}`)
  const result = summarize(events, name)
  if (result.A.exposures + result.B.exposures === 0) {
    console.log('이벤트 없음')
    continue
  }

  console.log('| 그룹 | 노출 | 클릭 | 전환율 |')
  console.log('| --- | --- | --- | --- |')
  for (const variant of ['A', 'B'] as const) {
    const { exposures, clicks } = result[variant]
    console.log(`| ${variant} | ${exposures} | ${clicks} | ${percent(conversionRate(clicks, exposures))} |`)
  }

  const { z, p } = zTest(result.A, result.B)
  console.log(`\nz = ${z.toFixed(3)}, p = ${p.toFixed(4)}`)
  console.log(p < 0.05 ? 'p < 0.05 → 차이가 있다고 볼 만함' : 'p ≥ 0.05 → 우연일 수 있음 (차이가 있다고 보기 어렵다)')
}
