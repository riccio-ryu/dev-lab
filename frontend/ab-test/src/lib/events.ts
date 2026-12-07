import { appendFile, mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'

export type Variant = 'A' | 'B'

export type AbEvent = {
  experiment: string
  variant: Variant
  type: 'exposure' | 'click'
  visitorId: string
  at: string
}

export const EVENTS_FILE = path.join(process.cwd(), 'data', 'events.json')

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0

export function parseEvent(body: unknown): AbEvent | null {
  if (typeof body !== 'object' || body === null) return null
  const { experiment, variant, type, visitorId, at } = body as Record<string, unknown>
  if (!isText(experiment) || !isText(visitorId)) return null
  if (variant !== 'A' && variant !== 'B') return null
  if (type !== 'exposure' && type !== 'click') return null
  return { experiment, variant, type, visitorId, at: isText(at) ? at : new Date().toISOString() }
}

export function summarize(
  events: AbEvent[],
  experiment: string,
): Record<Variant, { exposures: number; clicks: number }> {
  const result = { A: { exposures: 0, clicks: 0 }, B: { exposures: 0, clicks: 0 } }
  for (const variant of ['A', 'B'] as const) {
    const mine = events.filter((e) => e.experiment === experiment && e.variant === variant)
    // 새로고침·StrictMode로 같은 이벤트가 여러 번 와도 방문자 한 명으로 센다
    const exposed = new Set(mine.filter((e) => e.type === 'exposure').map((e) => e.visitorId))
    const clicked = new Set(mine.filter((e) => e.type === 'click' && exposed.has(e.visitorId)).map((e) => e.visitorId))
    result[variant] = { exposures: exposed.size, clicks: clicked.size }
  }
  return result
}

export async function readEvents(file: string): Promise<AbEvent[]> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      // 서버가 쓰다가 끊긴 줄이나 손으로 고친 줄 하나 때문에 전체 분석이 죽지 않게 건너뛴다
      try {
        return parseEvent(JSON.parse(line))
      } catch {
        return null
      }
    })
    .filter((e): e is AbEvent => e !== null)
}

export async function appendEvent(file: string, event: AbEvent): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true })
  await appendFile(file, JSON.stringify(event) + '\n')
}
