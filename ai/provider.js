// Client for any OpenAI-compatible chat completions API.
// Defaults to Groq's free plan serving OpenAI's open-weight gpt-oss model.

const DEFAULT_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_MODEL = 'openai/gpt-oss-20b';

class ProviderError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ProviderError';
    this.status = status; // HTTP status to return to our client
  }
}

function getConfig() {
  return {
    apiKey: process.env.LLM_API_KEY,
    baseUrl: (process.env.LLM_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, ''),
    model: process.env.LLM_MODEL || DEFAULT_MODEL,
  };
}

function toProviderError(status) {
  if (status === 429) {
    return new ProviderError('The AI service is rate limited. Wait a minute and try again.', 429);
  }
  if (status === 401 || status === 403) {
    return new ProviderError('The AI service rejected the API key. Check LLM_API_KEY on the server.', 503);
  }
  return new ProviderError('The AI service failed to respond. Please try again.', 502);
}

// Yields the text fragments from an SSE response body.
async function* readDeltas(body) {
  const decoder = new TextDecoder();
  let buffer = '';

  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop(); // keep the incomplete line for the next chunk

    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;

      const parsed = JSON.parse(data);
      if (parsed.error) throw toProviderError(502);

      const text = parsed.choices?.[0]?.delta?.content;
      if (text) yield text;
    }
  }

  // The connection closed without the [DONE] marker, so the reply is truncated.
  throw toProviderError(502);
}

// Resolves once the provider has accepted the request, so HTTP errors surface
// before we start streaming to our own client.
async function streamChat(messages, { signal } = {}) {
  const { apiKey, baseUrl, model } = getConfig();
  if (!apiKey) {
    throw new ProviderError('AI is not configured. Set LLM_API_KEY on the server.', 503);
  }

  const body = { model, messages, stream: true, max_completion_tokens: 2048 };

  // gpt-oss on Groq: keep reasoning short and out of the response.
  if (baseUrl.includes('groq.com') && model.includes('gpt-oss')) {
    body.reasoning_effort = 'low';
    body.include_reasoning = false;
  }

  let res;
  try {
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    console.error('[ai/provider] request failed:', err.message);
    throw toProviderError(502);
  }

  if (!res.ok) {
    console.error('[ai/provider]', res.status, await res.text());
    throw toProviderError(res.status);
  }

  return readDeltas(res.body);
}

module.exports = { streamChat, ProviderError, getConfig };
