# CollegeFlix

A MERN prototype for a Netflix-style college lecture platform.

## Features

- Student and teacher signup/login with JWT auth
- Teacher lecture upload with access-code generation
- Teacher quiz creation manually or through mock AI generation
- Teacher quiz validation manually or through mock AI validation
- Downloadable QR codes for video and quiz access
- Student unlock by access code or camera QR scan
- Video watch page with continue-watching progress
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

## Usage Flow

There are no demo accounts. `npm run seed` resets the database to empty.

1. Signup as a teacher.
2. Login as the teacher.
3. Upload a lecture. The app generates a video access code.
4. Create a quiz for that lecture. The app generates a quiz access code.
5. Download QR codes from the teacher dashboard.
6. Signup/login as a student.
7. Enter an access code or scan a teacher QR to unlock a video or quiz.

QR scanning uses the browser `BarcodeDetector` API. If the browser does not support QR detection, students can still enter the access code manually.

## Notes

The current AI summary and Q&A behavior is implemented as a deterministic mock that uses the lecture transcript. Replace `buildAiAnswer` and stored summaries in `server/src/index.js` with a real LLM call when you are ready to connect OpenAI or another provider.
