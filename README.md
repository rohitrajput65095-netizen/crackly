# Crackly — Interactive K-12 AI Classroom

**Live Demo:** https://crackly-classroom.vercel.app

Crackly is an interactive, voice-guided AI classroom for Class 1–12 students (CBSE, ICSE, State Boards, and JEE/NEET prep). It streams step-by-step lessons on a live smartboard with KaTeX math rendering, interactive visuals, multilingual narration (English, Hindi, Hinglish), Photo Scan OCR, Mistake Notebook, and downloadable Revision PDFs.

## Key Engineering Highlights
- **Step-by-Step Beat Streaming (`/api/teach`):** Generates structured pedagogical steps instead of monolithic text blocks.
- **Deterministic Math QA Gate (`src/lib/mathEval.ts`):** Validates consecutive algebraic/trigonometric derivations, catches silent coefficient drift, and enforces regression checks (`tests/verify-ellipse.mjs`).
- **Interactive Visual Lab (`src/components/visuals/InteractiveLabStage.tsx`):** Topic-gated interactive diagrams (Ray Optics, Conic Sections, Ellipse Optimization, Human Physiology).
- **Multimodal & Study Tools:** Photo Scan OCR (`/api/scan`), voice narration (`/api/speak`), Auto Mistake Notebook, Flashcards, and Revision PDFs.

## Tech Stack
- **Frontend:** Next.js 16 (App Router), React, TypeScript, Tailwind CSS, Framer Motion, KaTeX
- **AI & Voice:** Gemini API, Web Speech / TTS
- **Backend & Auth:** Next.js API Routes, Supabase

## Run Locally
```bash
git clone https://github.com/rohitrajput65095-netizen/crackly.git
cd crackly
npm install
# Add GEMINI_API_KEY and Supabase keys in .env.local
npm run dev
