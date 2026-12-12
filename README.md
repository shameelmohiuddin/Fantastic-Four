# CivicLens

**CivicLens** turns vague resident complaints and photos into structured, verified, priority-ranked municipal issue reports — powered by the **Google Gemini API** (`@google/genai`, `gemini-3.5-flash-lite`).

## Features:
- **Multimodal Intake & Adaptive Follow-ups (`POST /api/analyze`)**: Accepts photo + text (English, Kannada, Hindi, or code-mixed) + optional OpenStreetMap pin (`lat`/`lng`), scores completeness, and asks 2–3 targeted follow-up questions only for missing details.
- **Evidence Honesty Panel**: Separates **Visible in photo** vs **You said** vs **Uncertain** so AI never presents unverified claims as fact.
- **Editable Report Draft (`POST /api/draft`)**: Generates a formal report with generic department routing, urgency, and an explicit `"AI suggestion. Please review before submitting."` banner.
- **Multimodal Duplicate Detection & Clustering (`POST /api/reports`)**: Compares new submissions (photo + text + coordinates) against open issues and merges duplicates (`Reported by N residents`).
- **Context-Aware Priority Ranking**: Scores open issues using urgency, duplicate count, real-world context (e.g., near a school or bus stop), and age.
- **Multi-Key Failover & Call Log**: Rotates across `GEMINI_KEY_1..4` on `429`/quota errors and logs every Gemini call in a collapsible UI trace.

## local setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add at least `GEMINI_KEY_1`:
   ```env
   PORT=3000
   GEMINI_MODEL=gemini-3.5-flash-lite
   GEMINI_KEY_1=your_google_ai_studio_key
   ```
3. Seed demo reports:
   ```bash
   npm run seed
   ```
4. Start the server:
   ```bash
   npm start
   ```
   Open `http://localhost:3000`.

## Deployed using vercel
- `vercel.json` routes `/api/*` to `api/index.js` (Express app) and `/` to `public/index.html`.
- Add `GEMINI_KEY_1..4` and `GEMINI_MODEL=gemini-3.5-flash-lite` in Vercel Project Settings -> Environment Variables.
- On Vercel's read-only filesystem, reports and uploads use `/tmp` and auto-initialize from `src/seed-reports.json` on cold start.
