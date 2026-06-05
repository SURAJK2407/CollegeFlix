import 'dotenv/config';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import morgan from 'morgan';
import multer from 'multer';

const app = express();
const upload = multer({ dest: 'uploads/' });

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '2mb' }));
app.use(morgan('dev'));
app.use('/uploads', express.static('uploads'));

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['student', 'teacher'], default: 'student' },
    major: { type: String, default: 'Computer Science' },
    interests: [{ type: String }]
  },
  { timestamps: true }
);

const lectureSchema = new mongoose.Schema(
  {
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    title: { type: String, required: true },
    description: String,
    courseCode: String,
    instructor: String,
    category: String,
    level: String,
    durationSeconds: Number,
    videoUrl: String,
    thumbnailUrl: String,
    transcript: String,
    summary: String,
    accessCode: { type: String, required: true, unique: true },
    tags: [{ type: String }]
  },
  { timestamps: true }
);

const quizSchema = new mongoose.Schema(
  {
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lecture: { type: mongoose.Schema.Types.ObjectId, ref: 'Lecture', required: true },
    title: { type: String, required: true },
    accessCode: { type: String, required: true },
    validationMode: { type: String, enum: ['teacher', 'ai'], default: 'teacher' },
    aiValidated: { type: Boolean, default: false },
    aiFeedback: String,
    questions: [
      {
        prompt: String,
        options: [String],
        correctAnswer: String
      }
    ]
  },
  { timestamps: true }
);

const accessGrantSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lecture: { type: mongoose.Schema.Types.ObjectId, ref: 'Lecture', required: true },
    accessCode: { type: String, required: true }
  },
  { timestamps: true }
);

accessGrantSchema.index({ user: 1, lecture: 1 }, { unique: true });

const progressSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lecture: { type: mongoose.Schema.Types.ObjectId, ref: 'Lecture', required: true },
    positionSeconds: { type: Number, default: 0 },
    completed: { type: Boolean, default: false },
    lastWatchedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

progressSchema.index({ user: 1, lecture: 1 }, { unique: true });

const noteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lecture: { type: mongoose.Schema.Types.ObjectId, ref: 'Lecture', required: true },
    timestampSeconds: { type: Number, required: true },
    body: { type: String, required: true }
  },
  { timestamps: true }
);

const quizAttemptSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    quiz: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true },
    answers: mongoose.Schema.Types.Mixed,
    score: Number,
    total: Number
  },
  { timestamps: true }
);

const analyticsSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lecture: { type: mongoose.Schema.Types.ObjectId, ref: 'Lecture', required: true },
    eventType: { type: String, required: true },
    positionSeconds: Number,
    metadata: mongoose.Schema.Types.Mixed
  },
  { timestamps: true }
);

const User = mongoose.model('User', userSchema);
const Lecture = mongoose.model('Lecture', lectureSchema);
const Quiz = mongoose.model('Quiz', quizSchema);
const AccessGrant = mongoose.model('AccessGrant', accessGrantSchema);
const Progress = mongoose.model('Progress', progressSchema);
const Note = mongoose.model('Note', noteSchema);
const QuizAttempt = mongoose.model('QuizAttempt', quizAttemptSchema);
const AnalyticsEvent = mongoose.model('AnalyticsEvent', analyticsSchema);

function createToken(user) {
  return jwt.sign({ sub: user._id, email: user.email, role: user.role }, process.env.JWT_SECRET || 'dev-secret', {
    expiresIn: '7d'
  });
}

async function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ message: 'Missing auth token' });

  try {
    const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET || 'dev-secret');
    const user = await User.findById(payload.sub).select('-passwordHash');
    if (!user) return res.status(401).json({ message: 'User not found' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: 'Invalid auth token' });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) return res.status(403).json({ message: `${role} access required` });
    next();
  };
}

function serializeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    major: user.major,
    interests: user.interests
  };
}

function makeAccessCode(prefix = 'CLS') {
  return `${prefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

function buildAiAnswer(lecture, question) {
  const transcript = lecture.transcript || '';
  const words = question.toLowerCase().split(/\W+/).filter((word) => word.length > 3);
  const sentences = transcript.split(/(?<=[.!?])\s+/);
  const matches = sentences
    .map((sentence) => ({
      sentence,
      score: words.filter((word) => sentence.toLowerCase().includes(word)).length
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.sentence);

  return {
    answer: `Based on this lecture, ${matches.length ? matches.join(' ') : lecture.summary}`,
    confidence: matches.length ? 'medium' : 'low',
    source: matches.length ? 'matched transcript excerpts' : 'lecture summary'
  };
}

function generateQuizFromLecture(lecture) {
  const tags = lecture.tags?.length ? lecture.tags : ['lecture'];
  return [
    {
      prompt: `Which topic is most central to "${lecture.title}"?`,
      options: [tags[0], 'Campus events', 'Sports analytics', 'Library policy'],
      correctAnswer: tags[0]
    },
    {
      prompt: `What should students review after watching this lecture?`,
      options: ['The lecture summary and transcript', 'Only the thumbnail', 'Unrelated notes', 'No material'],
      correctAnswer: 'The lecture summary and transcript'
    },
    {
      prompt: `Who teaches this lecture?`,
      options: [lecture.instructor || 'The instructor', 'The student', 'The librarian', 'The registrar'],
      correctAnswer: lecture.instructor || 'The instructor'
    }
  ];
}

function validateQuizWithAi(quiz) {
  const missingAnswers = quiz.questions.filter((question) => !question.prompt || !question.correctAnswer).length;
  return {
    aiValidated: missingAnswers === 0,
    aiFeedback:
      missingAnswers === 0
        ? 'AI validation passed: every question has a prompt and correct answer.'
        : `AI validation found ${missingAnswers} question(s) missing a prompt or correct answer.`
  };
}

async function canAccessLecture(user, lectureId) {
  if (user.role === 'teacher') {
    return Boolean(await Lecture.exists({ _id: lectureId, teacher: user._id }));
  }
  return Boolean(await AccessGrant.exists({ user: user._id, lecture: lectureId }));
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'collegeflix-api' });
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, password, role = 'student', major, interests = [] } = req.body;
    const email = req.body.email?.trim().toLowerCase();
    if (!name || !email || !password) return res.status(400).json({ message: 'Name, email and password are required' });
    if (!['student', 'teacher'].includes(role)) return res.status(400).json({ message: 'Invalid role' });

    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ message: 'Email is already registered' });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash, role, major, interests });
    res.status(201).json({ token: createToken(user), user: serializeUser(user) });
  } catch (error) {
    console.error('Register failed:', error);
    res.status(503).json({ message: 'Registration failed. Check that MongoDB is running.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { password, role } = req.body;
    const email = req.body.email?.trim().toLowerCase();
    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ message: 'Invalid email or password' });
    if (role && user.role !== role) return res.status(403).json({ message: `This account is registered as ${user.role}` });

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ message: 'Invalid email or password' });

    res.json({ token: createToken(user), user: serializeUser(user) });
  } catch (error) {
    console.error('Login failed:', error);
    res.status(503).json({ message: 'Login failed. Check that MongoDB is running and seeded.' });
  }
});

app.get('/api/me', auth, (req, res) => {
  res.json({ user: serializeUser(req.user) });
});

app.get('/api/teacher/lectures', auth, requireRole('teacher'), async (req, res) => {
  const lectures = await Lecture.find({ teacher: req.user._id }).sort({ createdAt: -1 }).lean();
  const quizzes = await Quiz.find({ teacher: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ lectures, quizzes });
});

app.post('/api/teacher/lectures', auth, requireRole('teacher'), upload.single('video'), async (req, res) => {
  const { title, description, courseCode, category, level, transcript, summary, tags } = req.body;
  if (!title) return res.status(400).json({ message: 'Title is required' });

  const lecture = await Lecture.create({
    teacher: req.user._id,
    title,
    description,
    courseCode,
    instructor: req.user.name,
    category,
    level,
    durationSeconds: Number(req.body.durationSeconds || 0),
    videoUrl: req.file ? `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}` : req.body.videoUrl,
    thumbnailUrl:
      req.body.thumbnailUrl ||
      'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80',
    transcript,
    summary: summary || `Summary for ${title}.`,
    accessCode: makeAccessCode('VID'),
    tags: tags ? tags.split(',').map((tag) => tag.trim()).filter(Boolean) : []
  });

  res.status(201).json({ lecture });
});

app.post('/api/teacher/quizzes', auth, requireRole('teacher'), async (req, res) => {
  const { lectureId, title, questions = [], mode = 'manual', validationMode = 'teacher' } = req.body;
  const lecture = await Lecture.findOne({ _id: lectureId, teacher: req.user._id }).lean();
  if (!lecture) return res.status(404).json({ message: 'Teacher lecture not found' });

  const quizQuestions = (mode === 'ai' && (!questions || questions.length === 0)) ? generateQuizFromLecture(lecture) : questions;
  const quiz = new Quiz({
    teacher: req.user._id,
    lecture: lecture._id,
    title: title || `${lecture.title} Quiz`,
    accessCode: makeAccessCode('QUIZ'),
    validationMode,
    questions: quizQuestions
  });

  if (validationMode === 'ai') {
    Object.assign(quiz, validateQuizWithAi(quiz));
  }

  await quiz.save();
  res.status(201).json({ quiz });
});

app.post('/api/teacher/quizzes/:id/validate-ai', auth, requireRole('teacher'), async (req, res) => {
  const quiz = await Quiz.findOne({ _id: req.params.id, teacher: req.user._id });
  if (!quiz) return res.status(404).json({ message: 'Quiz not found' });
  Object.assign(quiz, validateQuizWithAi(quiz));
  await quiz.save();
  res.json({ quiz });
});

app.get('/api/teacher/quiz-reports', auth, requireRole('teacher'), async (req, res) => {
  try {
    const quizzes = await Quiz.find({ teacher: req.user._id }).sort({ createdAt: -1 }).lean();
    const quizIds = quizzes.map((q) => q._id);
    const attempts = await QuizAttempt.find({ quiz: { $in: quizIds } })
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    const reports = quizzes.map((quiz) => {
      const quizAttempts = attempts.filter((a) => String(a.quiz) === String(quiz._id));
      const totalAttempts = quizAttempts.length;

      let analysis = {
        totalAttempts,
        averageScore: 0,
        highestScore: 0,
        lowestScore: 0,
        questionAnalysis: []
      };

      if (totalAttempts > 0) {
        const scores = quizAttempts.map((a) => a.score);
        analysis.averageScore = parseFloat((scores.reduce((sum, s) => sum + s, 0) / totalAttempts).toFixed(2));
        analysis.highestScore = Math.max(...scores);
        analysis.lowestScore = Math.min(...scores);

        analysis.questionAnalysis = quiz.questions.map((question) => {
          const correctCount = quizAttempts.filter(
            (a) => a.answers && a.answers[String(question._id)] === question.correctAnswer
          ).length;
          return {
            questionId: question._id,
            prompt: question.prompt,
            correctCount,
            successRate: parseFloat(((correctCount / totalAttempts) * 100).toFixed(1))
          };
        });
      }

      return {
        quiz,
        attempts: quizAttempts.map((a) => ({
          _id: a._id,
          studentName: a.user?.name || 'Unknown Student',
          studentEmail: a.user?.email || 'Unknown Email',
          score: a.score,
          total: a.total,
          createdAt: a.createdAt,
          answers: a.answers
        })),
        analysis
      };
    });

    res.json({ reports });
  } catch (error) {
    console.error('Failed to get quiz reports:', error);
    res.status(500).json({ message: 'Failed to retrieve quiz reports' });
  }
});

app.post('/api/teacher/lectures/:id/generate-quiz', auth, requireRole('teacher'), async (req, res) => {
  try {
    const lecture = await Lecture.findOne({ _id: req.params.id, teacher: req.user._id }).lean();
    if (!lecture) return res.status(404).json({ message: 'Lecture not found' });

    const groqKey = process.env.GROQ_API_KEY;
    if (!groqKey) {
      return res.status(400).json({
        message: 'Groq API Key is missing. Please add GROQ_API_KEY to your server/.env file.'
      });
    }

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${groqKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          {
            role: 'system',
            content: `You are an AI assistant that generates multiple-choice quizzes for lectures. You must respond with a JSON object. The JSON object must contain a "questions" array. Each question must be an object with the fields:
- "prompt": string (the question text)
- "options": array of strings (exactly 3 or 4 options)
- "correctAnswer": string (must exactly match one of the strings in the options array)

Example format:
{
  "questions": [
    {
      "prompt": "What is the complexity of binary search?",
      "options": ["O(N)", "O(log N)", "O(N log N)"],
      "correctAnswer": "O(log N)"
    }
  ]
}`
          },
          {
            role: 'user',
            content: `Generate a 3-question multiple-choice quiz for the following lecture:
Title: ${lecture.title}
Instructor: ${lecture.instructor || 'Unknown'}
Description: ${lecture.description || ''}
Summary: ${lecture.summary || ''}
Transcript: ${lecture.transcript || ''}`
          }
        ],
        response_format: { type: 'json_object' }
      })
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error?.message || 'Failed to call Groq API');
    }

    const content = result.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Groq API returned an empty completion response.');
    }

    const parsed = JSON.parse(content);
    if (!parsed.questions || !Array.isArray(parsed.questions)) {
      throw new Error('Invalid quiz format returned by AI. Missing questions array.');
    }

    res.json({ questions: parsed.questions });
  } catch (error) {
    console.error('Failed to generate quiz with Groq:', error);
    res.status(500).json({ message: error.message || 'Failed to generate quiz with AI' });
  }
});

app.post('/api/student/unlock-video', auth, requireRole('student'), async (req, res) => {
  const { accessCode } = req.body;
  const lecture = await Lecture.findOne({ accessCode }).lean();
  if (!lecture) return res.status(404).json({ message: 'Invalid video access code' });

  await AccessGrant.findOneAndUpdate(
    { user: req.user._id, lecture: lecture._id },
    { accessCode },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  res.json({ lecture });
});

app.post('/api/student/unlock-quiz', auth, requireRole('student'), async (req, res) => {
  const { accessCode } = req.body;
  const quiz = await Quiz.findOne({ accessCode }).populate('lecture').lean();
  if (!quiz) return res.status(404).json({ message: 'Invalid quiz access code' });

  await AccessGrant.findOneAndUpdate(
    { user: req.user._id, lecture: quiz.lecture._id },
    { accessCode: quiz.lecture.accessCode },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  res.json({
    quiz: {
      ...quiz,
      questions: quiz.questions.map((question) => ({
        _id: question._id,
        prompt: question.prompt,
        options: question.options
      }))
    }
  });
});

app.get('/api/lectures', auth, async (req, res) => {
  if (req.user.role === 'teacher') {
    const lectures = await Lecture.find({ teacher: req.user._id }).sort({ createdAt: -1 }).lean();
    return res.json({ lectures });
  }

  const grants = await AccessGrant.find({ user: req.user._id }).lean();
  const lectureIds = grants.map((grant) => grant.lecture);
  const lectures = await Lecture.find({ _id: { $in: lectureIds } }).sort({ createdAt: -1 }).lean();
  const progress = await Progress.find({ user: req.user._id }).lean();
  const progressByLecture = new Map(progress.map((item) => [String(item.lecture), item]));

  res.json({
    lectures: lectures.map((lecture) => ({
      ...lecture,
      progress: progressByLecture.get(String(lecture._id)) || null
    }))
  });
});

app.get('/api/recommendations', auth, async (_req, res) => {
  res.json({ recommendations: [] });
});

app.get('/api/lectures/:id', auth, async (req, res) => {
  const allowed = await canAccessLecture(req.user, req.params.id);
  if (!allowed) return res.status(403).json({ message: 'Enter the correct access code before viewing this lecture' });

  const lecture = await Lecture.findById(req.params.id).lean();
  if (!lecture) return res.status(404).json({ message: 'Lecture not found' });

  const [progress, notes] = await Promise.all([
    Progress.findOne({ user: req.user._id, lecture: lecture._id }).lean(),
    Note.find({ user: req.user._id, lecture: lecture._id }).sort({ timestampSeconds: 1 }).lean()
  ]);

  res.json({ lecture, progress, notes });
});

app.put('/api/lectures/:id/progress', auth, async (req, res) => {
  if (!(await canAccessLecture(req.user, req.params.id))) return res.status(403).json({ message: 'Lecture access required' });
  const { positionSeconds = 0, completed = false } = req.body;
  const progress = await Progress.findOneAndUpdate(
    { user: req.user._id, lecture: req.params.id },
    { positionSeconds, completed, lastWatchedAt: new Date() },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  res.json({ progress });
});

app.post('/api/lectures/:id/notes', auth, async (req, res) => {
  if (!(await canAccessLecture(req.user, req.params.id))) return res.status(403).json({ message: 'Lecture access required' });
  const { timestampSeconds, body } = req.body;
  if (!body?.trim()) return res.status(400).json({ message: 'Note body is required' });
  const note = await Note.create({ user: req.user._id, lecture: req.params.id, timestampSeconds, body: body.trim() });
  res.status(201).json({ note });
});

app.delete('/api/notes/:id', auth, async (req, res) => {
  await Note.deleteOne({ _id: req.params.id, user: req.user._id });
  res.status(204).end();
});

app.post('/api/lectures/:id/ask', auth, async (req, res) => {
  if (!(await canAccessLecture(req.user, req.params.id))) return res.status(403).json({ message: 'Lecture access required' });
  const { question } = req.body;
  if (!question?.trim()) return res.status(400).json({ message: 'Question is required' });
  const lecture = await Lecture.findById(req.params.id).lean();
  if (!lecture) return res.status(404).json({ message: 'Lecture not found' });
  res.json({ question, ...buildAiAnswer(lecture, question.trim()) });
});

app.post('/api/lectures/:id/analytics', auth, async (req, res) => {
  if (!(await canAccessLecture(req.user, req.params.id))) return res.status(403).json({ message: 'Lecture access required' });
  const { eventType, positionSeconds, metadata = {} } = req.body;
  if (!eventType) return res.status(400).json({ message: 'Event type is required' });
  const event = await AnalyticsEvent.create({ user: req.user._id, lecture: req.params.id, eventType, positionSeconds, metadata });
  res.status(201).json({ event });
});

app.post('/api/quizzes/:id/submit', auth, requireRole('student'), async (req, res) => {
  const quiz = await Quiz.findById(req.params.id).lean();
  if (!quiz) return res.status(404).json({ message: 'Quiz not found' });
  if (!(await canAccessLecture(req.user, quiz.lecture))) return res.status(403).json({ message: 'Quiz access required' });

  const answers = req.body.answers || {};
  const total = quiz.questions.length;
  const score = quiz.questions.reduce((sum, question) => {
    return sum + (answers[String(question._id)] === question.correctAnswer ? 1 : 0);
  }, 0);
  const attempt = await QuizAttempt.create({ user: req.user._id, quiz: quiz._id, answers, score, total });
  res.status(201).json({ attempt, score, total });
});

const port = process.env.PORT || 5000;
const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/collegeflix';

mongoose
  .connect(mongoUri, { serverSelectionTimeoutMS: 5000 })
  .then(() => {
    app.listen(port, () => {
      console.log(`CollegeFlix API running on http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error('Failed to connect to MongoDB', error);
    process.exit(1);
  });
