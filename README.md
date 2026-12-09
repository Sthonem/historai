# Historai

Historai is an alternate-history simulator. Start from a documented historical turning point, change one decision, and follow a fictional timeline of what could happen next.

## Try a guided scenario

The frontend includes three guided scenarios: Ottoman neutrality in 1914, Napoleon at Waterloo, and the Soviet Union in 1991. Each includes a source for the historical context and two fictional paths with up to three turns. You can compare decisions, consequences, and open questions. The guided scenarios run entirely in the browser without credentials or a backend.

Use Node.js 22.18+ or 24 LTS.

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Run `npm test`, `npm run lint`, or `npm run build` from the frontend directory.

## Run a custom scenario with Live AI

The optional FastAPI backend generates the cast, simulates actor decisions across turns, and streams progress to the browser. The report includes the fictional outcome, actor summaries, a timeline, and, when supported by the output, a territorial map on modern base geography.

Use Python 3.11 or newer and set at least one provider key in `backend/.env`.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload
```

Live AI appears in the same frontend. Local development defaults to `http://localhost:8000`. Set `NEXT_PUBLIC_API_URL` at frontend build time when using a different backend. Set `CORS_ALLOWED_ORIGINS` on the API to the frontend origin.

| Backend variable | Purpose |
| --- | --- |
| `GROQ_API_KEY`, `GEMINI_API_KEY` | Configure either provider. When both are configured, Gemini is the fallback. |
| `GROQ_MODEL`, `GEMINI_MODEL` | Optional model overrides. See [the example environment](backend/.env.example) for the defaults. |
| `SUPABASE_URL`, `SUPABASE_KEY` | Optional database persistence. Apply [the migration](backend/migrations/001_simulations.sql) and use a server-side service role key. |

With no configured model provider, the API reports that Live AI is unavailable. Live runs are held in memory by default. With Supabase, completed reports survive an API restart. Run the live backend as a persistent, single-worker service. Its in-progress event queues are process-local. Set up access controls and usage limits before exposing a credentialed API to the public. The standalone frontend can be deployed without a live backend.

Run the backend tests with `python -m unittest discover -v -s tests` from the backend directory. Interactive API docs are at [http://localhost:8000/docs](http://localhost:8000/docs).

## Credits

[Military map of Europe in 1914](https://commons.wikimedia.org/wiki/File:Military_map_of_Europe_in_1914.jpg), public domain. Country boundaries are derived from [Natural Earth via World Atlas](https://github.com/topojson/world-atlas). Historical scenario sources are linked inside the app.

[MIT License](LICENSE)
