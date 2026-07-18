// Study Buddy backend
// Holds the Gemini API key server-side and proxies requests from the frontend.
// The API key is NEVER sent to the browser.

require('dotenv').config();
const express = require('express');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
const GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'gemini-2.5-flash';

if (!GEMINI_API_KEY) {
  console.error('ERROR: GEMINI_API_KEY is not set. Create a .env file (see .env.example) or set it in your hosting provider\'s environment variables.');
  process.exit(1);
}

app.use(express.json({ limit: '200kb' }));

// Serve the frontend as static files (index.html, etc.)
app.use(express.static(path.join(__dirname, 'public')));

// Basic rate limiting so one visitor can't burn through your Gemini quota/budget.
// Tune these numbers to taste once you know your traffic and Gemini plan limits.
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20,             // 20 requests per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment and try again.' }
});
app.use('/api/', limiter);

async function callGemini(model, contents, system) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = {
    contents,
    generationConfig: { maxOutputTokens: 1500, temperature: 0.7 }
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': GEMINI_API_KEY
    },
    body: JSON.stringify(body)
  });

  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// Main proxy endpoint. Frontend sends: { messages: [{role, content}], system }
app.post('/api/generate', async (req, res) => {
  try {
    const { messages, system } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'messages array is required.' });
    }
    // Guard against abusive payload sizes.
    const totalChars = messages.reduce((sum, m) => sum + (m.content || '').length, 0);
    if (totalChars > 20000) {
      return res.status(400).json({ error: 'Message content too long.' });
    }

    const contents = messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '') }]
    }));

    let { ok, status, data } = await callGemini(GEMINI_MODEL, contents, system);

    // Auto-fallback if the primary model name becomes unavailable/renamed.
    if (!ok && (status === 404 || status === 400) &&
        /not found|not available|no longer available/i.test(data.error?.message || '')) {
      ({ ok, status, data } = await callGemini(GEMINI_FALLBACK_MODEL, contents, system));
    }

    if (!ok) {
      const msg = data.error?.message || `Gemini API error (status ${status})`;
      // Don't leak internal error detail to the public beyond a safe message.
      console.error('Gemini API error:', msg);
      return res.status(502).json({ error: 'The AI service returned an error. Please try again shortly.' });
    }

    const candidate = (data.candidates || [])[0];
    const text = (candidate?.content?.parts || []).map(p => p.text || '').join('');

    if (!text) {
      if (candidate?.finishReason === 'SAFETY') {
        return res.status(200).json({ error: 'The response was blocked by safety filters. Try rephrasing your question.' });
      }
      return res.status(200).json({ error: 'The AI returned an empty response.' });
    }

    return res.json({ text });
  } catch (err) {
    console.error('Server error:', err);
    return res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
  }
});

// Simple health check for hosting platforms.
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Study Buddy server running on port ${PORT}`);
});
