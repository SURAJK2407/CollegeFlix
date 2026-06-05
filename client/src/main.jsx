import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Brain,
  ClipboardCheck,
  Download,
  KeyRound,
  LogOut,
  MessageSquareText,
  NotebookPen,
  Play,
  Plus,
  Upload,
  Video
} from 'lucide-react';
import './styles.css';

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:5000/api';

function makeQrPayload(type, accessCode) {
  return JSON.stringify({ app: 'collegeflix', type, accessCode });
}

function parseQrPayload(value) {
  try {
    const parsed = JSON.parse(value);
    if (parsed.app === 'collegeflix' && parsed.type && parsed.accessCode) return parsed;
  } catch {
    return null;
  }

  const trimmed = value.trim();
  if (trimmed.startsWith('VID-')) return { app: 'collegeflix', type: 'video', accessCode: trimmed };
  if (trimmed.startsWith('QUIZ-')) return { app: 'collegeflix', type: 'quiz', accessCode: trimmed };
  return null;
}

async function downloadQr(type, accessCode, label) {
  const dataUrl = await QRCode.toDataURL(makeQrPayload(type, accessCode), {
    width: 960,
    margin: 2,
    color: {
      dark: '#070707',
      light: '#ffffff'
    }
  });
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `${label}-${accessCode}.png`.replace(/[^a-z0-9_.-]/gi, '-');
  link.click();
}

function secondsToLabel(seconds = 0) {
  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);
  return `${minutes}:${String(remaining).padStart(2, '0')}`;
}

async function api(path, options = {}) {
  const token = localStorage.getItem('collegeflix_token');
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Request failed' }));
    throw new Error(error.message || 'Request failed');
  }

  if (response.status === 204) return null;
  return response.json();
}

function useAuth() {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('collegeflix_user');
    return stored ? JSON.parse(stored) : null;
  });

  const saveSession = (session) => {
    localStorage.setItem('collegeflix_token', session.token);
    localStorage.setItem('collegeflix_user', JSON.stringify(session.user));
    setUser(session.user);
  };

  const logout = () => {
    localStorage.removeItem('collegeflix_token');
    localStorage.removeItem('collegeflix_user');
    setUser(null);
  };

  return { user, saveSession, logout };
}

function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('student');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    major: 'Computer Science'
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const selectRole = (nextRole) => {
    setRole(nextRole);
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const path = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        mode === 'login'
          ? { email: form.email, password: form.password, role }
          : {
              name: form.name,
              email: form.email,
              password: form.password,
              role,
              major: form.major,
              interests: ['algorithms', 'databases', 'machine-learning']
            };
      const session = await api(path, { method: 'POST', body: JSON.stringify(payload) });
      onAuth(session);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-hero">
        <div className="brand-lockup">
          <div className="brand-mark">C</div>
          <span>CollegeFlix</span>
        </div>
        <h1>Private lecture streaming for teachers and students.</h1>
        <p>
          Teachers upload videos and publish access codes. Students unlock videos and quizzes only with the matching code.
        </p>
      </section>

      <section className="auth-panel">
        <div className="mode-switch" role="tablist">
          <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>
            Login
          </button>
          <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>
            Signup
          </button>
        </div>

        <div className="role-switch">
          <button type="button" className={role === 'student' ? 'active' : ''} onClick={() => selectRole('student')}>
            Student
          </button>
          <button type="button" className={role === 'teacher' ? 'active' : ''} onClick={() => selectRole('teacher')}>
            Teacher
          </button>
        </div>

        <form onSubmit={submit}>
          {mode === 'register' && (
            <>
              <label>
                Name
                <input
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Your name"
                  required
                />
              </label>
              <label>
                Department / Major
                <input
                  value={form.major}
                  onChange={(event) => setForm({ ...form, major: event.target.value })}
                  placeholder="Computer Science"
                />
              </label>
            </>
          )}
          <label>
            Email
            <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
          </label>
          <label>
            Password
            <input
              type="password"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              required
            />
          </label>
          {error && <div className="error">{error}</div>}
          <button className="primary-button" disabled={loading}>
            {loading ? 'Please wait...' : mode === 'login' ? `Login as ${role}` : `Create ${role} account`}
          </button>
        </form>
      </section>
    </main>
  );
}

function Topbar({ user, onLogout }) {
  return (
    <header className="topbar">
      <div className="brand-lockup compact">
        <div className="brand-mark">C</div>
        <span>CollegeFlix</span>
      </div>
      <div className="user-pill">{user.role === 'teacher' ? 'Teacher' : 'Student'}: {user.name}</div>
      <button className="icon-button" onClick={onLogout} title="Logout">
        <LogOut size={19} />
      </button>
    </header>
  );
}

function TeacherDashboard({ user, onLogout }) {
  const [lectures, setLectures] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [reports, setReports] = useState([]);
  const [expandedQuizId, setExpandedQuizId] = useState(null);
  const [tempQuestions, setTempQuestions] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [message, setMessage] = useState('');
  const [uploadForm, setUploadForm] = useState({
    title: '',
    description: '',
    courseCode: '',
    category: 'Computer Science',
    level: 'Beginner',
    durationSeconds: 900,
    videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    thumbnailUrl: '',
    tags: 'lecture, college',
    transcript: '',
    summary: ''
  });
  const [quizForm, setQuizForm] = useState({
    lectureId: '',
    title: '',
    mode: 'manual',
    validationMode: 'teacher',
    questionsText:
      'What is the main topic?|Option A,Option B,Option C|Option A\nWhich point should students remember?|First point,Second point,Third point|First point'
  });

  const load = async () => {
    const data = await api('/teacher/lectures');
    setLectures(data.lectures);
    setQuizzes(data.quizzes);
    setQuizForm((current) => ({ ...current, lectureId: current.lectureId || data.lectures[0]?._id || '' }));
    
    try {
      const reportData = await api('/teacher/quiz-reports');
      setReports(reportData.reports || []);
    } catch (err) {
      console.error('Failed to load quiz reports', err);
    }
  };

  useEffect(() => {
    load().catch((error) => setMessage(error.message));
  }, []);

  const uploadLecture = async (event) => {
    event.preventDefault();
    setMessage('');
    setErrorMsg('');
    const formData = new FormData();
    Object.entries(uploadForm).forEach(([key, value]) => formData.append(key, value));
    const file = event.currentTarget.video.files[0];
    if (file) formData.append('video', file);
    try {
      const data = await api('/teacher/lectures', { method: 'POST', body: formData });
      setMessage(`Video uploaded. Access code: ${data.lecture.accessCode}`);
      await load();
    } catch (err) {
      setErrorMsg(err.message || 'Upload failed.');
    }
  };

  const parseQuestions = () => {
    return quizForm.questionsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [prompt, options, correctAnswer] = line.split('|');
        return {
          prompt: prompt?.trim(),
          options: options?.split(',').map((option) => option.trim()).filter(Boolean) || [],
          correctAnswer: correctAnswer?.trim()
        };
      });
  };

  const generateAiQuestions = async () => {
    if (!quizForm.lectureId) {
      setErrorMsg('Please select a lecture first.');
      return;
    }
    setGenerating(true);
    setErrorMsg('');
    setMessage('');
    try {
      const data = await api(`/teacher/lectures/${quizForm.lectureId}/generate-quiz`, { method: 'POST' });
      setTempQuestions(data.questions || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to generate quiz questions.');
    } finally {
      setGenerating(false);
    }
  };

  const updateTempQuestion = (index, field, value) => {
    setTempQuestions((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const updateTempOption = (qIndex, optIndex, value) => {
    setTempQuestions((prev) => {
      const next = [...prev];
      const options = [...next[qIndex].options];
      const oldOptVal = options[optIndex];
      options[optIndex] = value;
      next[qIndex] = { ...next[qIndex], options };
      
      if (next[qIndex].correctAnswer === oldOptVal) {
        next[qIndex].correctAnswer = value;
      }
      return next;
    });
  };

  const addTempOption = (qIndex) => {
    setTempQuestions((prev) => {
      const next = [...prev];
      const options = [...next[qIndex].options, `Option ${next[qIndex].options.length + 1}`];
      next[qIndex] = { ...next[qIndex], options };
      return next;
    });
  };

  const removeTempOption = (qIndex, optIndex) => {
    setTempQuestions((prev) => {
      const next = [...prev];
      const options = next[qIndex].options.filter((_, idx) => idx !== optIndex);
      let correctAnswer = next[qIndex].correctAnswer;
      if (!options.includes(correctAnswer)) {
        correctAnswer = options[0] || '';
      }
      next[qIndex] = { ...next[qIndex], options, correctAnswer };
      return next;
    });
  };

  const removeTempQuestion = (index) => {
    setTempQuestions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const addTempQuestion = () => {
    setTempQuestions((prev) => [
      ...prev,
      {
        prompt: 'New Question',
        options: ['Option 1', 'Option 2', 'Option 3'],
        correctAnswer: 'Option 1'
      }
    ]);
  };

  const selectMode = (mode) => {
    setQuizForm((prev) => ({ ...prev, mode }));
    setTempQuestions([]);
    setErrorMsg('');
  };

  const handleLectureChange = (e) => {
    setQuizForm((prev) => ({ ...prev, lectureId: e.target.value }));
    setTempQuestions([]);
    setErrorMsg('');
  };

  const createQuiz = async (event) => {
    event.preventDefault();
    setMessage('');
    setErrorMsg('');

    const questionsPayload = quizForm.mode === 'manual' ? parseQuestions() : tempQuestions;
    if (questionsPayload.length === 0) {
      setErrorMsg('The quiz must contain at least one question.');
      return;
    }

    for (let i = 0; i < questionsPayload.length; i++) {
      const q = questionsPayload[i];
      if (!q.correctAnswer || !q.options.includes(q.correctAnswer)) {
        setErrorMsg(`Question ${i + 1} must have a valid selected correct answer.`);
        return;
      }
    }

    try {
      const payload = {
        lectureId: quizForm.lectureId,
        title: quizForm.title,
        mode: quizForm.mode,
        validationMode: quizForm.validationMode,
        questions: questionsPayload
      };
      const data = await api('/teacher/quizzes', { method: 'POST', body: JSON.stringify(payload) });
      setMessage(`Quiz created. Access code: ${data.quiz.accessCode}`);
      setTempQuestions([]);
      await load();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to create quiz.');
    }
  };

  const validateQuiz = async (id) => {
    const data = await api(`/teacher/quizzes/${id}/validate-ai`, { method: 'POST', body: JSON.stringify({}) });
    setMessage(data.quiz.aiFeedback);
    await load();
  };

  return (
    <main className="app-shell">
      <Topbar user={user} onLogout={onLogout} />
      <section className="dashboard-grid">
        <div className="tool-panel">
          <h2><Upload size={20} /> Upload Video</h2>
          <form onSubmit={uploadLecture}>
            <input name="video" type="file" accept="video/*" />
            <label>Title<input value={uploadForm.title} onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })} required /></label>
            <label>Description<textarea value={uploadForm.description} onChange={(e) => setUploadForm({ ...uploadForm, description: e.target.value })} /></label>
            <label>Course Code<input value={uploadForm.courseCode} onChange={(e) => setUploadForm({ ...uploadForm, courseCode: e.target.value })} /></label>
            <label>Video URL<input value={uploadForm.videoUrl} onChange={(e) => setUploadForm({ ...uploadForm, videoUrl: e.target.value })} /></label>
            <label>Transcript<textarea value={uploadForm.transcript} onChange={(e) => setUploadForm({ ...uploadForm, transcript: e.target.value })} /></label>
            <label>Summary<textarea value={uploadForm.summary} onChange={(e) => setUploadForm({ ...uploadForm, summary: e.target.value })} /></label>
            <button className="primary-button"><Plus size={18} /> Upload and Generate Code</button>
          </form>
        </div>

        <div className="tool-panel">
          <h2><ClipboardCheck size={20} /> Create Quiz</h2>
          <form onSubmit={createQuiz}>
            <label>
              Lecture
              <select value={quizForm.lectureId} onChange={handleLectureChange} required>
                <option value="">Select lecture</option>
                {lectures.map((lecture) => <option key={lecture._id} value={lecture._id}>{lecture.title}</option>)}
              </select>
            </label>
            <label>Quiz Title<input value={quizForm.title} onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })} /></label>
            <div className="role-switch">
              <button type="button" className={quizForm.mode === 'manual' ? 'active' : ''} onClick={() => selectMode('manual')}>Manual</button>
              <button type="button" className={quizForm.mode === 'ai' ? 'active' : ''} onClick={() => selectMode('ai')}>Generate with AI</button>
            </div>
            <div className="role-switch">
              <button type="button" className={quizForm.validationMode === 'teacher' ? 'active' : ''} onClick={() => setQuizForm({ ...quizForm, validationMode: 'teacher' })}>Teacher validates</button>
              <button type="button" className={quizForm.validationMode === 'ai' ? 'active' : ''} onClick={() => setQuizForm({ ...quizForm, validationMode: 'ai' })}>AI validates</button>
            </div>
            {quizForm.mode === 'manual' && (
              <label>
                Questions
                <textarea value={quizForm.questionsText} onChange={(e) => setQuizForm({ ...quizForm, questionsText: e.target.value })} />
              </label>
            )}
            {quizForm.mode === 'ai' && (
              <div>
                <button
                  type="button"
                  className="secondary-button full-width"
                  onClick={generateAiQuestions}
                  disabled={generating || !quizForm.lectureId}
                >
                  {generating ? 'Generating Questions with Groq...' : 'Generate Questions with AI'}
                </button>

                {tempQuestions.length > 0 && (
                  <div className="ai-preview-container">
                    <h3>Generated Questions Preview & Edit</h3>
                    {tempQuestions.map((q, qIndex) => (
                      <div className="preview-question-card" key={qIndex}>
                        <div className="card-header">
                          <strong>Question {qIndex + 1}</strong>
                          <button
                            type="button"
                            className="delete-btn"
                            onClick={() => removeTempQuestion(qIndex)}
                          >
                            Remove
                          </button>
                        </div>
                        <label>
                          Prompt
                          <input
                            value={q.prompt}
                            onChange={(e) => updateTempQuestion(qIndex, 'prompt', e.target.value)}
                            required
                          />
                        </label>
                        <div className="options-editor">
                          <label>Options (select the radio button next to the correct answer)</label>
                          {q.options.map((opt, optIndex) => (
                            <div className="option-line" key={optIndex}>
                              <input
                                type="radio"
                                name={`correct-${qIndex}`}
                                checked={q.correctAnswer === opt}
                                onChange={() => updateTempQuestion(qIndex, 'correctAnswer', opt)}
                                required
                              />
                              <input
                                value={opt}
                                onChange={(e) => updateTempOption(qIndex, optIndex, e.target.value)}
                                placeholder={`Option ${optIndex + 1}`}
                                required
                              />
                              <button
                                type="button"
                                className="delete-btn"
                                onClick={() => removeTempOption(qIndex, optIndex)}
                                disabled={q.options.length <= 1}
                              >
                                Delete
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            className="secondary-button small"
                            style={{ alignSelf: 'start', marginTop: '6px' }}
                            onClick={() => addTempOption(qIndex)}
                          >
                            + Add Option
                          </button>
                        </div>
                      </div>
                    ))}
                    <div className="editor-actions">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={addTempQuestion}
                      >
                        + Add Question
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            <button className="primary-button" disabled={generating}><Plus size={18} /> Create Quiz Code</button>
          </form>
          {errorMsg && <div className="error" style={{ marginTop: '14px' }}>{errorMsg}</div>}
          {message && <div className="success">{message}</div>}
        </div>
      </section>

      <section className="course-row">
        <h2><Video size={20} /> Your Videos</h2>
        <div className="card-row">
          {lectures.map((lecture) => (
            <article className="lecture-card static-card" key={lecture._id}>
              <img src={lecture.thumbnailUrl} alt="" />
              <div className="lecture-card-body">
                <div className="tag-row"><span>{lecture.courseCode || 'COURSE'}</span><span>{lecture.accessCode}</span></div>
                <h3>{lecture.title}</h3>
                <p>{lecture.description}</p>
                <button
                  className="secondary-button full-width"
                  onClick={() => downloadQr('video', lecture.accessCode, lecture.title || 'video')}
                >
                  <Download size={17} /> Download Video QR
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="course-row">
        <h2><ClipboardCheck size={20} /> Your Quizzes</h2>
        <div className="quiz-list">
          {quizzes.map((quiz) => (
            <article className="quiz-item" key={quiz._id}>
              <div>
                <strong>{quiz.title}</strong>
                <span>Access code: {quiz.accessCode}</span>
                {quiz.aiFeedback && <p>{quiz.aiFeedback}</p>}
              </div>
              <div className="quiz-actions">
                <button className="secondary-button" onClick={() => downloadQr('quiz', quiz.accessCode, quiz.title || 'quiz')}>
                  <Download size={17} /> QR
                </button>
                <button className="secondary-button" onClick={() => validateQuiz(quiz._id)}>Validate with AI</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="course-row">
        <h2><ClipboardCheck size={20} /> Quiz Submissions & Analysis</h2>
        {reports.length === 0 ? (
          <div className="panel-section" style={{ textAlign: 'center', color: '#aaa' }}>
            No quiz submissions yet.
          </div>
        ) : (
          <div className="quiz-reports-list">
            {reports.map((report) => {
              const { quiz, attempts, analysis } = report;
              const isExpanded = expandedQuizId === quiz._id;
              return (
                <div key={quiz._id} className="report-card">
                  <div className="report-summary" onClick={() => setExpandedQuizId(isExpanded ? null : quiz._id)}>
                    <div className="report-summary-info">
                      <h3>{quiz.title}</h3>
                      <p className="meta-line">Access Code: <strong>{quiz.accessCode}</strong> | {analysis.totalAttempts} Submissions</p>
                    </div>
                    <div className="report-summary-stats">
                      {analysis.totalAttempts > 0 && (
                        <span className="avg-score-badge">
                          Avg: {analysis.averageScore} / {quiz.questions.length}
                        </span>
                      )}
                      <button className="secondary-button small" type="button">
                        {isExpanded ? 'Hide Details' : 'Analyze'}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="report-details">
                      {analysis.totalAttempts === 0 ? (
                        <p style={{ padding: '10px 0', color: '#aaa', margin: 0 }}>No students have attempted this quiz yet.</p>
                      ) : (
                        <>
                          <div className="stats-grid">
                            <div className="stat-card">
                              <span className="stat-label">Total Attempts</span>
                              <span className="stat-val">{analysis.totalAttempts}</span>
                            </div>
                            <div className="stat-card">
                              <span className="stat-label">Average Score</span>
                              <span className="stat-val">{analysis.averageScore}</span>
                            </div>
                            <div className="stat-card">
                              <span className="stat-label">Highest Score</span>
                              <span className="stat-val">{analysis.highestScore}</span>
                            </div>
                            <div className="stat-card">
                              <span className="stat-label">Lowest Score</span>
                              <span className="stat-val">{analysis.lowestScore}</span>
                            </div>
                          </div>

                          <div className="details-section">
                            <h4>Question Analysis</h4>
                            <div className="question-analysis-list">
                              {analysis.questionAnalysis.map((qa, index) => (
                                <div key={qa.questionId || index} className="qa-item">
                                  <div className="qa-item-header">
                                    <span>Q{index + 1}: {qa.prompt}</span>
                                    <span className="qa-rate">{qa.successRate}% correct</span>
                                  </div>
                                  <div className="progress-track-bar">
                                    <div className="progress-fill-bar" style={{ width: `${qa.successRate}%` }}></div>
                                  </div>
                                  <div className="qa-meta">
                                    <span>Correct answers: {qa.correctCount} / {analysis.totalAttempts} students</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="details-section">
                            <h4>Student Performance Log</h4>
                            <div style={{ overflowX: 'auto' }}>
                              <table className="student-reports-table">
                                <thead>
                                  <tr>
                                    <th>Student Name</th>
                                    <th>Email</th>
                                    <th>Score</th>
                                    <th>Accuracy</th>
                                    <th>Date Submitted</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {attempts.map((attempt) => {
                                    const accuracy = ((attempt.score / attempt.total) * 100).toFixed(0);
                                    let badgeClass = 'badge-medium';
                                    if (Number(accuracy) >= 80) badgeClass = 'badge-high';
                                    if (Number(accuracy) < 50) badgeClass = 'badge-low';

                                    return (
                                      <tr key={attempt._id}>
                                        <td>{attempt.studentName}</td>
                                        <td>{attempt.studentEmail}</td>
                                        <td>{attempt.score} / {attempt.total}</td>
                                        <td>
                                          <span className={`accuracy-badge ${badgeClass}`}>
                                            {accuracy}%
                                          </span>
                                        </td>
                                        <td>{new Date(attempt.createdAt).toLocaleString()}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

function QrScanner({ onScan }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const startScanner = async () => {
    setMessage('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setActive(true);

      const canvas = document.createElement('canvas');
      const canvasContext = canvas.getContext('2d', { willReadFrequently: true });

      const scan = async () => {
        if (!streamRef.current) return;

        if (videoRef.current && videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA) {
          canvas.height = videoRef.current.videoHeight;
          canvas.width = videoRef.current.videoWidth;
          canvasContext.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
          const imageData = canvasContext.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });

          if (code) {
            const parsed = parseQrPayload(code.data);
            if (parsed) {
              streamRef.current.getTracks().forEach((track) => track.stop());
              streamRef.current = null;
              setActive(false);
              await onScan(parsed).catch((error) => setMessage(error.message));
              return;
            }
            setMessage('QR found, but it is not a CollegeFlix access QR.');
          }
        }
        requestAnimationFrame(scan);
      };

      requestAnimationFrame(scan);
    } catch (error) {
      setMessage(error.message || 'Could not open camera.');
    }
  };

  const stopScanner = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setActive(false);
  };

  return (
    <div className="scanner-panel">
      <div className="scanner-actions">
        <button className="secondary-button" type="button" onClick={active ? stopScanner : startScanner}>
          {active ? 'Stop Scanner' : 'Scan QR'}
        </button>
      </div>
      <video ref={videoRef} className={active ? 'scanner-video active' : 'scanner-video'} muted playsInline />
      {message && <div className="error">{message}</div>}
    </div>
  );
}

function StudentDashboard({ user, onLogout, onOpenLecture }) {
  const [lectures, setLectures] = useState([]);
  const [videoCode, setVideoCode] = useState('');
  const [quizCode, setQuizCode] = useState('');
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');

  const loadLectures = async () => {
    const data = await api('/lectures');
    setLectures(data.lectures);
  };

  useEffect(() => {
    loadLectures().catch(() => {});
  }, []);

  const unlockVideoByCode = async (accessCode) => {
    setMessage('');
    const data = await api('/student/unlock-video', { method: 'POST', body: JSON.stringify({ accessCode }) });
    await loadLectures();
    onOpenLecture(data.lecture._id);
  };

  const unlockQuizByCode = async (accessCode) => {
    setMessage('');
    const data = await api('/student/unlock-quiz', { method: 'POST', body: JSON.stringify({ accessCode }) });
    setQuiz(data.quiz);
    setAnswers({});
    setResult(null);
  };

  const unlockVideo = async (event) => {
    event.preventDefault();
    await unlockVideoByCode(videoCode);
  };

  const unlockQuiz = async (event) => {
    event.preventDefault();
    await unlockQuizByCode(quizCode);
  };

  const handleQrScan = async (payload) => {
    if (payload.type === 'video') {
      setVideoCode(payload.accessCode);
      await unlockVideoByCode(payload.accessCode);
      return;
    }

    if (payload.type === 'quiz') {
      setQuizCode(payload.accessCode);
      await unlockQuizByCode(payload.accessCode);
      return;
    }

    setMessage('Unsupported QR type.');
  };

  const submitQuiz = async (event) => {
    event.preventDefault();
    const data = await api(`/quizzes/${quiz._id}/submit`, { method: 'POST', body: JSON.stringify({ answers }) });
    setResult(`Score: ${data.score}/${data.total}`);
  };

  return (
    <main className="app-shell">
      <Topbar user={user} onLogout={onLogout} />
      <section className="student-actions">
        <form className="access-panel" onSubmit={unlockVideo}>
          <h2><KeyRound size={20} /> View Video</h2>
          <input value={videoCode} onChange={(e) => setVideoCode(e.target.value)} placeholder="Enter video access code" required />
          <button className="primary-button"><Play size={18} /> Unlock Video</button>
        </form>
        <form className="access-panel" onSubmit={unlockQuiz}>
          <h2><ClipboardCheck size={20} /> Take Quiz</h2>
          <input value={quizCode} onChange={(e) => setQuizCode(e.target.value)} placeholder="Enter quiz access code" required />
          <button className="primary-button"><ClipboardCheck size={18} /> Unlock Quiz</button>
        </form>
      </section>
      <section className="course-row">
        <h2><KeyRound size={20} /> Scan Teacher QR</h2>
        <QrScanner onScan={handleQrScan} />
      </section>
      {message && <div className="error">{message}</div>}

      <section className="course-row">
        <h2><Video size={20} /> Unlocked Videos</h2>
        <div className="card-row">
          {lectures.map((lecture) => (
            <button className="lecture-card" key={lecture._id} onClick={() => onOpenLecture(lecture._id)}>
              <img src={lecture.thumbnailUrl} alt="" />
              <div className="lecture-card-body">
                <div className="tag-row"><span>{lecture.courseCode}</span><span>{lecture.level}</span></div>
                <h3>{lecture.title}</h3>
                <p>{lecture.description}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {quiz && (
        <section className="quiz-panel">
          <h2>{quiz.title}</h2>
          <form onSubmit={submitQuiz}>
            {quiz.questions.map((question) => (
              <div className="question-block" key={question._id}>
                <strong>{question.prompt}</strong>
                {question.options.map((option) => (
                  <label className="radio-line" key={option}>
                    <input
                      type="radio"
                      name={question._id}
                      value={option}
                      checked={answers[question._id] === option}
                      onChange={() => setAnswers({ ...answers, [question._id]: option })}
                      required
                    />
                    {option}
                  </label>
                ))}
              </div>
            ))}
            <button className="primary-button">Submit Quiz</button>
          </form>
          {result && <div className="success">{result}</div>}
        </section>
      )}
    </main>
  );
}

function WatchPage({ lectureId, onBack }) {
  const [lecture, setLecture] = useState(null);
  const [notes, setNotes] = useState([]);
  const [noteBody, setNoteBody] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [currentTime, setCurrentTime] = useState(0);
  const videoRef = useRef(null);

  useEffect(() => {
    async function load() {
      const data = await api(`/lectures/${lectureId}`);
      setLecture(data.lecture);
      setNotes(data.notes);
      setTimeout(() => {
        if (videoRef.current && data.progress?.positionSeconds) videoRef.current.currentTime = data.progress.positionSeconds;
      }, 0);
    }
    load();
  }, [lectureId]);

  const track = async (eventType, metadata = {}) => {
    await api(`/lectures/${lectureId}/analytics`, {
      method: 'POST',
      body: JSON.stringify({ eventType, positionSeconds: Math.floor(videoRef.current?.currentTime || currentTime), metadata })
    }).catch(() => {});
  };

  const saveProgress = async () => {
    const positionSeconds = Math.floor(videoRef.current?.currentTime || 0);
    const completed = lecture ? positionSeconds >= lecture.durationSeconds * 0.9 : false;
    await api(`/lectures/${lectureId}/progress`, { method: 'PUT', body: JSON.stringify({ positionSeconds, completed }) }).catch(() => {});
  };

  const addNote = async (event) => {
    event.preventDefault();
    const note = await api(`/lectures/${lectureId}/notes`, {
      method: 'POST',
      body: JSON.stringify({ timestampSeconds: Math.floor(videoRef.current?.currentTime || currentTime), body: noteBody })
    });
    setNotes((items) => [...items, note.note].sort((a, b) => a.timestampSeconds - b.timestampSeconds));
    setNoteBody('');
  };

  const askQuestion = async (event) => {
    event.preventDefault();
    const result = await api(`/lectures/${lectureId}/ask`, { method: 'POST', body: JSON.stringify({ question }) });
    setAnswer(result);
    await track('question_asked', { question });
  };

  if (!lecture) return <div className="screen-message">Opening lecture...</div>;

  return (
    <main className="watch-shell">
      <header className="watch-header">
        <button className="secondary-button" onClick={onBack}>Back</button>
        <div><span>{lecture.courseCode}</span><h1>{lecture.title}</h1></div>
      </header>
      <section className="watch-grid">
        <div className="player-column">
          <video
            ref={videoRef}
            className="video-player"
            src={lecture.videoUrl}
            controls
            poster={lecture.thumbnailUrl}
            onPlay={() => track('play')}
            onPause={saveProgress}
            onEnded={() => { saveProgress(); track('complete'); }}
            onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
          />
          <div className="lecture-details">
            <div className="tag-row"><span>{lecture.instructor}</span><span>{secondsToLabel(currentTime)} watched</span></div>
            <p>{lecture.description}</p>
          </div>
        </div>
        <aside className="study-panel">
          <section className="panel-section">
            <h2><Brain size={19} /> Summary</h2>
            <p>{lecture.summary}</p>
          </section>
          <section className="panel-section">
            <h2><MessageSquareText size={19} /> Ask While Watching</h2>
            <form className="inline-form" onSubmit={askQuestion}>
              <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about this lecture" required />
              <button className="primary-button">Ask</button>
            </form>
            {answer && <div className="answer-box"><strong>{answer.confidence} confidence</strong><p>{answer.answer}</p><span>{answer.source}</span></div>}
          </section>
          <section className="panel-section">
            <h2><NotebookPen size={19} /> Timestamp Notes</h2>
            <form className="note-form" onSubmit={addNote}>
              <textarea value={noteBody} onChange={(event) => setNoteBody(event.target.value)} placeholder={`Note at ${secondsToLabel(currentTime)}`} required />
              <button className="primary-button">Save Note</button>
            </form>
            <div className="notes-list">
              {notes.map((note) => (
                <article key={note._id} className="note-item">
                  <button onClick={() => { videoRef.current.currentTime = note.timestampSeconds; videoRef.current.play(); }}>{secondsToLabel(note.timestampSeconds)}</button>
                  <p>{note.body}</p>
                </article>
              ))}
            </div>
          </section>
        </aside>
      </section>
    </main>
  );
}

function App() {
  const { user, saveSession, logout } = useAuth();
  const [lectureId, setLectureId] = useState(null);

  if (!user) return <AuthScreen onAuth={saveSession} />;
  if (lectureId) return <WatchPage lectureId={lectureId} onBack={() => setLectureId(null)} />;
  if (user.role === 'teacher') return <TeacherDashboard user={user} onLogout={logout} />;
  return <StudentDashboard user={user} onLogout={logout} onOpenLecture={setLectureId} />;
}

createRoot(document.getElementById('root')).render(<App />);
