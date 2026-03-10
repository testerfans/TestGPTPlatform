"""
Pydantic models for the browser-use service API.
"""
from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


class LLMProvider(str, Enum):
    QWEN = "qwen"
    DEEPSEEK = "deepseek"
    OPENAI = "openai"


class TaskStatus(str, Enum):
    CREATED = "created"
    RUNNING = "running"
    FINISHED = "finished"
    FAILED = "failed"
    STOPPED = "stopped"
    PAUSED = "paused"


class RunTaskRequest(BaseModel):
    """Request to run a new browser task."""
    task: str = Field(..., description="The task prompt for the browser agent")
    max_agent_steps: int = Field(default=75, description="Maximum number of agent steps")
    use_adblock: bool = Field(default=True, description="Use ad blocker")
    save_browser_data: bool = Field(default=False, description="Save browser cookies/data")
    llm_provider: LLMProvider = Field(default=LLMProvider.QWEN, description="LLM provider to use")
    headless: bool = Field(default=True, description="Run browser in headless mode")
    
    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "task": "Go to example.com and verify the page loads",
                    "max_agent_steps": 10,
                    "use_adblock": True,
                    "save_browser_data": False,
                    "llm_provider": "qwen",
                    "headless": True
                }
            ]
        }
    }


class TaskCreatedResponse(BaseModel):
    """Response when a task is created."""
    id: str = Field(..., description="The task ID")


class TaskStep(BaseModel):
    """A single step in the task execution."""
    id: str
    step: int
    evaluation_previous_goal: str
    next_goal: str
    url: str


class TaskResponse(BaseModel):
    """Full task response with all details."""
    id: str
    task: str
    status: TaskStatus
    output: Optional[str] = None
    steps: list[TaskStep] = Field(default_factory=list)
    created_at: str
    finished_at: Optional[str] = None
    live_url: Optional[str] = None
    public_share_url: Optional[str] = None
    screenshots: list[str] = Field(default_factory=list)
    trace_file: Optional[str] = None  # Playwright trace file path
    step_statuses: dict = Field(default_factory=dict)  # Real-time step status tracking


class TaskStatusResponse(BaseModel):
    """Simple status response."""
    id: str
    status: TaskStatus


class HealthResponse(BaseModel):
    """Health check response."""
    status: str = "ok"
    service: str = "browser-use-local"
