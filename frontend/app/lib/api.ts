import type {
  Actor,
  Report,
  SimulationInitPayload,
  SimulationListPayload,
  SimulationStatusPayload,
} from './types'

export const CONFIGURED_API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE

export const API_BASE_URL = (CONFIGURED_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    cache: 'no-store',
    headers,
  })
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const body = await res.json()
      if (typeof body?.detail === 'string') detail = body.detail
    } catch {
      // ignore JSON parse errors
    }
    throw new ApiError(detail, res.status)
  }
  return res.json() as Promise<T>
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

export function initSimulation(
  question: string,
  turns: number,
  signal?: AbortSignal,
): Promise<SimulationInitPayload> {
  return request<SimulationInitPayload>('/simulate/init', {
    method: 'POST',
    body: JSON.stringify({ question, turns }),
    signal,
  })
}

export function runSimulation(
  simulationId: string,
  actors: Actor[],
  turns: number,
  signal?: AbortSignal,
): Promise<{ status: string; simulation_id: string }> {
  return request('/simulate/run', {
    method: 'POST',
    body: JSON.stringify({ simulation_id: simulationId, actors, turns }),
    signal,
  })
}

export function getStatus(simulationId: string, signal?: AbortSignal): Promise<SimulationStatusPayload> {
  return request<SimulationStatusPayload>(`/simulate/status/${encodeURIComponent(simulationId)}`, { signal })
}

export function getReport(simulationId: string, signal?: AbortSignal): Promise<Report> {
  return request<Report>(`/simulate/report/${encodeURIComponent(simulationId)}`, { signal })
}

export function getLiveCapabilities(signal?: AbortSignal): Promise<{ live_available: boolean }> {
  return request('/simulate/capabilities', { signal })
}

export function listSimulations(limit = 50): Promise<SimulationListPayload> {
  return request<SimulationListPayload>(`/simulate/list?limit=${limit}`)
}

export function streamUrl(simulationId: string): string {
  return `${API_BASE_URL}/simulate/stream/${encodeURIComponent(simulationId)}`
}
