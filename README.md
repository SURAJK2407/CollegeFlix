# CollegeFlix

A MERN prototype for a Netflix-style college lecture platform.

## Features

- Student login and registration with JWT auth
- Course and lecture browsing
- Video watch page with continue-watching progress
- Personalized recommendations
- Timestamped notes synchronized with lecture playback
- AI-style lecture summaries
- Ask questions while watching and receive answers from lecture content
- Playback analytics event tracking

## Project Structure

```text
client/   React + Vite frontend
server/   Express + MongoDB API
```

## Prerequisites

- Node.js 18+
- MongoDB running locally, or a MongoDB Atlas connection string

If login/register fail, first check that the backend is running and MongoDB is reachable. This app uses `mongodb://127.0.0.1:27017/collegeflix` by default.

## Setup

```bash
npm run install:all
cp server/.env.example server/.env
npm run seed
npm run dev
```

On Windows PowerShell, use:

```powershell
npm run install:all
Copy-Item server/.env.example server/.env
npm run seed
npm run dev
```

The frontend runs on `http://localhost:5173`.
The backend runs on `http://localhost:5000`.

## Demo Login

After seeding:

- Student email: `demo@student.edu`
- Teacher email: `teacher@college.edu`
- Password for both: `password123`

Demo access codes:

- Video: `VID-GRAPH1`
- Quiz: `QUIZ-GRAPH1`

Teachers can upload lectures and the app generates a video access code. Teachers can also create manual quizzes or generate a basic AI-style quiz from lecture content. Students must enter the video or quiz access code before viewing that content.

## Notes

The current AI summary and Q&A behavior is implemented as a deterministic mock that uses the lecture transcript. Replace `buildAiAnswer` and stored summaries in `server/src/index.js` with a real LLM call when you are ready to connect OpenAI or another provider.
