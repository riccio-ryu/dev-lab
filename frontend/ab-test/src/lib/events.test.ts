import { mkdtemp, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { appendEvent, parseEvent, readEvents, summarize, type AbEvent } from './events'

const ev = (
  variant: 'A' | 'B',
  type: 'exposure' | 'click',
  visitorId: string,
  experiment = 'server-button',
): AbEvent => ({
  experiment,
  variant,
  type,
  visitorId,
  at: '2026-12-07T00:00:00.000Z',
})

describe('parseEvent', () => {
  it('허용값이 아니면 null', () => {
    expect(parseEvent({ experiment: 'server-button', variant: 'C', type: 'click', visitorId: 'v1' })).toBeNull()
    expect(parseEvent({ experiment: 'server-button', variant: 'A', type: 'view', visitorId: 'v1' })).toBeNull()
    expect(parseEvent({ variant: 'A', type: 'click', visitorId: 'v1' })).toBeNull()
    expect(parseEvent('hello')).toBeNull()
    expect(parseEvent(null)).toBeNull()
  })

  it('올바르면 at을 채워 돌려준다', () => {
    const e = parseEvent({ experiment: 'server-button', variant: 'A', type: 'click', visitorId: 'v1' })
    expect(e?.variant).toBe('A')
    expect(typeof e?.at).toBe('string')
  })
})

describe('summarize', () => {
  it('같은 방문자의 노출·클릭이 여러 번 와도 한 번으로 센다', () => {
    const events = [
      ev('A', 'exposure', 'v1'),
      ev('A', 'exposure', 'v1'),
      ev('A', 'exposure', 'v1'),
      ev('A', 'click', 'v1'),
      ev('A', 'click', 'v1'),
      ev('A', 'exposure', 'v2'),
      ev('B', 'exposure', 'v3'),
      ev('B', 'click', 'v3'),
      ev('A', 'exposure', 'v9', 'client-button'),
    ]
    expect(summarize(events, 'server-button')).toEqual({
      A: { exposures: 2, clicks: 1 },
      B: { exposures: 1, clicks: 1 },
    })
  })

  it('노출 없이 들어온 클릭은 세지 않는다', () => {
    expect(summarize([ev('A', 'click', 'v1')], 'server-button')).toEqual({
      A: { exposures: 0, clicks: 0 },
      B: { exposures: 0, clicks: 0 },
    })
  })
})

describe('readEvents / appendEvent', () => {
  it('파일이 없으면 빈 배열', async () => {
    expect(await readEvents(path.join(os.tmpdir(), 'no-such-ab-events.json'))).toEqual([])
  })

  it('appendEvent 후 readEvents로 다시 읽힌다 (폴더가 없어도 만든다)', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'ab-'))
    const file = path.join(dir, 'nested', 'events.json')
    await appendEvent(file, ev('A', 'exposure', 'v1'))
    await appendEvent(file, ev('B', 'click', 'v2'))
    const events = await readEvents(file)
    expect(events).toHaveLength(2)
    expect(events[1].visitorId).toBe('v2')
  })
})

describe('readEvents 깨진 줄', () => {
  it('JSON이 아닌 줄(쓰다 끊긴 줄)은 건너뛴다', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'ab-'))
    const file = path.join(dir, 'events.json')
    await appendEvent(file, ev('A', 'exposure', 'v1'))
    await writeFile(file, '{"experiment":"server-but\n', { flag: 'a' })
    await appendEvent(file, ev('B', 'exposure', 'v2'))
    expect(await readEvents(file)).toHaveLength(2)
  })
})
