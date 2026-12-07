# chat-backend

Express 5 API for a simple AI chat. No database: the server stores nothing.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env` and fill in `LLM_API_KEY`.
3. `npm run dev` (API on http://localhost:4000, docs on `/api-docs`)

## AI provider

Any OpenAI-compatible chat completions API works. The default is Groq's free plan
(rate limited) running OpenAI's open-weight `gpt-oss-20b`.

To use OpenAI's paid API instead, set `LLM_BASE_URL=https://api.openai.com/v1`,
your OpenAI key and a model name.

The API key stays on the server. Never put it in the frontend.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/chat` | Send `{ messages: [{ role, content }] }`, receive an SSE stream |
| GET | `/health` | Health check |

## Access

There is no login, so anyone who can reach this server can use your API key. It
listens on `127.0.0.1` only. Add authentication and rate limiting before exposing it.
