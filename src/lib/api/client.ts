/**
 * API client for the local browser-use Python service.
 */

const PYTHON_SERVICE_URL = process.env.PYTHON_SERVICE_URL || 'http://localhost:8000'

export type LLMProvider = 'qwen' | 'deepseek' | 'openai'

export interface RunTaskRequest {
  task: string
  max_agent_steps?: number
  use_adblock?: boolean
  save_browser_data?: boolean
  llm_provider?: LLMProvider
  headless?: boolean
}

export interface TaskCreatedResponse {
  id: string
}

export interface TaskStep {
  id: string
  step: number
  evaluation_previous_goal: string
  next_goal: string
  url: string
}

export interface TaskResponse {
  id: string
  task: string
  status: 'created' | 'running' | 'finished' | 'failed' | 'stopped' | 'paused'
  output: string | null
  steps: TaskStep[]
  created_at: string
  finished_at: string | null
  live_url: string | null
  public_share_url: string | null
  screenshots: string[]
}

export interface TaskStatusResponse {
  id: string
  status: 'created' | 'running' | 'finished' | 'failed' | 'stopped' | 'paused'
}

class BrowserUseClient {
  private baseUrl: string

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl
  }

  async post<T>(path: string, body: unknown): Promise<{ data: T | null; error: unknown }> {
    const url = `${this.baseUrl}${path}`
    console.log(`[API Client] POST ${url}`, JSON.stringify(body).substring(0, 200))
    
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })

      console.log(`[API Client] Response status: ${response.status}`)

      if (!response.ok) {
        const errorText = await response.text()
        console.error(`[API Client] Error response: ${errorText}`)
        return { data: null, error: { status: response.status, message: errorText } }
      }

      const data = await response.json()
      console.log(`[API Client] Success response:`, JSON.stringify(data).substring(0, 200))
      return { data, error: null }
    } catch (error) {
      console.error(`[API Client] Fetch error:`, error)
      return { data: null, error }
    }
  }

  async get<T>(path: string): Promise<{ data: T | null; error: unknown }> {
    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        const errorText = await response.text()
        return { data: null, error: { status: response.status, message: errorText } }
      }

      const data = await response.json()
      return { data, error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  // API methods matching the original browser-use cloud API
  async runTask(request: RunTaskRequest): Promise<{ data: TaskCreatedResponse | null; error: unknown }> {
    return this.post<TaskCreatedResponse>('/api/run-task', request)
  }

  async getTask(taskId: string): Promise<{ data: TaskResponse | null; error: unknown }> {
    return this.get<TaskResponse>(`/api/task/${taskId}`)
  }

  async getTaskStatus(taskId: string): Promise<{ data: TaskStatusResponse | null; error: unknown }> {
    return this.get<TaskStatusResponse>(`/api/task/${taskId}/status`)
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/api/health`)
      return response.ok
    } catch {
      return false
    }
  }
}

export const client = new BrowserUseClient(PYTHON_SERVICE_URL)
