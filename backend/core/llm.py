import logging
import os
import time
from functools import lru_cache

from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

DEFAULT_GROQ_MODEL = "qwen/qwen3.8-27b"
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
RETIRED_GROQ_MODELS = {"llama-3.3-70b-versatile", "qwen/qwen3.6-27b"}
RETIRED_GEMINI_MODELS = {"gemini-2.0-flash", "gemini-2.0-flash-001", "gemini-2.0-flash-lite"}
TEMPERATURE = float(os.getenv("LLM_TEMPERATURE", "0.7"))
MAX_TOKENS = int(os.getenv("LLM_MAX_TOKENS", "800"))
PROVIDER_TIMEOUT_SECONDS = 20


class LLMError(RuntimeError):
    """A live model request could not be completed."""


class LLMUnavailable(LLMError):
    """No live provider is configured."""


def _model_id(variable: str, default_model: str, retired_models: set[str]) -> str:
    configured = os.getenv(variable, "").strip().removeprefix("models/")
    if not configured or configured in retired_models:
        return default_model
    return configured


def _configured_key(environment_variable: str, placeholder: str) -> str:
    key = os.getenv(environment_variable, "").strip()
    return key if key != placeholder else ""


def _groq_key() -> str:
    return _configured_key("GROQ_API_KEY", "your_groq_key")


def _gemini_key() -> str:
    return _configured_key("GEMINI_API_KEY", "your_gemini_key")


def live_available() -> bool:
    return bool(_groq_key() or _gemini_key())


@lru_cache(maxsize=1)
def _groq_client(api_key: str):
    from groq import Groq

    return Groq(api_key=api_key, timeout=PROVIDER_TIMEOUT_SECONDS, max_retries=0)


@lru_cache(maxsize=1)
def _gemini_client(api_key: str):
    from google import genai

    return genai.Client(
        api_key=api_key,
        http_options={
            "timeout": PROVIDER_TIMEOUT_SECONDS * 1000,
            "retry_options": {"attempts": 1},
        },
    )


def _status_code(error: Exception):
    return getattr(error, "status_code", None) or getattr(error, "code", None)


def _llm_call_groq(api_key: str, prompt: str, system: str, max_tokens: int) -> str | None:
    response = _groq_client(api_key).chat.completions.create(
        model=_model_id("GROQ_MODEL", DEFAULT_GROQ_MODEL, RETIRED_GROQ_MODELS),
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": prompt},
        ],
        temperature=TEMPERATURE,
        max_completion_tokens=max_tokens,
    )
    return response.choices[0].message.content


def _llm_call_gemini(api_key: str, prompt: str, system: str, max_tokens: int) -> str | None:
    response = _gemini_client(api_key).models.generate_content(
        model=_model_id("GEMINI_MODEL", DEFAULT_GEMINI_MODEL, RETIRED_GEMINI_MODELS),
        contents=prompt,
        config={
            "system_instruction": system,
            "temperature": TEMPERATURE,
            "max_output_tokens": max_tokens,
        },
    )
    return response.text


def llm_call(
    prompt: str,
    system: str = "You are a helpful historical analysis assistant.",
    *,
    max_tokens: int | None = None,
) -> str:
    """Use the first configured provider, falling back after an unsuccessful request."""
    if not live_available():
        raise LLMUnavailable("Live simulations require a Groq or Gemini API key.")

    budget = max_tokens if max_tokens is not None else MAX_TOKENS
    providers = (
        ("Groq", _groq_key(), _llm_call_groq),
        ("Gemini", _gemini_key(), _llm_call_gemini),
    )
    for name, key, call in providers:
        if not key:
            continue
        for attempt in range(2):
            try:
                result = call(key, prompt, system, budget)
                if result and result.strip():
                    return result.strip()
                logger.warning("%s returned an empty response", name)
            except Exception as exc:
                status = _status_code(exc)
                logger.warning("%s request failed (%s, status %s)", name, type(exc).__name__, status)
                if status == 429 and attempt == 0:
                    time.sleep(2)
                    continue
            break

    raise LLMError("The configured AI providers could not complete the request.")
