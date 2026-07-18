# Study Buddy — Deployment Guide

This is a small full-stack app: a static frontend (`public/index.html`) plus a
tiny Node/Express backend (`server.js`) that holds your Gemini API key
**server-side**. Visitors never see or need their own API key — they just
open the site and use the app.

## How it works
- The browser calls `POST /api/generate` on your own server.
- The server adds your Gemini API key (from an environment variable) and
  forwards the request to Google's Gemini API.
- The response comes back through your server to the browser.
- Your API key never appears in any file the browser downloads, so it can't
  be read via "View Source" or dev tools.

## 1. Get a Gemini API key
Go to https://aistudio.google.com/apikey and create a free key.

## 2. Run locally (optional, to test first)
```bash
npm install
cp .env.example .env
# edit .env and paste your key into GEMINI_API_KEY=...
npm start
```
Then open http://localhost:3000 in your browser.

## 3. Deploy for free — Render.com (recommended, easiest)
1. Push this folder to a GitHub repo (or use Render's "Upload" option).
2. Go to https://render.com → New → Web Service → connect your repo.
3. Settings:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Runtime:** Node
4. Under **Environment**, add an environment variable:
   - `GEMINI_API_KEY` = your key from step 1
5. Deploy. Render gives you a public URL like `https://study-buddy-xyz.onrender.com`
   — share that link with anyone.

Render's free tier "sleeps" after inactivity, so the first request after a
while may take ~30s to wake up. That's normal.

## 4. Alternative hosts
Any Node-friendly host works the same way (set `GEMINI_API_KEY` as an env
var, run `npm install && npm start`):
- **Railway** (railway.app) — similar to Render, also has a free tier.
- **Fly.io** — free tier, slightly more setup (needs a `Dockerfile` or
  `fly launch` auto-detection).
- **Vercel / Netlify** — these are built for static sites + serverless
  functions, not a persistent Express server, so `server.js` would need to
  be adapted into a serverless function. Render/Railway are simpler for this
  project as-is.

## 5. Protecting your API usage/costs
Since anyone with the link can use the app (and therefore your API key
indirectly), a basic rate limiter is already built in
(`express-rate-limit` — 20 requests/minute per visitor IP, in `server.js`).
You can:
- Lower that limit if you expect heavy traffic.
- Set a budget/quota alert on your Gemini API key in Google AI Studio.
- Add a simple shared password gate in front of the app if you only want a
  specific group of people to use it (ask me if you'd like this added).

## Project structure
```
study-buddy-app/
├── server.js          # Express backend + Gemini proxy
├── package.json
├── .env.example        # copy to .env for local dev
└── public/
    └── index.html      # the Study Buddy frontend (chat, summarizer, MCQs, history, dark mode)
```
