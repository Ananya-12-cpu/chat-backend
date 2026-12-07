const express = require('express');
const { streamChat, ProviderError } = require('../ai/provider');

const router = express.Router();

const MAX_INPUT_CHARS = 4000;
const MAX_HISTORY_MESSAGES = 30;
// Keeps requests small enough for free-plan tokens-per-minute limits.
const MAX_HISTORY_CHARS = 12000;
const SYSTEM_PROMPT =
  process.env.LLM_SYSTEM_PROMPT ||
  'You are a helpful, concise assistant. Format answers with Markdown when it helps.';

// Returns an error message, or null if the request is fine.
function validate(messages) {
  // Clients may not send "system" messages: only the server sets the instructions.
  const isValid = (m) =>
    ['user', 'assistant'].includes(m?.role) && typeof m.content === 'string' && m.content.trim();

  if (!Array.isArray(messages) || !messages.length || !messages.every(isValid)) {
    return 'messages must be a list of { role, content }';
  }
  const last = messages.at(-1);
  if (last.role !== 'user') return 'The last message must be from the user';
  if (last.content.length > MAX_INPUT_CHARS) {
    return `Message is too long (max ${MAX_INPUT_CHARS} characters)`;
  }
  return null;
}

// Most recent messages that fit the budget. The latest one is always kept.
function trimHistory(messages) {
  const recent = messages
    .slice(-MAX_HISTORY_MESSAGES)
    .map(({ role, content }) => ({ role, content }));

  let size = recent.reduce((total, m) => total + m.content.length, 0);
  while (size > MAX_HISTORY_CHARS && recent.length > 1) {
    size -= recent.shift().content.length;
  }
  return recent;
}

// POST /api/chat — takes the conversation so far, replies as a Server-Sent Events stream.
// Nothing is stored on the server.
router.post('/', async (req, res) => {
  const messages = req.body?.messages;
  const invalid = validate(messages);
  if (invalid) return res.status(400).json({ error: invalid });

  // Stops the AI request when the browser presses Stop or disconnects.
  const abort = new AbortController();
  res.on('close', () => abort.abort());

  const send = (event) => res.write(`data: ${JSON.stringify(event)}\n\n`);

  try {
    const stream = await streamChat(
      [{ role: 'system', content: SYSTEM_PROMPT }, ...trimHistory(messages)],
      { signal: abort.signal },
    );

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    });

    let received = false;
    for await (const text of stream) {
      received = true;
      send({ type: 'delta', text });
    }
    if (!received) throw new ProviderError('The AI returned an empty reply. Please try again.', 502);

    send({ type: 'done' });
    res.end();
  } catch (err) {
    if (abort.signal.aborted) return; // the client is gone, nothing to send

    console.error('[chat]', err);
    const known = err instanceof ProviderError;
    const error = known ? err.message : 'Internal server error';

    // Once streaming has started, the status code can no longer change.
    if (!res.headersSent) return res.status(known ? err.status : 500).json({ error });
    send({ type: 'error', error });
    res.end();
  }
});

module.exports = router;
