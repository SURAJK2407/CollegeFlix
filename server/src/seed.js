import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true, lowercase: true },
  passwordHash: String,
  role: { type: String, enum: ['student', 'teacher'], default: 'student' },
  major: String,
  interests: [String]
});

const lectureSchema = new mongoose.Schema(
  {
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    title: String,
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
    accessCode: { type: String, unique: true },
    tags: [String]
  },
  { timestamps: true }
);

const quizSchema = new mongoose.Schema(
  {
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    lecture: { type: mongoose.Schema.Types.ObjectId, ref: 'Lecture' },
    title: String,
    accessCode: String,
    validationMode: String,
    aiValidated: Boolean,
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
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    lecture: { type: mongoose.Schema.Types.ObjectId, ref: 'Lecture' },
    accessCode: String
  },
  { timestamps: true }
);

const User = mongoose.model('User', userSchema);
const Lecture = mongoose.model('Lecture', lectureSchema);
const Quiz = mongoose.model('Quiz', quizSchema);
const AccessGrant = mongoose.model('AccessGrant', accessGrantSchema);

const sampleVideo = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';

async function seed() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/collegeflix';
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });

  await mongoose.connection.db.dropDatabase();

  const passwordHash = await bcrypt.hash('password123', 10);
  const teacher = await User.findOneAndUpdate(
    { email: 'teacher@college.edu' },
    {
      name: 'Dr. Meera Iyer',
      email: 'teacher@college.edu',
      passwordHash,
      role: 'teacher',
      major: 'Computer Science',
      interests: ['graphs', 'databases']
    },
    { upsert: true, new: true }
  );

  const student = await User.findOneAndUpdate(
    { email: 'demo@student.edu' },
    {
      name: 'Demo Student',
      email: 'demo@student.edu',
      passwordHash,
      role: 'student',
      major: 'Computer Science',
      interests: ['algorithms', 'machine-learning', 'databases']
    },
    { upsert: true, new: true }
  );

  const lecture = await Lecture.create({
    teacher: teacher._id,
    title: 'Data Structures: Graph Traversal',
    description: 'Breadth-first search, depth-first search, and when to use each traversal strategy.',
    courseCode: 'CS201',
    instructor: teacher.name,
    category: 'Computer Science',
    level: 'Intermediate',
    durationSeconds: 1840,
    videoUrl: sampleVideo,
    thumbnailUrl:
      'https://images.unsplash.com/photo-1555949963-aa79dcee981c?auto=format&fit=crop&w=1200&q=80',
    transcript:
      'Graphs model relationships between entities. Breadth-first search explores neighbors level by level and is useful for shortest paths in unweighted graphs. Depth-first search explores as far as possible along a branch before backtracking. DFS is useful for cycle detection, topological ordering, and connected components.',
    summary:
      'This lecture explains graph representation, BFS, DFS, shortest paths in unweighted graphs, cycle detection, and dependency ordering.',
    accessCode: 'VID-GRAPH1',
    tags: ['graphs', 'algorithms', 'bfs', 'dfs']
  });

  await Quiz.create({
    teacher: teacher._id,
    lecture: lecture._id,
    title: 'Graph Traversal Check',
    accessCode: 'QUIZ-GRAPH1',
    validationMode: 'ai',
    aiValidated: true,
    aiFeedback: 'AI validation passed: every question has a prompt and correct answer.',
    questions: [
      {
        prompt: 'Which traversal explores neighbors level by level?',
        options: ['BFS', 'DFS', 'Binary search', 'Merge sort'],
        correctAnswer: 'BFS'
      },
      {
        prompt: 'Which traversal is commonly useful for cycle detection?',
        options: ['DFS', 'Random walk', 'Bubble sort', 'Linear search'],
        correctAnswer: 'DFS'
      }
    ]
  });

  console.log('Seeded teacher, student, lecture and quiz');
  console.log('Teacher login: teacher@college.edu / password123');
  console.log('Student login: demo@student.edu / password123');
  console.log('Video access code: VID-GRAPH1');
  console.log('Quiz access code: QUIZ-GRAPH1');
  await mongoose.disconnect();
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
