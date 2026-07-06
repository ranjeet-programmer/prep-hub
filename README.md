# PrepHub

Personal, zero-cost exam prep: **SEBI Grade A · NABARD Grade A · IBPS PO ·
IT interviews (Senior SWE) · AWS SAA / DVA / SAP** — powered by Gemini's free
tier.

- 🎲 **Study** — random high-yield topic, then "Unlock explanation" for
  400-600 words of theory, key points, a worked example, and a memory hook.
- 📝 **Quiz** — 5 exam-pattern MCQs per round (scenario-style for AWS),
  instant right/wrong with explanations, per-track accuracy + daily streak.
- 🔁 **Review** — every wrong answer collects here until you clear it.
- 📰 **Daily 5** — fresh AI news/reads via Gemini + Google Search grounding,
  cached once per day to protect the free quota.

Honesty note: questions are AI-generated in each exam's authentic pattern —
no LLM can reliably reproduce actual past-year papers. Get real PYQs from the
official SEBI/NABARD/IBPS archives and AWS official practice question sets.

## Run locally

```bash
cp .env.example .env      # paste your Google AI Studio key (free)
npm install
npm run dev               # UI on :5173, dev API on :8788
```

## Deploy free on Vercel

1. Push this folder to a GitHub repo (private is fine).
2. vercel.com → Add New → Project → import the repo (Vite is auto-detected;
   the `api/` folder becomes a serverless function automatically).
3. Project → Settings → Environment Variables → add `GEMINI_API_KEY`.
4. Deploy. Done — hobby plan + Gemini free tier = ₹0/month.

## Notes

- Progress (scores, streak, review list) lives in the browser's
  localStorage — clearing site data resets it.
- Gemini free tier is ~250 requests/day for gemini-2.5-flash; each topic,
  unlock, quiz round, and daily news fetch is one request.
