# SecureAI Interview Platform — Master Implementation Plan v2
## For AI Agent Execution

> **Read every section completely before making any change. Follow the numbered order exactly. Do not skip steps. Do not add features out of order.**

---

## Table of Contents

1. [Current State Analysis](#1-current-state-analysis)
2. [Tech Stack Decision](#2-tech-stack-decision)
3. [Phase 1 — Fix Existing Bugs & Logical Errors](#3-phase-1--fix-existing-bugs--logical-errors)
4. [Phase 2 — Remove All Hardcoded / Mock Data](#4-phase-2--remove-all-hardcoded--mock-data)
5. [Phase 3 — Fix Non-Working Features](#5-phase-3--fix-non-working-features)
6. [Phase 4 — New Feature: Job Postings & Resume Matching](#6-phase-4--new-feature-job-postings--resume-matching)
7. [Phase 5 — New Database Schemas](#7-phase-5--new-database-schemas)
8. [Phase 6 — New and Updated API Routes](#8-phase-6--new-and-updated-api-routes)
9. [Phase 7 — Backend Implementation (Gateway Service)](#9-phase-7--backend-implementation-gateway-service)
10. [Phase 8 — Frontend Implementation](#10-phase-8--frontend-implementation)
11. [Phase 9 — Environment Variables](#11-phase-9--environment-variables)
12. [Phase 10 — Implementation Order Checklist](#12-phase-10--implementation-order-checklist)

---

## 1. Current State Analysis

### What currently works
- Firebase auth (Google + Email/Password login)
- Role selection (applicant / interviewer)
- Profile completion flow
- WebRTC video interview room (peer-to-peer, encrypted)
- Web Speech API live transcription saved to MongoDB
- AI report generation via Gemini after interview ends
- Report viewing page
- Interviewer dashboard: accept requests, view transcript modal
- Applicant dashboard: request interview, view history

### Confirmed bugs (must fix first)
- **BUG-1**: `createUser` in `Login.tsx` calls `POST /api/users` on every login, risking role overwrite for returning users.
- **BUG-2**: Stats cards on both dashboards show **hardcoded mock numbers** (`dashboardStats` from `mockData.ts`), not real data from the DB.
- **BUG-3**: The `monthlyInterviewData` area chart on `ApplicantDashboard` is 100% hardcoded mock data — never shows real interview activity.
- **BUG-4**: `transcriptMessages` is imported in `InterviewRoom.tsx` from `mockData.ts` — it's imported but not used to populate the transcript panel, so the panel is always empty on load.
- **BUG-5**: Signaling server `disconnect` handler has an orphaned inline MongoDB `require` block that was partially removed but the logic to notify the gateway is incomplete — the internal disconnect route exists in `internalRoutes.js` but the signaling server is not calling it correctly.
- **BUG-6**: `Average Score` stat on ApplicantDashboard is always hardcoded to `stats.averageScore` — never calculated from real report data.
- **BUG-7**: `getFirebaseToken` function is called in `InterviewRoom.tsx` but is NOT imported or defined there — this causes a ReferenceError when the interview access verification runs.
- **BUG-8**: `InterviewRoom.tsx` has a `/interview-room` route linked from the applicant dashboard ("AI Mock Interview" button) but this route does NOT exist in `App.tsx` — clicking it leads to the 404 page.

### Hardcoded components to fix
- `dashboardStats` (applicant + interviewer) — from `mockData.ts`
- `monthlyInterviewData` — from `mockData.ts`
- `transcriptMessages` — imported in `InterviewRoom.tsx` but unused

### Non-working features
- "AI Mock Interview" button links to `/interview-room` — route doesn't exist
- Average Score stat is always static
- Signaling disconnect → gateway notification (partial implementation)

---

## 2. Tech Stack Decision

Use **only free, open-source tools**. No paid services beyond what's already in use.

### Current stack (keep as-is)
| Layer | Technology |
|---|---|
| Frontend | React + TypeScript + Vite + Tailwind CSS + shadcn/ui |
| Auth | Firebase Auth (free tier) |
| Database | MongoDB Atlas (free tier M0) |
| Backend | Node.js + Express |
| Real-time | Socket.IO |
| AI Report | Google Gemini API (free tier) |
| Video | WebRTC (browser-native, free) |
| Speech | Web Speech API (browser-native, free) |

### New additions for Job Posting + Resume Matching
| Need | Technology | Why |
|---|---|---|
| PDF text extraction (backend) | `pdf-parse` npm package | Free, no external service needed |
| Resume ↔ JD similarity scoring | Gemini API (already integrated) | Reuse existing AI integration. No RAG or LangChain needed — Gemini can read both texts directly in one prompt and return a structured match score. RAG/LangChain would add complexity for no benefit at this scale. |
| File uploads (PDF) | `multer` npm package + store base64 or text in MongoDB | Free, no S3 needed. Extract text on upload, store the raw text. PDFs themselves are NOT stored — only extracted text is stored. This keeps MongoDB free-tier usage low. |

**Decision on RAG / LangChain**: **Do NOT use RAG or LangChain.** The resume matching use case is a single document comparison (one resume vs one JD). LangChain is for querying large corpora. Gemini with a well-crafted prompt handles this perfectly in one API call. Adding LangChain would be over-engineering.

---

## 3. Phase 1 — Fix Existing Bugs & Logical Errors

Fix all bugs in this order before touching anything else.

---

### FIX-1: `getFirebaseToken` is undefined in InterviewRoom.tsx

**File:** `frontend/src/pages/InterviewRoom.tsx`

**Problem:** `InterviewRoom.tsx` calls `getFirebaseToken()` in `verifyInterviewAccess` but the function is never imported or defined. This throws `ReferenceError: getFirebaseToken is not defined` immediately on mount, breaking the entire room.

**Fix:** Replace the manual fetch with `authFetch` from utils, which already handles token injection. Find this block:

```typescript
// FIND and REPLACE this block in verifyInterviewAccess:
const response = await fetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/${roomId}`, {
  headers: { 'Authorization': `Bearer ${await getFirebaseToken()}` }
});
```

Replace with:

```typescript
const { authFetch } = await import('@/utils/authFetch');
const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/${roomId}`);
```

Also remove the `import { authFetch } from '@/utils/authFetch';` static import at the top of the file (if it exists) since it will conflict with the dynamic import. Use only the dynamic import.

---

### FIX-2: Login.tsx calls POST /api/users on every login (role overwrite risk)

**File:** `frontend/src/pages/Login.tsx`

**Problem:** On every sign-in (including returning users), Login.tsx calls `POST /api/users`. The backend now correctly returns existing users without overwriting, but the frontend still sends an unnecessary body with potentially missing `role`. This is fragile and must be fixed properly.

**Fix:** Find the `saveUserToDB` function (or equivalent) in Login.tsx. Replace its entire logic so:
- On login, call `GET /api/users/me` to check if user exists.
- If 200 OK → user exists, read `.role`, navigate to their dashboard.
- If 404 → new user, navigate to `/select-role`.
- `POST /api/users` is NEVER called from Login.tsx. It is only called from `RoleSelection.tsx` (which already does this correctly).

Replace the function with:

```typescript
const checkExistingUser = async (): Promise<{ role: string; _id: string } | null> => {
  try {
    const { authFetch } = await import('@/utils/authFetch');
    const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`);
    if (response.status === 404) return null; // new user
    if (response.ok) {
      const data = await response.json();
      localStorage.setItem('userMongoId', data._id);
      localStorage.setItem('userRole', data.role);
      return data;
    }
    return null;
  } catch {
    return null;
  }
};

// After sign-in succeeds (both Google and Email flows), replace saveUserToDB call with:
const userData = await checkExistingUser();
if (userData?.role === 'applicant') {
  navigate('/applicant');
} else if (userData?.role === 'interviewer') {
  navigate('/interviewer');
} else {
  navigate('/select-role');
}
```

---

### FIX-3: Missing /interview-room route (AI Mock Interview button is broken)

**File:** `frontend/src/App.tsx` and `frontend/src/pages/ApplicantDashboard.tsx`

**Problem:** The "AI Mock Interview" button in `ApplicantDashboard.tsx` links to `/interview-room`, but this route does not exist in `App.tsx`. Clicking it navigates to the NotFound (404) page.

**Two-part fix:**

**Part A — Create a placeholder page** `frontend/src/pages/AIMockInterview.tsx`:

```typescript
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Bot } from 'lucide-react';

export default function AIMockInterview() {
  return (
    <DashboardLayout role="applicant">
      <div className="flex flex-col items-center justify-center h-96 gap-4 text-center">
        <Bot className="h-16 w-16 text-muted-foreground opacity-40" />
        <h2 className="text-2xl font-bold">AI Mock Interview</h2>
        <p className="text-muted-foreground max-w-md">
          Practice interviews powered by AI are coming soon. 
          For now, request a live interview with a real interviewer from the dashboard.
        </p>
      </div>
    </DashboardLayout>
  );
}
```

**Part B — Add the route in App.tsx.** Add inside `<Routes>`:

```typescript
import AIMockInterview from "./pages/AIMockInterview";

// Add this route:
<Route
  path="/interview-room"
  element={
    <RoleProtectedRoute requiredRole="applicant">
      <AIMockInterview />
    </RoleProtectedRoute>
  }
/>
```

---

### FIX-4: Signaling disconnect → Gateway notification (incomplete)

**File:** `services/signaling/src/index.js`

**Problem:** The disconnect handler needs to call the Gateway's internal route to mark an interview as cancelled if it was in `pending` status and a user disconnects. Check the current disconnect handler and ensure it matches this pattern:

```javascript
socket.on('disconnect', async () => {
  for (const roomId in rooms) {
    const index = rooms[roomId]?.indexOf(socket.id);
    if (index !== -1 && index !== undefined) {
      // Notify gateway to cancel the interview if it was pending
      if (/^[0-9a-fA-F]{24}$/.test(roomId)) {
        try {
          await axios.put(
            `${process.env.GATEWAY_URL}/internal/interviews/${roomId}/disconnect`,
            {},
            { headers: { 'x-internal-secret': process.env.INTERNAL_SECRET } }
          );
        } catch (err) {
          console.error('[Signaling] Failed to notify gateway on disconnect:', err.message);
        }
      }
      rooms[roomId].splice(index, 1);
      if (rooms[roomId].length === 0) delete rooms[roomId];
    }
  }
  // Clean up publicKeys
  for (const roomId in publicKeys) {
    if (publicKeys[roomId]?.[socket.id]) {
      delete publicKeys[roomId][socket.id];
      if (Object.keys(publicKeys[roomId]).length === 0) delete publicKeys[roomId];
    }
  }
  console.log('User disconnected:', socket.id);
});
```

Ensure `axios` is already required at the top of `signaling/src/index.js`. If not, add:

```javascript
const axios = require('axios');
```

Add to `services/signaling/.env`:
```
GATEWAY_URL=http://localhost:4000
INTERNAL_SECRET=your-secret-key-here
```

Ensure the internal secret in `services/gateway/.env` matches:
```
INTERNAL_SECRET=your-secret-key-here
```

---

## 4. Phase 2 — Remove All Hardcoded / Mock Data

---

### MOCK-1: Replace hardcoded dashboard stats with real API data

**Files:** `frontend/src/pages/ApplicantDashboard.tsx` and `frontend/src/pages/InterviewerDashboard.tsx`

**Problem:** Both dashboards import `dashboardStats` and `monthlyInterviewData` from `mockData.ts` and display them as real numbers. The stats for total interviews and pending/completed are now correctly fetched via `myInterviews`, but the fallback still uses mock data (`|| stats.totalInterviews` etc.).

**Fix in ApplicantDashboard.tsx:**

Remove the import:
```typescript
// DELETE this line:
import { dashboardStats, monthlyInterviewData } from '@/data/mockData';
```

Remove the line at the top of the component:
```typescript
// DELETE this line:
const stats = dashboardStats.applicant;
```

Replace all four `<StatsCard>` usages with computed values from `myInterviews`:

```typescript
// Add this computed block after state declarations:
const totalInterviews = myInterviews.length;
const completedInterviews = myInterviews.filter(i => i.status === 'completed').length;
const pendingInterviews = myInterviews.filter(i => i.status === 'pending').length;

// Average score: compute from reports if available, otherwise show '--'
const [averageScore, setAverageScore] = useState<string>('--');

// Then in StatsCards:
<StatsCard title="Total Interviews" value={totalInterviews} icon={Calendar} description="All time" />
<StatsCard title="Completed" value={completedInterviews} icon={Video} />
<StatsCard title="Pending" value={pendingInterviews} icon={FileText} description="Awaiting acceptance" />
<StatsCard title="Average Score" value={averageScore} icon={TrendingUp} />
```

**Replace the hardcoded area chart with real data:**

In `ApplicantDashboard.tsx`, remove `monthlyInterviewData` usage. Replace the chart with a dynamically computed monthly aggregation:

```typescript
// After myInterviews is fetched, compute chart data:
const computeMonthlyData = (interviews: any[]) => {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const counts: Record<string, number> = {};
  interviews.forEach(i => {
    const date = new Date(i.createdAt);
    const key = months[date.getMonth()];
    counts[key] = (counts[key] || 0) + 1;
  });
  // Return last 6 months
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const key = months[d.getMonth()];
    return { month: key, interviews: counts[key] || 0 };
  });
};

// Use in state:
const [chartData, setChartData] = useState<any[]>([]);

// In fetchData, after myInterviews is set:
setChartData(computeMonthlyData(interviewsData));

// In JSX, replace monthlyInterviewData with chartData in the AreaChart
```

**Fix in InterviewerDashboard.tsx:**

The interviewer dashboard does not import mock stats currently. Verify and ensure the stats section (if present) shows only live data from `myInterviews` and `pendingInterviews`. If mock imports remain, delete them.

---

### MOCK-2: Remove unused transcriptMessages import in InterviewRoom.tsx

**File:** `frontend/src/pages/InterviewRoom.tsx`

Find and delete this line:
```typescript
import { transcriptMessages } from '@/data/mockData';
```

The `transcriptMessages` variable is never referenced in the JSX. It was a stale import.

---

### MOCK-3: Clean up mockData.ts

**File:** `frontend/src/data/mockData.ts`

After removing the above imports from pages, check if `mockData.ts` is imported anywhere else. If it is ONLY used by dashboard stats and transcript messages (which are now removed), delete the entire file. If anything else still imports from it, keep only those exports and delete the rest.

Run a project-wide search for `from '@/data/mockData'` and `from '../data/mockData'` before deleting.

---

## 5. Phase 3 — Fix Non-Working Features

---

### NONWORK-1: Average Score computation

**File:** `frontend/src/pages/ApplicantDashboard.tsx`

After fetching `myInterviews`, fetch reports for all completed interviews and compute the average `overall` score:

```typescript
// Add this inside fetchData(), after fetching myInterviews:
const completedIds = interviewsData
  .filter((i: any) => i.status === 'completed' && i.reportId)
  .map((i: any) => i._id);

if (completedIds.length > 0) {
  const scores: number[] = [];
  for (const id of completedIds) {
    try {
      const reportRes = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/reports/${id}`);
      if (reportRes.ok) {
        const report = await reportRes.json();
        if (report?.scores?.overall !== undefined) {
          scores.push(report.scores.overall);
        }
      }
    } catch {
      // skip failed report fetches silently
    }
  }
  if (scores.length > 0) {
    const avg = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10);
    setAverageScore(`${avg}%`);
  }
}
```

**Note:** Do NOT fetch reports for every completed interview if there are many. Limit to the last 5 completed interviews to avoid hammering the API:

```typescript
const completedIds = interviewsData
  .filter((i: any) => i.status === 'completed' && i.reportId)
  .slice(0, 5)
  .map((i: any) => i._id);
```

---

### NONWORK-2: Transcript panel in InterviewRoom shows nothing on load

**File:** `frontend/src/pages/InterviewRoom.tsx`

**Problem:** The transcript state is initialized to `[]` and only updates as new speech is detected. If a user reloads/rejoins the room, they see an empty transcript panel even though previous transcripts exist in the DB.

**Fix:** Add a `loadExistingTranscripts` call on mount, after the interview access verification succeeds:

```typescript
// Add this function in InterviewRoom:
const loadExistingTranscripts = async (interviewId: string) => {
  try {
    const { authFetch } = await import('@/utils/authFetch');
    const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/transcripts/${interviewId}`);
    if (res.ok) {
      const data = await res.json();
      setTranscripts(data.map((t: any) => ({ speaker: t.speaker, text: t.text })));
    }
  } catch {
    // fail silently — real-time will still work
  }
};

// In verifyInterviewAccess, after confirming access is OK and status is 'ongoing' or 'pending':
if (response.ok) {
  const interviewData = await response.json();
  // ... existing status checks ...
  // ADD THIS after checks pass:
  await loadExistingTranscripts(roomId);
}
```

---

## 6. Phase 4 — New Feature: Job Postings & Resume Matching

This is the largest new feature. Build it after all bugs and hardcoded issues are fixed.

### Feature Overview

```
INTERVIEWER FLOW:
  1. Interviewer creates a Job Posting (title, description, requirements) — can paste text OR upload PDF
  2. Job posting is saved to MongoDB with extracted text
  3. Interviewer sees all their posted jobs and can view applicants

APPLICANT FLOW:
  1. Applicant browses all open job postings
  2. Applicant clicks "Apply" on a job
  3. Applicant uploads their resume (PDF) and optionally writes a cover note
  4. Backend extracts resume text via pdf-parse
  5. Backend sends (JD text + resume text) to Gemini for match scoring
  6. A JobApplication record is saved with the score and analysis
  7. Applicant can request a live interview directly from the application page
  8. Score is shown to both applicant and interviewer

INTERVIEW LINKING:
  When an applicant requests an interview from a job application, the interview is linked to that application (jobApplicationId field on Interview).
```

### Why NOT RAG/LangChain

LangChain + RAG are for searching across many documents. Here we are comparing exactly 2 documents (1 JD + 1 resume) in a single Gemini call. A single prompt with both texts is faster, simpler, and free. No vector DB, no embeddings, no LangChain setup required.

---

## 7. Phase 5 — New Database Schemas

### Schema 1: JobPosting

**File to create:** `services/gateway/src/models/JobPosting.js`

```javascript
const mongoose = require('mongoose');

const jobPostingSchema = new mongoose.Schema({
  interviewerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  company: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true   // Full JD text — either typed or extracted from PDF
  },
  requirements: {
    type: String,    // Optional separate requirements section
    default: ''
  },
  location: {
    type: String,
    default: 'Remote'
  },
  employmentType: {
    type: String,
    enum: ['full-time', 'part-time', 'contract', 'internship'],
    default: 'full-time'
  },
  isOpen: {
    type: Boolean,
    default: true    // Interviewer can close the posting
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('JobPosting', jobPostingSchema);
```

### Schema 2: JobApplication

**File to create:** `services/gateway/src/models/JobApplication.js`

```javascript
const mongoose = require('mongoose');

const jobApplicationSchema = new mongoose.Schema({
  jobPostingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'JobPosting',
    required: true
  },
  applicantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  resumeText: {
    type: String,
    required: true   // Extracted text from uploaded resume PDF
  },
  coverNote: {
    type: String,
    default: ''
  },
  matchScore: {
    type: Number,    // 0–100, computed by Gemini
    default: null
  },
  matchAnalysis: {
    matchedSkills: [String],
    missingSkills: [String],
    summary: String,
    recommendation: {
      type: String,
      enum: ['strong_match', 'good_match', 'partial_match', 'poor_match'],
      default: 'partial_match'
    }
  },
  status: {
    type: String,
    enum: ['applied', 'interview_requested', 'interview_scheduled', 'rejected', 'accepted'],
    default: 'applied'
  },
  interviewId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Interview',
    default: null    // Set when interview is requested from this application
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Prevent duplicate applications: one applicant per job posting
jobApplicationSchema.index({ jobPostingId: 1, applicantId: 1 }, { unique: true });

module.exports = mongoose.model('JobApplication', jobApplicationSchema);
```

### Update Schema: Interview

**File:** `services/gateway/src/models/Interview.js`

Add one field to the existing schema (after `reportId`):

```javascript
// ADD this field to interviewSchema:
jobApplicationId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: 'JobApplication',
  default: null    // null for direct interview requests, set for job-application-based interviews
},
```

---

## 8. Phase 6 — New and Updated API Routes

### New Routes Summary

| Method | Path | Who | What |
|---|---|---|---|
| POST | `/api/jobs` | Interviewer | Create a job posting (text or PDF upload) |
| GET | `/api/jobs` | Applicant | Browse all open job postings |
| GET | `/api/jobs/mine` | Interviewer | Get interviewer's own job postings |
| GET | `/api/jobs/:id` | Any auth user | Get single job posting detail |
| PUT | `/api/jobs/:id/close` | Interviewer (owner) | Close/reopen a job posting |
| DELETE | `/api/jobs/:id` | Interviewer (owner) | Delete a job posting |
| POST | `/api/jobs/:jobId/apply` | Applicant | Apply with resume PDF — triggers scoring |
| GET | `/api/jobs/:jobId/applications` | Interviewer (owner) | See all applicants for a job |
| GET | `/api/applications/mine` | Applicant | See all their applications |
| GET | `/api/applications/:id` | Owner (applicant or interviewer) | Get single application with score |
| POST | `/api/applications/:id/request-interview` | Applicant | Request interview from an application |

---

## 9. Phase 7 — Backend Implementation (Gateway Service)

### Step 7.1 — Install new dependencies

In `services/gateway/`, run:

```bash
npm install pdf-parse multer
```

- `pdf-parse` — extracts text from PDF buffers (no temp files needed)
- `multer` — handles multipart/form-data file uploads in Express

No other new packages needed.

### Step 7.2 — Create multer upload middleware

**File to create:** `services/gateway/src/middleware/upload.js`

```javascript
const multer = require('multer');

// Store files in memory (Buffer) — we extract text and discard the binary
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new Error('Only PDF files are allowed'));
    }
    cb(null, true);
  }
});

module.exports = upload;
```

### Step 7.3 — Create Job Controller

**File to create:** `services/gateway/src/controllers/jobController.js`

```javascript
const JobPosting = require('../models/JobPosting');
const JobApplication = require('../models/JobApplication');
const Interview = require('../models/Interview');
const User = require('../models/User');
const pdfParse = require('pdf-parse');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// ─── Helper: extract text from PDF buffer ──────────────────────────────────
const extractPdfText = async (buffer) => {
  try {
    const data = await pdfParse(buffer);
    return data.text.trim();
  } catch (err) {
    throw new Error('Failed to extract text from PDF: ' + err.message);
  }
};

// ─── Helper: call Gemini to score resume against JD ────────────────────────
const scoreResume = async (jdText, resumeText) => {
  const prompt = `You are an expert HR recruiter. Score how well the following resume matches the job description.

JOB DESCRIPTION:
${jdText}

RESUME:
${resumeText}

Respond ONLY with a valid JSON object. No markdown, no explanation. Use this exact structure:
{
  "matchScore": <integer 0-100>,
  "matchedSkills": ["skill1", "skill2", "skill3"],
  "missingSkills": ["skill1", "skill2", "skill3"],
  "summary": "2-3 sentence summary of how well the candidate matches",
  "recommendation": "<one of: strong_match, good_match, partial_match, poor_match>"
}

Guidelines:
- matchScore 80-100 = strong_match
- matchScore 60-79 = good_match
- matchScore 40-59 = partial_match
- matchScore 0-39 = poor_match
- Be realistic and specific. List actual skills found/missing.`;

  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-flash-latest' });
    const result = await model.generateContent(prompt);
    const rawText = result.response.text().trim();
    const cleaned = rawText.replace(/```json|```/g, '').trim();
    return JSON.parse(cleaned);
  } catch (err) {
    console.error('[Job] Failed to score resume via Gemini:', err.message);
    // Fallback if Gemini fails
    return {
      matchScore: 50,
      matchedSkills: [],
      missingSkills: [],
      summary: 'Automated scoring failed. Manual review required.',
      recommendation: 'partial_match'
    };
  }
};

// ─── POST /api/jobs ─────────────────────────────────────────────────────────
// Create a job posting. Accepts either JSON body (typed text) or multipart (PDF).
const createJob = async (req, res) => {
  try {
    const currentUser = await User.findOne({ firebaseUid: req.user.uid });
    if (!currentUser) return res.status(404).json({ error: 'User not found' });
    if (currentUser.role !== 'interviewer') return res.status(403).json({ error: 'Only interviewers can post jobs' });

    let { title, company, description, requirements, location, employmentType } = req.body;

    // If a PDF was uploaded (multer puts it in req.file), extract its text as the description
    if (req.file) {
      description = await extractPdfText(req.file.buffer);
    }

    if (!title || !company || !description) {
      return res.status(400).json({ error: 'title, company, and description (or PDF) are required' });
    }

    const job = new JobPosting({
      interviewerId: currentUser._id,
      title,
      company,
      description,
      requirements: requirements || '',
      location: location || 'Remote',
      employmentType: employmentType || 'full-time'
    });

    await job.save();
    res.json(job);
  } catch (err) {
    console.error('[Job] Error creating job:', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
};

// ─── GET /api/jobs ──────────────────────────────────────────────────────────
// Browse all open job postings (applicant view)
const getOpenJobs = async (req, res) => {
  try {
    const jobs = await JobPosting.find({ isOpen: true })
      .populate('interviewerId', 'name organization post bio specialization')
      .sort({ createdAt: -1 });
    res.json(jobs);
  } catch (err) {
    console.error('[Job] Error fetching jobs:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ─── GET /api/jobs/mine ─────────────────────────────────────────────────────
// Get interviewer's own job postings
const getMyJobs = async (req, res) => {
  try {
    const currentUser = await User.findOne({ firebaseUid: req.user.uid });
    if (!currentUser) return res.status(404).json({ error: 'User not found' });

    const jobs = await JobPosting.find({ interviewerId: currentUser._id })
      .sort({ createdAt: -1 });

    // Attach applicant count to each job
    const jobsWithCount = await Promise.all(jobs.map(async (job) => {
      const count = await JobApplication.countDocuments({ jobPostingId: job._id });
      return { ...job.toObject(), applicantCount: count };
    }));

    res.json(jobsWithCount);
  } catch (err) {
    console.error('[Job] Error fetching my jobs:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ─── GET /api/jobs/:id ──────────────────────────────────────────────────────
// Get single job posting
const getJobById = async (req, res) => {
  try {
    const job = await JobPosting.findById(req.params.id)
      .populate('interviewerId', 'name organization post bio specialization email');
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json(job);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ─── PUT /api/jobs/:id/close ────────────────────────────────────────────────
// Toggle job open/closed
const toggleJobStatus = async (req, res) => {
  try {
    const currentUser = await User.findOne({ firebaseUid: req.user.uid });
    if (!currentUser) return res.status(404).json({ error: 'User not found' });

    const job = await JobPosting.findById(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    if (!job.interviewerId.equals(currentUser._id)) return res.status(403).json({ error: 'Forbidden' });

    job.isOpen = !job.isOpen;
    await job.save();
    res.json(job);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ─── DELETE /api/jobs/:id ───────────────────────────────────────────────────
const deleteJob = async (req, res) => {
  try {
    const currentUser = await User.findOne({ firebaseUid: req.user.uid });
    if (!currentUser) return res.status(404).json({ error: 'User not found' });

    const job = await JobPosting.findById(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    if (!job.interviewerId.equals(currentUser._id)) return res.status(403).json({ error: 'Forbidden' });

    await JobPosting.findByIdAndDelete(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ─── POST /api/jobs/:jobId/apply ────────────────────────────────────────────
// Applicant applies with resume PDF — runs scoring automatically
const applyToJob = async (req, res) => {
  try {
    const currentUser = await User.findOne({ firebaseUid: req.user.uid });
    if (!currentUser) return res.status(404).json({ error: 'User not found' });
    if (currentUser.role !== 'applicant') return res.status(403).json({ error: 'Only applicants can apply' });

    const job = await JobPosting.findById(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    if (!job.isOpen) return res.status(400).json({ error: 'This job posting is closed' });

    // Check for duplicate application
    const existing = await JobApplication.findOne({
      jobPostingId: job._id,
      applicantId: currentUser._id
    });
    if (existing) return res.status(409).json({ error: 'You have already applied to this job' });

    // Resume must be uploaded as PDF
    if (!req.file) return res.status(400).json({ error: 'Resume PDF is required' });

    // Extract resume text from PDF
    const resumeText = await extractPdfText(req.file.buffer);
    if (!resumeText || resumeText.length < 50) {
      return res.status(400).json({ error: 'Could not extract text from your resume PDF. Make sure it is not a scanned image.' });
    }

    const { coverNote } = req.body;

    // Build full JD text (description + requirements)
    const jdText = [job.title, job.company, job.description, job.requirements].filter(Boolean).join('\n\n');

    // Respond early — scoring runs in background
    const application = new JobApplication({
      jobPostingId: job._id,
      applicantId: currentUser._id,
      resumeText,
      coverNote: coverNote || '',
      matchScore: null, // will be filled after scoring
      status: 'applied'
    });
    await application.save();

    // Return application immediately — score will be computed async
    res.json(application);

    // Score in background
    try {
      const scored = await scoreResume(jdText, resumeText);
      application.matchScore = scored.matchScore;
      application.matchAnalysis = {
        matchedSkills: scored.matchedSkills || [],
        missingSkills: scored.missingSkills || [],
        summary: scored.summary || '',
        recommendation: scored.recommendation || 'partial_match'
      };
      await application.save();
      console.log(`[Job] Scored application ${application._id}: ${scored.matchScore}/100`);
    } catch (err) {
      console.error('[Job] Scoring failed:', err.message);
    }
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'You have already applied to this job' });
    }
    console.error('[Job] Error applying to job:', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
};

// ─── GET /api/jobs/:jobId/applications ──────────────────────────────────────
// Interviewer sees all applicants for their job
const getJobApplications = async (req, res) => {
  try {
    const currentUser = await User.findOne({ firebaseUid: req.user.uid });
    if (!currentUser) return res.status(404).json({ error: 'User not found' });

    const job = await JobPosting.findById(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    if (!job.interviewerId.equals(currentUser._id)) return res.status(403).json({ error: 'Forbidden' });

    const applications = await JobApplication.find({ jobPostingId: job._id })
      .populate('applicantId', 'name email post organization age')
      .sort({ matchScore: -1 }); // Sort best match first

    res.json(applications);
  } catch (err) {
    console.error('[Job] Error fetching applications:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ─── GET /api/applications/mine ─────────────────────────────────────────────
// Applicant sees all their applications
const getMyApplications = async (req, res) => {
  try {
    const currentUser = await User.findOne({ firebaseUid: req.user.uid });
    if (!currentUser) return res.status(404).json({ error: 'User not found' });

    const applications = await JobApplication.find({ applicantId: currentUser._id })
      .populate('jobPostingId', 'title company location employmentType isOpen interviewerId')
      .sort({ createdAt: -1 });

    res.json(applications);
  } catch (err) {
    console.error('[Job] Error fetching my applications:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ─── GET /api/applications/:id ───────────────────────────────────────────────
// Get single application (applicant or interviewer can view)
const getApplicationById = async (req, res) => {
  try {
    const currentUser = await User.findOne({ firebaseUid: req.user.uid });
    if (!currentUser) return res.status(404).json({ error: 'User not found' });

    const application = await JobApplication.findById(req.params.id)
      .populate('jobPostingId')
      .populate('applicantId', 'name email post organization age');

    if (!application) return res.status(404).json({ error: 'Application not found' });

    // Only applicant or job's interviewer can view
    const job = application.jobPostingId;
    const isApplicant = application.applicantId._id.equals(currentUser._id);
    const isInterviewer = job.interviewerId.equals(currentUser._id);
    if (!isApplicant && !isInterviewer) return res.status(403).json({ error: 'Forbidden' });

    res.json(application);
  } catch (err) {
    console.error('[Job] Error fetching application:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ─── POST /api/applications/:id/request-interview ───────────────────────────
// Applicant requests a live interview from an application
const requestInterviewFromApplication = async (req, res) => {
  try {
    const currentUser = await User.findOne({ firebaseUid: req.user.uid });
    if (!currentUser) return res.status(404).json({ error: 'User not found' });
    if (currentUser.role !== 'applicant') return res.status(403).json({ error: 'Only applicants can request interviews' });

    const application = await JobApplication.findById(req.params.id)
      .populate('jobPostingId');
    if (!application) return res.status(404).json({ error: 'Application not found' });
    if (!application.applicantId.equals(currentUser._id)) return res.status(403).json({ error: 'Forbidden' });

    if (application.status !== 'applied') {
      return res.status(400).json({ error: 'Interview already requested or application is not in applied state' });
    }

    const interviewerId = application.jobPostingId.interviewerId;

    // Create interview linked to this application
    const interview = new Interview({
      applicantId: currentUser._id,
      interviewerId,
      status: 'pending',
      jobApplicationId: application._id
    });
    await interview.save();

    // Update application status
    application.status = 'interview_requested';
    application.interviewId = interview._id;
    await application.save();

    res.json({ interview, application });
  } catch (err) {
    console.error('[Job] Error requesting interview:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  createJob,
  getOpenJobs,
  getMyJobs,
  getJobById,
  toggleJobStatus,
  deleteJob,
  applyToJob,
  getJobApplications,
  getMyApplications,
  getApplicationById,
  requestInterviewFromApplication
};
```

### Step 7.4 — Create Job Routes file

**File to create:** `services/gateway/src/routes/jobRoutes.js`

```javascript
const express = require('express');
const upload = require('../middleware/upload');
const {
  createJob,
  getOpenJobs,
  getMyJobs,
  getJobById,
  toggleJobStatus,
  deleteJob,
  applyToJob,
  getJobApplications,
  getMyApplications,
  getApplicationById,
  requestInterviewFromApplication
} = require('../controllers/jobController');

const router = express.Router();

// Job Posting routes
router.post('/api/jobs', upload.single('jdPdf'), createJob);
router.get('/api/jobs', getOpenJobs);
router.get('/api/jobs/mine', getMyJobs);
router.get('/api/jobs/:id', getJobById);
router.put('/api/jobs/:id/close', toggleJobStatus);
router.delete('/api/jobs/:id', deleteJob);

// Application routes
router.post('/api/jobs/:jobId/apply', upload.single('resumePdf'), applyToJob);
router.get('/api/jobs/:jobId/applications', getJobApplications);
router.get('/api/applications/mine', getMyApplications);
router.get('/api/applications/:id', getApplicationById);
router.post('/api/applications/:id/request-interview', requestInterviewFromApplication);

module.exports = router;
```

### Step 7.5 — Register job routes in index.js

**File:** `services/gateway/src/index.js`

Add these two lines (in the correct positions):

```javascript
// At the top, with other requires:
const jobRoutes = require('./routes/jobRoutes');

// After existing route registrations:
app.use(jobRoutes);
```

The full route section should look like:

```javascript
app.use(userRoutes);
app.use(interviewRoutes);
app.use(transcriptRoutes);
app.use(reportRoutes);
app.use(jobRoutes);    // ADD THIS
```

### Step 7.6 — Update interviewController to support jobApplicationId

**File:** `services/gateway/src/controllers/interviewController.js`

In `createInterview`, update to accept the optional `jobApplicationId`:

```javascript
// In createInterview, find the line that creates the interview:
const newInterview = new Interview({
  applicantId,
  interviewerId,
  status: 'pending'
});

// Replace with:
const newInterview = new Interview({
  applicantId,
  interviewerId,
  status: 'pending',
  jobApplicationId: req.body.jobApplicationId || null
});
```

---

## 10. Phase 8 — Frontend Implementation

### Step 8.1 — New page: Job Board (Applicant View)

**File to create:** `frontend/src/pages/JobBoard.tsx`

This page shows all open job postings. Applicants browse and apply here.

```
LAYOUT:
- DashboardLayout (role="applicant")
- Header: "Job Board" + search bar (filter by title/company, client-side)
- Grid of job cards: each card shows title, company, location, employment type, posted by (interviewer name), "Apply" button
- Clicking "Apply" opens a dialog:
    - Text area for cover note (optional)
    - File upload for resume PDF (required)
    - Submit button
    - After submit: show loading state "Scoring your resume..." then show success with a preview score

STATE NEEDED:
- jobs: JobPosting[] — fetched from GET /api/jobs
- searchTerm: string — filters jobs client-side by title or company
- applyDialog: { open: boolean, job: JobPosting | null }
- applying: boolean
- resumeFile: File | null
- coverNote: string
- myApplications: { jobPostingId: string }[] — to show "Applied" badge on jobs already applied to
```

**Full component implementation:**

```typescript
import { useState, useEffect, useRef } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from '@/components/ui/dialog';
import { Briefcase, Search, Building, MapPin, Upload, CheckCircle, Clock } from 'lucide-react';
import { toast } from 'sonner';

export default function JobBoard() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [myApplications, setMyApplications] = useState<string[]>([]); // array of jobPostingIds
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [applyDialog, setApplyDialog] = useState<{ open: boolean; job: any | null }>({ open: false, job: null });
  const [coverNote, setCoverNote] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [applying, setApplying] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { authFetch } = await import('@/utils/authFetch');
        const [jobsRes, appsRes] = await Promise.all([
          authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/jobs`),
          authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/applications/mine`)
        ]);
        if (jobsRes.ok) setJobs(await jobsRes.json());
        if (appsRes.ok) {
          const apps = await appsRes.json();
          setMyApplications(apps.map((a: any) => a.jobPostingId?._id || a.jobPostingId));
        }
      } catch {
        toast.error('Failed to load job board');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const filteredJobs = jobs.filter(j =>
    j.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    j.company?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleApply = async () => {
    if (!resumeFile) { toast.error('Please upload your resume PDF'); return; }
    if (!applyDialog.job) return;

    setApplying(true);
    try {
      const { authFetch } = await import('@/utils/authFetch');
      const formData = new FormData();
      formData.append('resumePdf', resumeFile);
      if (coverNote.trim()) formData.append('coverNote', coverNote.trim());

      // authFetch but without Content-Type header (browser sets multipart boundary automatically)
      const { getAuth } = await import('firebase/auth');
      const token = await getAuth().currentUser?.getIdToken();

      const response = await fetch(
        `${import.meta.env.VITE_GATEWAY_URL}/api/jobs/${applyDialog.job._id}/apply`,
        {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: formData
        }
      );

      if (!response.ok) {
        const err = await response.json();
        toast.error(err.error || 'Failed to submit application');
        return;
      }

      const app = await response.json();
      setMyApplications(prev => [...prev, applyDialog.job._id]);
      setApplyDialog({ open: false, job: null });
      setCoverNote('');
      setResumeFile(null);
      toast.success('Application submitted! Scoring your resume in the background...');
    } catch {
      toast.error('Failed to submit application');
    } finally {
      setApplying(false);
    }
  };

  const employmentBadgeColor = (type: string) => {
    const map: Record<string, string> = {
      'full-time': 'bg-green-100 text-green-700',
      'part-time': 'bg-blue-100 text-blue-700',
      'contract': 'bg-orange-100 text-orange-700',
      'internship': 'bg-purple-100 text-purple-700'
    };
    return map[type] || 'bg-gray-100 text-gray-700';
  };

  return (
    <DashboardLayout role="applicant">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Briefcase className="h-6 w-6" /> Job Board
            </h1>
            <p className="text-muted-foreground">Browse open positions and apply with your resume</p>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by title or company..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Jobs Grid */}
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Briefcase className="mx-auto h-12 w-12 mb-3 opacity-30" />
            <p className="text-lg font-medium">No open positions found</p>
            <p className="text-sm">Check back later or adjust your search</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredJobs.map(job => {
              const alreadyApplied = myApplications.includes(job._id);
              return (
                <div key={job._id} className="rounded-xl border bg-card p-5 shadow-card flex flex-col gap-3 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-base leading-tight">{job.title}</h3>
                      <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                        <Building className="h-3 w-3" /> {job.company}
                      </p>
                    </div>
                    {alreadyApplied && (
                      <Badge className="bg-green-100 text-green-700 border-green-200 shrink-0">
                        <CheckCircle className="h-3 w-3 mr-1" /> Applied
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline" className={employmentBadgeColor(job.employmentType)}>
                      {job.employmentType}
                    </Badge>
                    {job.location && (
                      <Badge variant="outline" className="text-muted-foreground">
                        <MapPin className="h-3 w-3 mr-1" /> {job.location}
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs text-muted-foreground line-clamp-3">
                    {job.description?.slice(0, 200)}...
                  </p>

                  {job.interviewerId?.name && (
                    <p className="text-xs text-muted-foreground">
                      Posted by: <span className="font-medium">{job.interviewerId.name}</span>
                      {job.interviewerId.organization && ` @ ${job.interviewerId.organization}`}
                    </p>
                  )}

                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {new Date(job.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>

                  <Button
                    size="sm"
                    className="w-full mt-auto"
                    disabled={alreadyApplied}
                    onClick={() => {
                      setApplyDialog({ open: true, job });
                      setCoverNote('');
                      setResumeFile(null);
                    }}
                  >
                    {alreadyApplied ? 'Already Applied' : 'Apply Now'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Apply Dialog */}
      <Dialog open={applyDialog.open} onOpenChange={(open) => setApplyDialog(prev => ({ ...prev, open }))}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Apply for {applyDialog.job?.title}</DialogTitle>
            <DialogDescription>
              Upload your resume PDF. We will automatically score your match with the job description.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            {/* Resume Upload */}
            <div>
              <label className="text-sm font-medium">Resume (PDF) *</label>
              <div
                className="mt-1 border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => fileInputRef.current?.click()}
              >
                {resumeFile ? (
                  <div className="flex items-center justify-center gap-2 text-green-600">
                    <CheckCircle className="h-5 w-5" />
                    <span className="text-sm font-medium">{resumeFile.name}</span>
                  </div>
                ) : (
                  <div className="text-muted-foreground">
                    <Upload className="h-8 w-8 mx-auto mb-2" />
                    <p className="text-sm">Click to upload resume PDF</p>
                    <p className="text-xs mt-1">Max 5MB, PDF only</p>
                  </div>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) setResumeFile(file);
                }}
              />
            </div>

            {/* Cover Note */}
            <div>
              <label className="text-sm font-medium">Cover Note (optional)</label>
              <Textarea
                placeholder="Why are you interested in this role?"
                value={coverNote}
                onChange={e => setCoverNote(e.target.value)}
                rows={3}
                className="mt-1"
              />
            </div>

            <Button
              className="w-full"
              onClick={handleApply}
              disabled={applying || !resumeFile}
            >
              {applying ? 'Submitting...' : 'Submit Application'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
```

---

### Step 8.2 — New page: My Applications (Applicant View)

**File to create:** `frontend/src/pages/MyApplications.tsx`

```
LAYOUT:
- DashboardLayout (role="applicant")
- Header: "My Applications"
- List of applications, each showing:
    - Job title + company
    - Match score as a colored progress bar (green 80+, yellow 50-79, red <50)
    - "Scoring..." if matchScore is null
    - Status badge (applied / interview_requested / etc.)
    - Matched Skills + Missing Skills (from matchAnalysis)
    - "Request Interview" button if status === 'applied'
    - "View Interview" button if interviewId is set
    - "View Report" button if interview is completed

POLLING: Poll every 5 seconds for applications where matchScore is null.
         Stop polling once all scores are set.
```

**Key component logic:**

```typescript
import { useState, useEffect, useCallback } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Link, useNavigate } from 'react-router-dom';
import { FileText, Video, Clock, CheckCircle, XCircle } from 'lucide-react';
import { toast } from 'sonner';

export default function MyApplications() {
  const navigate = useNavigate();
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestingInterviewFor, setRequestingInterviewFor] = useState<string | null>(null);

  const fetchApplications = useCallback(async () => {
    try {
      const { authFetch } = await import('@/utils/authFetch');
      const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/applications/mine`);
      if (res.ok) {
        const data = await res.json();
        setApplications(data);
        return data;
      }
    } catch {
      // silent
    }
    return [];
  }, []);

  useEffect(() => {
    fetchApplications().finally(() => setLoading(false));

    // Poll every 5s while any application has null score
    const interval = setInterval(async () => {
      const data = await fetchApplications();
      const allScored = data.every((a: any) => a.matchScore !== null);
      if (allScored) clearInterval(interval);
    }, 5000);

    return () => clearInterval(interval);
  }, [fetchApplications]);

  const handleRequestInterview = async (applicationId: string) => {
    setRequestingInterviewFor(applicationId);
    try {
      const { authFetch } = await import('@/utils/authFetch');
      const res = await authFetch(
        `${import.meta.env.VITE_GATEWAY_URL}/api/applications/${applicationId}/request-interview`,
        { method: 'POST' }
      );
      if (res.ok) {
        const data = await res.json();
        toast.success('Interview requested!');
        navigate(`/interview/${data.interview._id}`);
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to request interview');
      }
    } catch {
      toast.error('Failed to request interview');
    } finally {
      setRequestingInterviewFor(null);
    }
  };

  const getScoreColor = (score: number | null) => {
    if (score === null) return 'text-muted-foreground';
    if (score >= 80) return 'text-green-600';
    if (score >= 50) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getProgressColor = (score: number | null) => {
    if (score === null) return 'bg-gray-200';
    if (score >= 80) return '[&>div]:bg-green-500';
    if (score >= 50) return '[&>div]:bg-yellow-500';
    return '[&>div]:bg-red-500';
  };

  return (
    <DashboardLayout role="applicant">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">My Applications</h1>
          <p className="text-muted-foreground">Track your job applications and match scores</p>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : applications.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground border rounded-xl">
            <FileText className="mx-auto h-12 w-12 mb-3 opacity-30" />
            <p>You haven't applied to any jobs yet.</p>
            <Button className="mt-4" asChild>
              <Link to="/jobs">Browse Job Board</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {applications.map((app) => (
              <div key={app._id} className="rounded-xl border bg-card p-5 space-y-4">
                {/* Header */}
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-base">
                      {app.jobPostingId?.title || 'Job Title'}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {app.jobPostingId?.company}
                      {app.jobPostingId?.location && ` · ${app.jobPostingId.location}`}
                    </p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                      <Clock className="h-3 w-3" />
                      Applied {new Date(app.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                  </div>
                  <Badge variant="outline" className="capitalize shrink-0">
                    {app.status.replace('_', ' ')}
                  </Badge>
                </div>

                {/* Match Score */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Resume Match Score</span>
                    {app.matchScore !== null ? (
                      <span className={`text-sm font-bold ${getScoreColor(app.matchScore)}`}>
                        {app.matchScore}/100
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground animate-pulse">Scoring...</span>
                    )}
                  </div>
                  <Progress
                    value={app.matchScore ?? 0}
                    className={`h-2 ${getProgressColor(app.matchScore)}`}
                  />
                </div>

                {/* Match Analysis */}
                {app.matchAnalysis?.summary && (
                  <p className="text-sm text-muted-foreground">{app.matchAnalysis.summary}</p>
                )}

                {(app.matchAnalysis?.matchedSkills?.length > 0 || app.matchAnalysis?.missingSkills?.length > 0) && (
                  <div className="grid grid-cols-2 gap-4">
                    {app.matchAnalysis?.matchedSkills?.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-green-700 mb-1 flex items-center gap-1">
                          <CheckCircle className="h-3 w-3" /> Matched Skills
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {app.matchAnalysis.matchedSkills.slice(0, 5).map((s: string) => (
                            <Badge key={s} variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">{s}</Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    {app.matchAnalysis?.missingSkills?.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-red-700 mb-1 flex items-center gap-1">
                          <XCircle className="h-3 w-3" /> Missing Skills
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {app.matchAnalysis.missingSkills.slice(0, 5).map((s: string) => (
                            <Badge key={s} variant="outline" className="text-xs bg-red-50 text-red-700 border-red-200">{s}</Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-2 pt-1">
                  {app.status === 'applied' && (
                    <Button
                      size="sm"
                      disabled={requestingInterviewFor === app._id}
                      onClick={() => handleRequestInterview(app._id)}
                    >
                      <Video className="h-3 w-3 mr-1" />
                      {requestingInterviewFor === app._id ? 'Requesting...' : 'Request Interview'}
                    </Button>
                  )}
                  {app.interviewId && (
                    <Button size="sm" variant="outline" asChild>
                      <Link to={`/interview/${app.interviewId}`}>
                        <Video className="h-3 w-3 mr-1" /> View Interview
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
```

---

### Step 8.3 — New page: Post a Job (Interviewer View)

**File to create:** `frontend/src/pages/PostJob.tsx`

```
LAYOUT:
- DashboardLayout (role="interviewer")
- Header: "Post a Job"
- Form with:
    - Job Title (text input, required)
    - Company (text input, required, pre-filled from interviewer's profile organization)
    - Location (text input, default: "Remote")
    - Employment Type (select: full-time / part-time / contract / internship)
    - Job Description: TWO TABS
        Tab 1: "Type / Paste" — textarea for manual entry
        Tab 2: "Upload PDF" — PDF file upload (alternative to typing)
    - Requirements (optional textarea)
    - Submit button

BEHAVIOR:
- If "Upload PDF" tab: file upload field appears, text is extracted on backend
- If "Type" tab: textarea for JD text
- On submit: POST /api/jobs with either text body (JSON) or FormData (with PDF)
- On success: navigate to /interviewer/jobs
```

**Core submit logic:**

```typescript
const handleSubmit = async () => {
  if (!title.trim() || !company.trim()) {
    toast.error('Title and company are required');
    return;
  }
  if (activeTab === 'type' && !description.trim()) {
    toast.error('Job description is required');
    return;
  }
  if (activeTab === 'pdf' && !jdFile) {
    toast.error('Please upload a JD PDF');
    return;
  }

  setSubmitting(true);
  try {
    const { getAuth } = await import('firebase/auth');
    const token = await getAuth().currentUser?.getIdToken();
    const baseUrl = `${import.meta.env.VITE_GATEWAY_URL}/api/jobs`;

    let response: Response;

    if (activeTab === 'pdf' && jdFile) {
      const formData = new FormData();
      formData.append('jdPdf', jdFile);
      formData.append('title', title);
      formData.append('company', company);
      formData.append('location', location);
      formData.append('employmentType', employmentType);
      if (requirements) formData.append('requirements', requirements);

      response = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData
      });
    } else {
      const { authFetch } = await import('@/utils/authFetch');
      response = await authFetch(baseUrl, {
        method: 'POST',
        body: JSON.stringify({ title, company, location, employmentType, description, requirements })
      });
    }

    if (response.ok) {
      toast.success('Job posted successfully!');
      navigate('/interviewer/jobs');
    } else {
      const err = await response.json();
      toast.error(err.error || 'Failed to post job');
    }
  } catch {
    toast.error('Failed to post job');
  } finally {
    setSubmitting(false);
  }
};
```

---

### Step 8.4 — New page: My Posted Jobs (Interviewer View)

**File to create:** `frontend/src/pages/MyJobs.tsx`

```
LAYOUT:
- DashboardLayout (role="interviewer")
- Header: "My Job Postings" + "Post New Job" button
- List of job cards showing:
    - Title, company, status (open/closed), applicant count
    - "View Applicants" button → /interviewer/jobs/:id/applicants
    - "Close/Reopen" toggle button
    - "Delete" button with confirmation

Fetch: GET /api/jobs/mine
```

---

### Step 8.5 — New page: Applicants for a Job (Interviewer View)

**File to create:** `frontend/src/pages/JobApplicants.tsx`

```
ROUTE: /interviewer/jobs/:jobId/applicants
LAYOUT:
- DashboardLayout (role="interviewer")
- Header: Job title + "Back" button
- Sorted list of applicants (by matchScore, highest first)
- Each card shows:
    - Applicant name, email, current post/org
    - Match score bar (colored)
    - Matched / Missing skills badges
    - AI summary text
    - Recommendation badge (strong_match = green, good_match = blue, etc.)
    - "Accept & Schedule Interview" button (if no interview yet)
    - If interview exists: shows interview status

Fetch: GET /api/jobs/:jobId/applications
```

---

### Step 8.6 — Update App.tsx with all new routes

**File:** `frontend/src/App.tsx`

Add these imports and routes:

```typescript
import JobBoard from "./pages/JobBoard";
import MyApplications from "./pages/MyApplications";
import PostJob from "./pages/PostJob";
import MyJobs from "./pages/MyJobs";
import JobApplicants from "./pages/JobApplicants";
import AIMockInterview from "./pages/AIMockInterview";

// Add inside <Routes>:

<Route
  path="/jobs"
  element={
    <RoleProtectedRoute requiredRole="applicant">
      <JobBoard />
    </RoleProtectedRoute>
  }
/>
<Route
  path="/my-applications"
  element={
    <RoleProtectedRoute requiredRole="applicant">
      <MyApplications />
    </RoleProtectedRoute>
  }
/>
<Route
  path="/interview-room"
  element={
    <RoleProtectedRoute requiredRole="applicant">
      <AIMockInterview />
    </RoleProtectedRoute>
  }
/>
<Route
  path="/interviewer/post-job"
  element={
    <RoleProtectedRoute requiredRole="interviewer">
      <PostJob />
    </RoleProtectedRoute>
  }
/>
<Route
  path="/interviewer/jobs"
  element={
    <RoleProtectedRoute requiredRole="interviewer">
      <MyJobs />
    </RoleProtectedRoute>
  }
/>
<Route
  path="/interviewer/jobs/:jobId/applicants"
  element={
    <RoleProtectedRoute requiredRole="interviewer">
      <JobApplicants />
    </RoleProtectedRoute>
  }
/>
```

---

### Step 8.7 — Update Sidebar Navigation

**File:** `frontend/src/components/layout/DashboardSidebar.tsx`

Add new nav items for each role:

**For applicant sidebar**, add after existing items:
```typescript
{ icon: Briefcase, label: 'Job Board', href: '/jobs' },
{ icon: FileText, label: 'My Applications', href: '/my-applications' },
```

**For interviewer sidebar**, add after existing items:
```typescript
{ icon: Briefcase, label: 'Post a Job', href: '/interviewer/post-job' },
{ icon: Layers, label: 'My Jobs', href: '/interviewer/jobs' },
```

Import `Briefcase`, `Layers` from `lucide-react` if not already imported.

---

### Step 8.8 — Update Interviewer Dashboard to show job posting quick-link

**File:** `frontend/src/pages/InterviewerDashboard.tsx`

Add a quick action button in the header section:

```typescript
// In the header div, add alongside "Join Latest Interview":
<Button variant="outline" className="gap-2" asChild>
  <Link to="/interviewer/post-job">
    <Briefcase className="h-4 w-4" />
    Post a Job
  </Link>
</Button>
```

Add a mini stats card for job postings count. Fetch it from `GET /api/jobs/mine` and show `openJobs.length` posted jobs.

---

### Step 8.9 — Update Applicant Dashboard to show job board quick-link

**File:** `frontend/src/pages/ApplicantDashboard.tsx`

Add a button in the header section:

```typescript
// Add alongside "Request Interview" button:
<Button variant="outline" className="gap-2" asChild>
  <Link to="/jobs">
    <Briefcase className="h-4 w-4" />
    Browse Jobs
  </Link>
</Button>
```

---

## 11. Phase 9 — Environment Variables

### services/gateway/.env (complete)

```env
PORT=4000
MONGODB_URI=your-mongodb-atlas-uri
FIREBASE_PROJECT_ID=your-firebase-project-id
GEMINI_API_KEY=your-gemini-api-key
FRONTEND_URL=http://localhost:5173
INTERNAL_SECRET=your-shared-secret-here
```

### services/signaling/.env (complete)

```env
PORT=5000
FRONTEND_URL=http://localhost:5173
GATEWAY_URL=http://localhost:4000
INTERNAL_SECRET=your-shared-secret-here
```

> The `INTERNAL_SECRET` value must be identical in both services.

### frontend/.env (complete)

```env
VITE_GATEWAY_URL=http://localhost:4000
VITE_SIGNALING_URL=http://localhost:5000
VITE_FIREBASE_API_KEY=your-firebase-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-firebase-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-app-id
```

---

## 12. Phase 10 — Implementation Order Checklist

Execute in this exact order. Do NOT proceed to the next item until the current one is complete and tested.

### Phase 1: Bug Fixes (do first, must not be skipped)

- [ ] **FIX-1** — Resolve `getFirebaseToken` is not defined in `InterviewRoom.tsx`
- [ ] **FIX-2** — Fix Login.tsx to use `GET /api/users/me` instead of `POST /api/users`
- [ ] **FIX-3** — Create `AIMockInterview.tsx` placeholder page and add `/interview-room` route to `App.tsx`
- [ ] **FIX-4** — Verify/fix signaling disconnect handler and ensure `INTERNAL_SECRET` + `GATEWAY_URL` are in signaling `.env`

### Phase 2: Remove Mock Data

- [ ] **MOCK-1** — Remove `dashboardStats` from both dashboards; replace with computed values from real data
- [ ] **MOCK-1b** — Replace `monthlyInterviewData` chart with dynamically computed chart in `ApplicantDashboard`
- [ ] **MOCK-2** — Remove unused `transcriptMessages` import from `InterviewRoom.tsx`
- [ ] **MOCK-3** — Audit and clean `mockData.ts` (delete if fully unused)

### Phase 3: Fix Non-Working Features

- [ ] **NONWORK-1** — Implement average score computation from real report data
- [ ] **NONWORK-2** — Load existing transcripts on rejoin in `InterviewRoom.tsx`

### Phase 4: New Feature — Jobs & Resume Matching

**Backend (do before frontend):**

- [ ] Install `pdf-parse` and `multer` in `services/gateway/`
- [ ] Create `JobPosting.js` model
- [ ] Create `JobApplication.js` model
- [ ] Add `jobApplicationId` field to `Interview.js` model
- [ ] Create `upload.js` middleware
- [ ] Create `jobController.js` with all functions
- [ ] Create `jobRoutes.js`
- [ ] Register `jobRoutes` in `index.js`
- [ ] Update `interviewController.js` to pass `jobApplicationId` through

**Frontend (after backend is running):**

- [ ] Create `JobBoard.tsx`
- [ ] Create `MyApplications.tsx`
- [ ] Create `PostJob.tsx`
- [ ] Create `MyJobs.tsx`
- [ ] Create `JobApplicants.tsx`
- [ ] Update `App.tsx` with all new routes
- [ ] Update `DashboardSidebar.tsx` with new nav items for both roles
- [ ] Update `InterviewerDashboard.tsx` with Post a Job button
- [ ] Update `ApplicantDashboard.tsx` with Browse Jobs button

### Final Validation

- [ ] Test full applicant flow: sign up → complete profile → browse jobs → apply with PDF → see score → request interview
- [ ] Test full interviewer flow: sign up → complete profile → post job → see applicants → accept interview request → conduct interview → view report
- [ ] Test returning user login: sign in → goes to correct dashboard without role overwrite
- [ ] Test interview room: verify transcript loads on rejoin, verify end-interview generates report
- [ ] Verify no mock data is shown anywhere in the UI for a fresh user with no interview history

---

## Appendix: Data Flow Diagram

```
APPLICANT                    BACKEND                       INTERVIEWER
─────────                    ───────                       ───────────
                             
Browse Jobs ──GET /api/jobs──► JobPosting[]
                             
Apply + PDF ──POST /api/jobs/:id/apply──►
             [multer parses PDF]
             [pdf-parse extracts text]
             [Gemini scores JD vs Resume]
             [JobApplication saved]       ◄──GET /api/jobs/:id/applications── View Applicants
             [Score returned async]
             
Request ─────POST /api/applications/:id/request-interview──►
Interview    [Interview created with jobApplicationId]──────► Pending in dashboard

Wait for ◄──────────────────────────────────────────────────── Accept Interview
Accept       [Interview status → ongoing]

Join ─────────────────── WebRTC (via Signaling) ──────────────────── Join
Room         [Socket.IO signaling]
             [Web Speech API → POST /api/transcripts]
             
End ─────────PUT /api/interviews/:id/complete──►
Interview    [Gemini generates AI Report from transcripts]
             [Report saved to MongoDB]

View ────────GET /api/reports/:interviewId──►
Report       [Returns scores, strengths, weaknesses]
```

---

*End of Master Implementation Plan v2*
*Last updated: April 2026*
