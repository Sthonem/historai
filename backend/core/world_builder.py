import json
from json import JSONDecodeError

from core.llm import LLMError, llm_call


def _extract_json_array(text: str) -> list[dict]:
    """Best-effort extraction of a JSON array from an LLM response."""
    try:
        return json.loads(text)
    except JSONDecodeError:
        start = text.find("[")
        end = text.rfind("]") + 1
        if start == -1 or end <= start:
            raise
        return json.loads(text[start:end])


def generate_actors(question: str) -> list[dict]:
    prompt = f"""
You are a historical analysis expert.

Given this what-if historical question: "{question}"

Identify the point of divergence and its time and place. Generate 6-8 distinct
historical actors or institutions relevant to that setting. Avoid anachronisms
and invented people presented as historical figures.
For each actor provide:
- name: their real historical name
- role: their position/title at the time
- motivation: their primary goal or interest (1 sentence)
- influence: their power level from 1-10
- faction: which side/group they represent

Return ONLY a valid JSON array, no explanation, no markdown, no backticks.

Example format:
[
  {{
    "name": "Sultan Mehmed V",
    "role": "Ottoman Sultan",
    "motivation": "Preserve the Ottoman Empire and maintain his throne",
    "influence": 8,
    "faction": "Ottoman Leadership"
  }}
]
"""
    response = llm_call(
        prompt,
        system="You are a historical analysis expert. Always respond with valid JSON only.",
        max_tokens=1_300,
    )

    actors = _extract_json_array(response)

    if not isinstance(actors, list):
        raise LLMError("The provider did not return an actor list.")

    normalized: list[dict] = []
    names: set[str] = set()
    for actor in actors:
        if not isinstance(actor, dict) or not isinstance(actor.get("name"), str):
            continue
        name = actor["name"].strip()
        name_key = name.casefold()
        if not name or name_key in names:
            continue
        names.add(name_key)
        try:
            influence = int(actor.get("influence", 5))
        except (TypeError, ValueError):
            influence = 5
        normalized.append(
            {
                "name": name,
                "role": str(actor.get("role", "Unknown")),
                "motivation": str(actor.get("motivation", "")),
                "influence": max(1, min(10, influence)),
                "faction": str(actor.get("faction", "Unaligned")),
            }
        )
    if len(normalized) < 2:
        raise LLMError("The provider did not return enough distinct actors.")
    return normalized[:8]
