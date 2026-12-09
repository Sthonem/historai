import os
import unittest
from unittest.mock import patch

from core import llm
from models.simulation import SimulationRequest
from routers import simulation


class ProviderTests(unittest.TestCase):
    def test_retired_deployment_model_names_use_current_defaults(self):
        with patch.dict(os.environ, {
            "GROQ_MODEL": "llama-3.3-70b-versatile",
            "GEMINI_MODEL": "models/gemini-2.0-flash",
        }):
            self.assertEqual(
                llm._model_id("GROQ_MODEL", llm.DEFAULT_GROQ_MODEL, llm.RETIRED_GROQ_MODELS),
                "qwen/qwen3.8-27b",
            )
            self.assertEqual(
                llm._model_id("GEMINI_MODEL", llm.DEFAULT_GEMINI_MODEL, llm.RETIRED_GEMINI_MODELS),
                "gemini-3.5-flash-lite",
            )

    def test_current_model_override_is_preserved(self):
        with patch.dict(os.environ, {"GEMINI_MODEL": " models/gemini-3.8-flash "}):
            self.assertEqual(
                llm._model_id("GEMINI_MODEL", llm.DEFAULT_GEMINI_MODEL, llm.RETIRED_GEMINI_MODELS),
                "gemini-3.8-flash",
            )

    def test_one_provider_key_is_sufficient(self):
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-only", "GROQ_API_KEY": ""}),
            patch.object(llm, "_llm_call_gemini", return_value=" cast ") as gemini,
        ):
            self.assertEqual(llm.llm_call("Prepare a cast"), "cast")
            self.assertEqual(gemini.call_count, 1)

    def test_provider_and_storage_failures_return_safe_messages(self):
        request = SimulationRequest(question="What if peace talks opened earlier?")
        with (
            patch.object(simulation, "live_available", return_value=True),
            patch.object(simulation, "generate_actors", side_effect=RuntimeError("private details")),
            self.assertRaises(simulation.HTTPException) as failed_model,
        ):
            simulation.init_simulation(request)
        self.assertEqual(failed_model.exception.status_code, 502)
        self.assertNotIn("private details", failed_model.exception.detail)

        with (
            patch.object(simulation, "live_available", return_value=True),
            patch.object(simulation, "generate_actors", return_value=[]),
            patch.object(simulation.storage, "create", side_effect=RuntimeError("private details")),
            patch.object(simulation.logger, "exception"),
            self.assertRaises(simulation.HTTPException) as failed_store,
        ):
            simulation.init_simulation(request)
        self.assertEqual(failed_store.exception.status_code, 503)
        self.assertNotIn("private details", failed_store.exception.detail)


if __name__ == "__main__":
    unittest.main()
