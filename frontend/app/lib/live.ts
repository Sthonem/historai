import {
  ApiError,
  CONFIGURED_API_BASE_URL,
  getLiveCapabilities,
  getReport,
  getStatus,
  initSimulation,
  runSimulation,
  streamUrl,
} from './api'
import type { Actor, Report, SimulationInitPayload, StreamEvent } from './types'

const AVAILABLE_TIMEOUT_MS = 4_000
const REQUEST_TIMEOUT_MS = 60_000
const STREAM_TIMEOUT_MS = 5 * 60_000
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]']
const PROGRESS_TYPES = new Set<StreamEvent['type']>([
  'simulation_started',
  'turn_started',
  'event_injected',
  'actor_thinking',
  'actor_decided',
  'turn_completed',
  'simulation_completed',
  'report_generating',
  'done',
  'error',
])

function withTimeout(timeoutMs: number, signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

export async function getLiveAvailability(signal?: AbortSignal): Promise<boolean> {
  if (!CONFIGURED_API_BASE_URL && typeof window !== 'undefined') {
    if (!LOOPBACK_HOSTS.includes(window.location.hostname)) return false
  }

  try {
    const { live_available } = await getLiveCapabilities(withTimeout(AVAILABLE_TIMEOUT_MS, signal))
    return live_available === true
  } catch {
    signal?.throwIfAborted()
    return false
  }
}

export function createLiveDraft(
  question: string,
  turns: number,
  signal?: AbortSignal,
): Promise<SimulationInitPayload> {
  return initSimulation(question.trim(), turns, withTimeout(REQUEST_TIMEOUT_MS, signal))
}

/**
 * Runs the confirmed session once. If the connection is interrupted, the
 * existing session can continue and its progress can replay on reconnect.
 */
export async function runLiveSimulation(
  draft: SimulationInitPayload,
  turns: number,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<Report> {
  const simulationId = draft.simulation_id
  const requestSignal = withTimeout(REQUEST_TIMEOUT_MS, signal)
  try {
    await runSimulation(simulationId, draft.actors, turns, requestSignal)
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 409) throw error
    const status = await getStatus(simulationId, requestSignal)
    if (status.turns !== turns || !sameCast(status.actors, draft.actors)) throw error
    if (status.status === 'done') return getReport(simulationId, requestSignal)
    if (status.status === 'error') throw new Error(status.error || 'The simulation failed.')
    throw error
  }

  const streamSignal = withTimeout(STREAM_TIMEOUT_MS, signal)
  const seenEvents = new Set<string>()
  const publish = (event: StreamEvent, data: string) => {
    if (seenEvents.has(data)) return
    seenEvents.add(data)
    onEvent(event)
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    const terminal = await readProgress(simulationId, publish, streamSignal)
    if (terminal?.type === 'error') throw new Error(terminal.error || 'The simulation failed.')
    if (terminal?.type === 'done') return getReport(simulationId, streamSignal)

    const status = await getStatus(simulationId, streamSignal)
    if (status.status === 'done') return getReport(simulationId, streamSignal)
    if (status.status === 'error') throw new Error(status.error || 'The simulation failed.')
    if (status.status !== 'running') break
  }

  throw new Error('The connection to the simulation ended before the report was ready.')
}

function sameCast(current: Actor[], submitted: Actor[]): boolean {
  return current.length === submitted.length && current.every((actor, index) => {
    const other = submitted[index]
    return actor.name === other.name && actor.faction === other.faction &&
      actor.role === other.role && actor.motivation === other.motivation &&
      actor.influence === other.influence
  })
}

function parseProgress(data: string): StreamEvent | undefined {
  if (!data) return
  try {
    const event = JSON.parse(data) as StreamEvent | null
    if (event && PROGRESS_TYPES.has(event.type)) return event
  } catch {
    // An invalid frame must not interrupt later progress.
  }
}

async function readProgress(
  simulationId: string,
  onEvent: (event: StreamEvent, data: string) => void,
  signal: AbortSignal,
): Promise<Extract<StreamEvent, { type: 'done' | 'error' }> | undefined> {
  let response: Response
  try {
    response = await fetch(streamUrl(simulationId), {
      cache: 'no-store',
      headers: { Accept: 'text/event-stream' },
      signal,
    })
  } catch {
    signal.throwIfAborted()
    return
  }
  if (response.status === 410) return
  if (!response.ok || !response.body) {
    throw new ApiError('Could not open the simulation stream.', response.status)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let dataLines: string[] = []
  try {
    while (true) {
      let chunk: ReadableStreamReadResult<Uint8Array>
      try {
        chunk = await reader.read()
      } catch {
        signal.throwIfAborted()
        return
      }
      if (chunk.done) return
      signal.throwIfAborted()
      const lines = (buffer + decoder.decode(chunk.value, { stream: true })).split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const field = line.replace(/\r$/, '')
        if (field.startsWith('data:')) {
          dataLines.push(field.slice(5).replace(/^ /, ''))
        } else if (!field && dataLines.length) {
          const data = dataLines.join('\n')
          dataLines = []
          const event = parseProgress(data)
          if (!event) continue
          onEvent(event, data)
          if (event.type === 'done' || event.type === 'error') return event
        }
      }
    }
  } finally {
    // Disconnect promptly on a terminal event, cancellation, or a bad connection.
    void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
