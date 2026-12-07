import { appendEvent, EVENTS_FILE, parseEvent } from '@/lib/events'

export async function POST(request: Request) {
  const event = parseEvent(await request.json().catch(() => null))
  if (!event) return Response.json({ error: 'invalid event' }, { status: 400 })
  await appendEvent(EVENTS_FILE, event)
  return new Response(null, { status: 204 })
}
