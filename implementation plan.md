# SecureAI Interview Platform — Full Implementation Plan
## For AI Agent Execution

> **Read every section completely before making any change. Follow the order exactly. Do not skip steps.**

---

## Table of Contents

1. [Bugs and Logical Errors to Fix First](#1-bugs-and-logical-errors-to-fix-first)
2. [New Tech Stack Decisions](#2-new-tech-stack-decisions)
3. [New Database Schemas](#3-new-database-schemas)
4. [New and Updated API Routes](#4-new-and-updated-api-routes)
5. [Backend Changes — Gateway Service](#5-backend-changes--gateway-service)
6. [Backend Changes — Signaling Service](#6-backend-changes--signaling-service)
7. [Frontend Changes](#7-frontend-changes)
8. [Environment Variables](#8-environment-variables)
9. [Implementation Order](#9-implementation-order)

---

## 1. Bugs and Logical Errors to Fix First

Fix these before adding any new features.

---

### BUG 1 — `POST /api/users` bypasses Firebase auth middleware but calls `authFetch`

**File:** `frontend/src/pages/Login.tsx` and `services/gateway/src/routes/userRoutes.js`

**Problem:** The `POST /api/users` endpoint does not go through `verifyFirebaseToken` middleware (intentionally, so new users can register). But the frontend calls it using `authFetch` which sends a Bearer token anyway. The real bug is that `POST /api/users` does NOT check if the role field is valid — it accepts `role: undefined` and saves a user with no role, then later crashes when `user.role` is checked in `role.js` middleware. Also, if the user already exists in MongoDB, the returned document may have a role, but the login page calls `POST /api/users` with `role: undefined` (since no role was chosen yet at login time). This means a returning user may get their role overwritten to `undefined`.

**Fix in `services/gateway/src/controllers/userController.js`:**

In `createUser`, change this block:

```javascript
// BEFORE (broken):
const newUser = new User({
    firebaseUid,
    email,
    role
});
```

```javascript
// AFTER (fixed):
// Only create if user does not exist. Never overwrite existing user's role.
const existingUser = await User.findOne({ firebaseUid });
if (existingUser) {
    return res.json(existingUser);  // always return existing, never overwrite
}

// For new users, role is required
if (!role || !['applicant', 'interviewer'].includes(role)) {
    return res.status(400).json({ error: 'Valid role (applicant or interviewer) is required for new users' });
}

const newUser = new User({ firebaseUid, email, role });
await newUser.save();
res.json(newUser);
```

**Fix in `frontend/src/pages/Login.tsx`:**

The `saveUserToDB` function in `Login.tsx` is called on every login (including returning users) and passes `role: localStorage.getItem('userRole') || undefined`. This is fragile. Change it so:

- On login/sign-in (not sign-up), only call `GET /api/users/me` to fetch the existing user. Do NOT call `POST /api/users`.
- Only call `POST /api/users` during the role selection step (which already happens in `RoleSelection.tsx` correctly).

Replace `saveUserToDB` in Login.tsx with a `fetchExistingUser` function:

```typescript
// In handleGoogleSignIn and handleEmailSignIn, replace saveUserToDB with:
const fetchExistingUser = async () => {
    const { authFetch } = await import('@/utils/authFetch');
    const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`);
    if (response.status === 404) {
        // New user — no record yet, go to role selection
        return null;
    }
    if (response.ok) {
        const data = await response.json();
        localStorage.setItem('userMongoId', data._id);
        localStorage.setItem('userRole', data.role);
        return data;
    }
    return null;
};

// Then in handleGoogleSignIn:
const userData = await fetchExistingUser();
if (userData?.role === 'applicant') navigate('/applicant');
else if (userData?.role === 'interviewer') navigate('/interviewer');
else navigate('/select-role');
```

Also, the `GET /api/users/me` endpoint currently uses `verifyFirebaseToken` which looks up the user in MongoDB and requires them to exist. Add a special case: if the user is not found in MongoDB, return 404 (not 401). The current auth.js middleware returns 404 if user not found. This is correct — the frontend should handle 404 as "new user, go to /select-role".

---

### BUG 2 — `PUT /api/users/profile` route does not match what `CompleteProfile.tsx` calls

**File:** `frontend/src/pages/CompleteProfile.tsx` calls `PUT /api/users/profile`  
**File:** `services/gateway/src/routes/userRoutes.js` defines `PUT /api/users/profile` ✓  
**File:** `services/gateway/src/index.js` applies `verifyFirebaseToken` only to `/api` routes but `userRoutes` uses `/api/users/profile` — this is fine.

**The real bug:** `PUT /api/users/profile` goes through `verifyFirebaseToken`. But `verifyFirebaseToken` (in `auth.js`) calls `User.findOne({ firebaseUid: uid })` and if the user is not found returns 404. But at the time `CompleteProfile` runs, the user was just created in `RoleSelection` — so the user SHOULD exist. However, there is a race condition: `RoleSelection.tsx` creates the user and immediately navigates. If the MongoDB write hasn't completed, the next request fails.

**Fix:** This is minor. Just ensure `RoleSelection.tsx` awaits the response fully before navigating and shows a loading state. It already does `await authFetch(...)` — the real issue is that `auth.js` middleware returns a generic 404 error. No code change needed, but verify the flow works end to end.

**Rename the route for clarity and consistency:**

In `services/gateway/src/routes/userRoutes.js`, change:
```javascript
router.put('/api/users/profile', updateProfile);
// to:
router.put('/api/users/me', updateProfile);
```

In `frontend/src/pages/CompleteProfile.tsx`, change:
```typescript
// from:
await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/profile`, ...
// to:
await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`, ...
```

---

### BUG 3 — Hardcoded interviewer ID in `ApplicantDashboard.tsx`

**File:** `frontend/src/pages/ApplicantDashboard.tsx`

```typescript
// BROKEN — hardcoded, will fail for anyone else:
const interviewerId = '698a25a5c3bbed0a78555d1d';
```

**Fix:** Implement an interviewer discovery endpoint. See Section 4 for the new route. For now, at minimum, fix this by fetching the list of available interviewers from the API and letting the applicant pick one. See Section 7 for the UI change.

---

### BUG 4 — Signaling server connects to MongoDB inline on disconnect (architectural error)

**File:** `services/signaling/src/index.js`

The disconnect handler does `require('mongoose')` inline and tries to connect to MongoDB directly from the Signaling server. This duplicates the DB connection, has no connection pooling, and uses a hardcoded fallback URI. This is wrong.

**Fix:** Replace the inline MongoDB logic with an HTTP call to the Gateway:

```javascript
// In the disconnect handler in signaling/src/index.js:
socket.on('disconnect', async () => {
    for (const roomId in rooms) {
        const index = rooms[roomId].indexOf(socket.id);
        if (index !== -1) {
            // Call Gateway API to cancel interview if pending
            if (roomId.match(/^[0-9a-fA-F]{24}$/)) {
                try {
                    const axios = require('axios');
                    await axios.put(
                        `${process.env.GATEWAY_URL}/internal/interviews/${roomId}/disconnect`,
                        {},
                        { headers: { 'x-internal-secret': process.env.INTERNAL_SECRET } }
                    );
                } catch (err) {
                    console.error('Failed to notify gateway of disconnect:', err.message);
                }
            }
            rooms[roomId].splice(index, 1);
            if (rooms[roomId].length === 0) delete rooms[roomId];
        }
    }
    // Clean publicKeys
    for (const roomId in publicKeys) {
        if (publicKeys[roomId]?.[socket.id]) {
            delete publicKeys[roomId][socket.id];
            if (Object.keys(publicKeys[roomId]).length === 0) delete publicKeys[roomId];
        }
    }
});
```

Add a new internal route to the Gateway (not exposed publicly):

```javascript
// services/gateway/src/routes/internalRoutes.js
router.put('/internal/interviews/:id/disconnect', requireInternalSecret, async (req, res) => {
    const interview = await Interview.findById(req.params.id);
    if (interview && interview.status === 'pending') {
        interview.status = 'cancelled';
        await interview.save();
    }
    res.json({ ok: true });
});
```

Add `INTERNAL_SECRET` and `GATEWAY_URL` to `services/signaling/.env`.

---

### BUG 5 — `RoleProtectedRoute` trusts `localStorage` for role, not the server

**File:** `frontend/src/components/RoleProtectedRoute.tsx`

```typescript
const userRole = localStorage.getItem('userRole');  // can be tampered by anyone
if (userRole !== requiredRole) return <Navigate to="/login" />;
```

**Fix:** Add a `userRole` field to the `AuthContext` by fetching `/api/users/me` once after login and storing the role in context (in memory), not only in localStorage. The localStorage copy is fine as a cache, but the route guard should use context.

**Fix in `frontend/src/contexts/AuthContext.tsx`:**

```typescript
interface AuthContextType {
    user: User | null;
    loading: boolean;
    userRole: 'applicant' | 'interviewer' | null;
    userMongoId: string | null;
    refreshUser: () => Promise<void>;
}

// In AuthProvider, after onAuthStateChanged fires with a user:
// Call GET /api/users/me, store role and mongoId in state.
// Expose them via context.
```

Then in `RoleProtectedRoute.tsx`:

```typescript
const { userRole } = useAuth();
if (userRole !== requiredRole) return <Navigate to="/login" />;
```

---

### BUG 6 — Interview room has no check for interview `status` before connecting

**File:** `frontend/src/pages/InterviewRoom.tsx`

The room only checks if the user has access (403/404). It does NOT check if the interview `status` is `ongoing`. If an applicant navigates to an interview URL before the interviewer accepts, they enter the room and WebRTC tries to connect — waiting forever.

**Fix:** In `verifyInterviewAccess`, after a successful 200 response, check `data.status`:

```typescript
const data = await response.json();
if (data.status === 'completed' || data.status === 'cancelled') {
    toast.error('This interview has ended.');
    navigate(userRole === 'interviewer' ? '/interviewer' : '/applicant');
    return;
}
// For applicants: allow entering even if pending (they created it)
// For interviewers: only allow if status is ongoing
if (userRole === 'interviewer' && data.status === 'pending') {
    toast.error('Interview is not yet accepted.');
    navigate('/interviewer');
    return;
}
```

---

### BUG 7 — No route exists to fetch transcripts for a given interview

**File:** `services/gateway/src/routes/transcriptRoutes.js`

There is only `POST /api/transcripts` (create). There is no `GET /api/transcripts?interviewId=X`. The Report page has no way to load real transcript data. Add this in Section 4.

---

### BUG 8 — `POST /api/users` is not protected by auth middleware but uses `authFetch`

In `services/gateway/src/index.js`:

```javascript
app.use('/api', verifyFirebaseToken);  // applies to ALL /api routes
app.use(userRoutes);  // POST /api/users is under /api — so it IS protected
```

But `POST /api/users` is called right after Google sign-in when the user doesn't have a MongoDB record yet. The Firebase token DOES exist (just logged in), so this is actually fine — Firebase token is valid immediately after auth. No code change needed, but confirm the token is being sent. The current `authFetch` in `saveUserToDB` sends it correctly.

**The remaining real issue:** `verifyFirebaseToken` middleware does `User.findOne({ firebaseUid })` and returns 404 if not found. But `POST /api/users` is the registration endpoint and is called BEFORE the user exists. Since `verifyFirebaseToken` runs FIRST (applied to all `/api` routes), it will try to find the user in MongoDB, fail, and return 404 before the registration logic even runs.

**Fix:** Move `POST /api/users` (registration endpoint) to be handled BEFORE the `verifyFirebaseToken` middleware, or make a separate lighter middleware for it that only verifies the Firebase token signature without requiring the user to exist in MongoDB.

In `services/gateway/src/index.js`:

```javascript
// Add a lightweight token-only verifier for registration
const { verifyFirebaseToken, verifyFirebaseTokenOnly } = require('./middleware/auth');

// Registration — verify token but don't require DB user
app.post('/api/users', verifyFirebaseTokenOnly, createUser);

// All other /api routes require full auth (token + DB user)
app.use('/api', verifyFirebaseToken);
app.use(userRoutes);      // remove POST /api/users from userRoutes
app.use(interviewRoutes);
```

In `services/gateway/src/middleware/auth.js`, add `verifyFirebaseTokenOnly`:

```javascript
const verifyFirebaseTokenOnly = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'No token' });
        const token = authHeader.split('Bearer ')[1];
        const decodedToken = await admin.auth().verifyIdToken(token);
        req.user = { uid: decodedToken.uid, email: decodedToken.email };
        next();
    } catch (error) {
        return res.status(401).json({ error: 'Invalid token' });
    }
};
module.exports = { verifyFirebaseToken, verifyFirebaseTokenOnly };
```

---

## 2. New Tech Stack Decisions

### Transcription — Replace Sarvam AI with Google Cloud Speech-to-Text

**Why replace Sarvam:** Sarvam API requires paid subscription, has limited free tier, and the WebM→WAV conversion adds latency and failure points.

**Use instead: Google Cloud Speech-to-Text API (Free Tier)**
- Free tier: 60 minutes of audio per month (Standard model)
- Supports WebM/Opus audio directly — no conversion needed
- Returns word-level timestamps
- Works with `en-IN` locale
- Node.js SDK: `@google-cloud/speech`

**Setup steps (do once, outside code):**
1. Go to https://console.cloud.google.com
2. Create a new project (free)
3. Enable "Cloud Speech-to-Text API"
4. Go to IAM → Service Accounts → Create Service Account
5. Download the JSON key file
6. Place the JSON key file at: `services/gateway/src/config/google-credentials.json`
7. Add to `services/gateway/.env`: `GOOGLE_APPLICATION_CREDENTIALS=./src/config/google-credentials.json`

**Install SDK in gateway:**
```bash
cd services/gateway
npm install @google-cloud/speech
```

**Remove ffmpeg dependency** (no longer needed):
```bash
npm uninstall fluent-ffmpeg
```

**Transcription approach:** Keep the same 8-second chunked MediaRecorder on the frontend. Send WebM blobs directly. Google Speech accepts WebM/Opus natively.

---

### AI Summary and Rating — Use Google Gemini API (Free)

**Why Gemini:** Free tier is generous (15 requests/minute, 1 million tokens/day on Gemini 1.5 Flash). No credit card required for free tier.

**Setup:**
1. Go to https://aistudio.google.com/app/apikey
2. Create API key (free, no billing required)
3. Add to `services/gateway/.env`: `GEMINI_API_KEY=your_key_here`

**Install SDK:**
```bash
cd services/gateway
npm install @google/generative-ai
```

**What Gemini will do:** After the interview is marked complete, call Gemini with the full transcript to generate:
- A structured summary of the conversation
- Scores (0–10) for: communication, technical knowledge, confidence, problem-solving, overall
- Strengths (list of strings)
- Areas for improvement (list of strings)
- Hiring recommendation: `strong_yes | yes | maybe | no`
- A brief rationale paragraph

---

### No Change Needed
- MongoDB — keep as is
- Firebase Auth — keep as is
- Socket.IO — keep as is
- WebRTC — keep as is
- React + TypeScript + Vite — keep as is
- Tailwind + shadcn/ui — keep as is

---

## 3. New Database Schemas

### 3.1 Update Existing: `Transcript` Model

**File to edit:** `services/gateway/src/models/Transcript.js`

Replace with:

```javascript
const mongoose = require('mongoose');

const transcriptSchema = new mongoose.Schema({
    interviewId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Interview',
        required: true,
        index: true   // ADD INDEX for fast lookup by interviewId
    },
    speaker: {
        type: String,
        required: true,
        enum: ['applicant', 'interviewer']
    },
    text: {
        type: String,
        required: true
    },
    sequenceNumber: {
        type: Number,
        default: 0     // ADD: track order of chunks within the interview
    },
    timestamp: {
        type: Date,
        default: Date.now
    }
});

// Compound index for fetching all transcripts for an interview in order
transcriptSchema.index({ interviewId: 1, timestamp: 1 });

module.exports = mongoose.model('Transcript', transcriptSchema);
```

---

### 3.2 New Model: `Report`

**Create new file:** `services/gateway/src/models/Report.js`

```javascript
const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
    interviewId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Interview',
        required: true,
        unique: true,   // one report per interview
        index: true
    },
    applicantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    interviewerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },

    // AI-generated content
    summary: {
        type: String,
        required: true    // 2-4 sentence summary of the interview
    },
    scores: {
        communication: { type: Number, min: 0, max: 10, required: true },
        technicalKnowledge: { type: Number, min: 0, max: 10, required: true },
        confidence: { type: Number, min: 0, max: 10, required: true },
        problemSolving: { type: Number, min: 0, max: 10, required: true },
        overall: { type: Number, min: 0, max: 10, required: true }
    },
    strengths: [{ type: String }],               // list of strength statements
    areasForImprovement: [{ type: String }],      // list of improvement areas
    recommendation: {
        type: String,
        enum: ['strong_yes', 'yes', 'maybe', 'no'],
        required: true
    },
    rationale: {
        type: String,
        required: true    // 1-2 sentence hiring rationale
    },

    // Metadata
    generatedAt: {
        type: Date,
        default: Date.now
    },
    transcriptLength: {
        type: Number,
        default: 0    // total number of transcript entries used
    }
});

module.exports = mongoose.model('Report', reportSchema);
```

---

### 3.3 Update Existing: `Interview` Model

**File to edit:** `services/gateway/src/models/Interview.js`

Add a `reportId` field so you can find the report from the interview:

```javascript
const interviewSchema = new mongoose.Schema({
    interviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    applicantId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
        type: String,
        enum: ['pending', 'ongoing', 'completed', 'cancelled'],
        default: 'pending'
    },
    reportId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Report',
        default: null    // ADD: populated after report is generated
    },
    startedAt:  { type: Date },                    // SET when accepted (ongoing)
    endedAt:    { type: Date },                    // SET when completed
    createdAt:  { type: Date, default: Date.now }
});
```

---

### 3.4 New Model: `Interviewer` (for discovery)

Rather than a separate model, add a `isAvailable` boolean and `bio` field to the User model:

**File to edit:** `services/gateway/src/models/User.js`

Add these fields:

```javascript
bio: {
    type: String,
    default: ''        // Short bio shown to applicants when selecting an interviewer
},
specialization: {
    type: String,
    default: ''        // e.g., "Frontend Engineering", "Product Management"
},
isAvailableForInterviews: {
    type: Boolean,
    default: true      // Interviewers can toggle this off
}
```

---

## 4. New and Updated API Routes

### Full Route Map (final state after all changes)

```
AUTH / USER ROUTES
POST   /api/users                    Register new user (verifyFirebaseTokenOnly)
GET    /api/users/me                 Get current user profile (auth required)
PUT    /api/users/me                 Update profile (auth required)
GET    /api/users/interviewers       List available interviewers (auth required)

INTERVIEW ROUTES (all require full auth)
POST   /api/interviews               Create interview request (applicant only)
GET    /api/interviews/pending       Get pending interviews (interviewer only)
GET    /api/interviews/my            Get all interviews for current user
GET    /api/interviews/:id           Get single interview (participants only)
PUT    /api/interviews/:id/accept    Accept interview (interviewer only)
PUT    /api/interviews/:id/complete  Complete interview (interviewer only) → triggers AI report generation
PUT    /api/interviews/:id/cancel    Cancel interview (applicant only)

TRANSCRIPT ROUTES (all require full auth)
POST   /api/transcripts              Submit audio chunk (creates transcript entry)
GET    /api/transcripts/:interviewId Get all transcripts for an interview (participants only)

REPORT ROUTES (all require full auth)
GET    /api/reports/:interviewId     Get report for an interview (participants only)
POST   /api/reports/:interviewId/generate  Manually trigger report generation (interviewer only)

INTERNAL ROUTES (protected by internal secret, not Firebase)
PUT    /internal/interviews/:id/disconnect  Called by signaling server on disconnect
```

---

### Route Details

#### `GET /api/users/interviewers`

Returns a list of users with `role: 'interviewer'` and `isAvailableForInterviews: true`.

```javascript
// Controller: userController.js
const getInterviewers = async (req, res) => {
    const interviewers = await User.find(
        { role: 'interviewer', isAvailableForInterviews: true },
        'name email post organization bio specialization _id'  // only safe fields
    );
    res.json(interviewers);
};
```

#### `GET /api/interviews/my`

Returns all interviews for the current user (as applicant or interviewer), sorted by newest first.

```javascript
const getMyInterviews = async (req, res) => {
    const currentUser = await User.findOne({ firebaseUid: req.user.uid });
    const query = currentUser.role === 'applicant'
        ? { applicantId: currentUser._id }
        : { interviewerId: currentUser._id };

    const interviews = await Interview.find(query)
        .populate('applicantId', 'name email post organization')
        .populate('interviewerId', 'name email post organization')
        .populate('reportId')
        .sort({ createdAt: -1 });

    res.json(interviews);
};
```

#### `GET /api/transcripts/:interviewId`

```javascript
const getTranscripts = async (req, res) => {
    const { interviewId } = req.params;
    const { uid } = req.user;

    // Verify access
    const interview = await Interview.findById(interviewId);
    if (!interview) return res.status(404).json({ error: 'Interview not found' });

    const currentUser = await User.findOne({ firebaseUid: uid });
    const isParticipant = interview.applicantId.equals(currentUser._id) ||
                          interview.interviewerId.equals(currentUser._id);
    if (!isParticipant) return res.status(403).json({ error: 'Access denied' });

    const transcripts = await Transcript.find({ interviewId })
        .sort({ timestamp: 1 });  // chronological order

    res.json(transcripts);
};
```

#### `GET /api/reports/:interviewId`

```javascript
const getReport = async (req, res) => {
    const { interviewId } = req.params;
    const currentUser = await User.findOne({ firebaseUid: req.user.uid });

    const interview = await Interview.findById(interviewId);
    if (!interview) return res.status(404).json({ error: 'Interview not found' });

    const isParticipant = interview.applicantId.equals(currentUser._id) ||
                          interview.interviewerId.equals(currentUser._id);
    if (!isParticipant) return res.status(403).json({ error: 'Access denied' });

    const report = await Report.findOne({ interviewId })
        .populate('applicantId', 'name email post organization')
        .populate('interviewerId', 'name email post organization');

    if (!report) return res.status(404).json({ error: 'Report not yet generated' });

    res.json(report);
};
```

#### `PUT /api/interviews/:id/complete` (updated — now triggers report generation)

```javascript
const completeInterview = async (req, res) => {
    const { id } = req.params;

    const interview = await Interview.findByIdAndUpdate(
        id,
        { status: 'completed', endedAt: Date.now() },
        { new: true }
    );
    if (!interview) return res.status(404).json({ error: 'Interview not found' });

    // Trigger report generation asynchronously (don't await — return to client immediately)
    generateReport(id).catch(err => console.error('Report generation failed:', err));

    res.json(interview);
};
```

#### `POST /api/reports/:interviewId/generate` (manual re-trigger)

Same logic as `generateReport(id)` but awaited, for the interviewer to manually re-generate.

---

## 5. Backend Changes — Gateway Service

### 5.1 Install New Packages

```bash
cd services/gateway
npm install @google-cloud/speech @google/generative-ai axios
npm uninstall fluent-ffmpeg form-data
```

> Note: `axios` is already installed. Keep it.

---

### 5.2 Update `transcriptController.js` — Use Google Speech API

**Replace the entire file with:**

```javascript
const { SpeechClient } = require('@google-cloud/speech');
const Transcript = require('../models/Transcript');
const Interview = require('../models/Interview');
const User = require('../models/User');

const client = new SpeechClient();  // uses GOOGLE_APPLICATION_CREDENTIALS env var

const createTranscript = async (req, res) => {
    try {
        const file = req.files?.[0];
        if (!file) return res.status(400).json({ error: 'No audio file uploaded' });

        const { interviewId } = req.body;
        if (!interviewId) return res.status(400).json({ error: 'interviewId is required' });

        const speaker = req.user.role?.toLowerCase();
        if (!['applicant', 'interviewer'].includes(speaker)) {
            return res.status(400).json({ error: 'Invalid user role' });
        }

        // Reject tiny/empty chunks
        if (file.size < 1000) {
            return res.status(200).json({ text: '' });
        }

        // Verify user is a participant of this interview
        const interview = await Interview.findById(interviewId);
        if (!interview) return res.status(404).json({ error: 'Interview not found' });

        const currentUser = await User.findOne({ firebaseUid: req.user.uid });
        const isParticipant = interview.applicantId.equals(currentUser._id) ||
                              interview.interviewerId.equals(currentUser._id);
        if (!isParticipant) return res.status(403).json({ error: 'Access denied' });

        // Convert audio buffer to base64 for Google Speech API
        const audioBytes = file.buffer.toString('base64');

        // Get count of existing transcripts for sequence number
        const existingCount = await Transcript.countDocuments({ interviewId });

        // Call Google Speech-to-Text
        const [response] = await client.recognize({
            audio: { content: audioBytes },
            config: {
                encoding: 'WEBM_OPUS',        // WebM with Opus codec from MediaRecorder
                sampleRateHertz: 48000,        // Browser MediaRecorder default
                languageCode: 'en-IN',
                model: 'default',
                enableAutomaticPunctuation: true,
                speechContexts: [{
                    phrases: ['interviewer', 'applicant', 'experience', 'project', 'technical']
                }]
            }
        });

        const transcribedText = response.results
            ?.map(r => r.alternatives?.[0]?.transcript || '')
            .join(' ')
            .trim();

        if (!transcribedText) {
            return res.status(200).json({ text: '' });
        }

        // Save to MongoDB
        const transcript = new Transcript({
            interviewId,
            speaker,
            text: transcribedText,
            sequenceNumber: existingCount,
            timestamp: new Date()
        });
        await transcript.save();

        res.json({ text: transcribedText });
    } catch (error) {
        console.error('Transcription error:', error.message);

        // If audio format is unsupported, return empty (don't crash)
        if (error.code === 3 || error.message?.includes('audio')) {
            return res.status(200).json({ text: '' });
        }

        res.status(500).json({ error: 'Transcription failed', details: error.message });
    }
};

const getTranscripts = async (req, res) => {
    try {
        const { interviewId } = req.params;
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });

        const interview = await Interview.findById(interviewId);
        if (!interview) return res.status(404).json({ error: 'Interview not found' });

        const isParticipant = interview.applicantId.equals(currentUser._id) ||
                              interview.interviewerId.equals(currentUser._id);
        if (!isParticipant) return res.status(403).json({ error: 'Access denied' });

        const transcripts = await Transcript.find({ interviewId }).sort({ timestamp: 1 });
        res.json(transcripts);
    } catch (error) {
        console.error('Error fetching transcripts:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = { createTranscript, getTranscripts };
```

---

### 5.3 Create `reportController.js`

**Create new file:** `services/gateway/src/controllers/reportController.js`

```javascript
const { GoogleGenerativeAI } = require('@google/generative-ai');
const Report = require('../models/Report');
const Interview = require('../models/Interview');
const Transcript = require('../models/Transcript');
const User = require('../models/User');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Internal function — called automatically when interview is completed
// Also exported for manual trigger
const generateReport = async (interviewId) => {
    console.log(`Generating report for interview: ${interviewId}`);

    // Fetch all transcripts for this interview, in order
    const transcripts = await Transcript.find({ interviewId }).sort({ timestamp: 1 });

    if (transcripts.length === 0) {
        console.log('No transcripts found, creating minimal report');
    }

    // Fetch interview and participant details
    const interview = await Interview.findById(interviewId)
        .populate('applicantId', 'name post organization')
        .populate('interviewerId', 'name post organization');

    if (!interview) throw new Error('Interview not found');

    // Build transcript text for Gemini
    const transcriptText = transcripts.length > 0
        ? transcripts.map(t => `[${t.speaker.toUpperCase()}]: ${t.text}`).join('\n')
        : 'No transcript available for this interview.';

    // Build Gemini prompt
    const prompt = `You are an expert HR evaluator. Analyze the following interview transcript and provide a structured evaluation.

INTERVIEW DETAILS:
- Candidate: ${interview.applicantId.name || 'Unknown'} (${interview.applicantId.post || 'Unknown role'} at ${interview.applicantId.organization || 'Unknown org'})
- Interviewer: ${interview.interviewerId.name || 'Unknown'}
- Interview Duration: from ${interview.startedAt?.toISOString() || 'unknown'} to ${interview.endedAt?.toISOString() || 'unknown'}

TRANSCRIPT:
${transcriptText}

Respond ONLY with a valid JSON object. No markdown, no explanation, just the JSON. Use this exact structure:

{
  "summary": "2-4 sentence summary of the overall interview",
  "scores": {
    "communication": <integer 0-10>,
    "technicalKnowledge": <integer 0-10>,
    "confidence": <integer 0-10>,
    "problemSolving": <integer 0-10>,
    "overall": <integer 0-10>
  },
  "strengths": ["strength 1", "strength 2", "strength 3"],
  "areasForImprovement": ["area 1", "area 2", "area 3"],
  "recommendation": "<one of: strong_yes, yes, maybe, no>",
  "rationale": "1-2 sentence hiring recommendation rationale"
}

If the transcript is empty or very short, base your evaluation on the lack of information and give moderate-to-low scores. Always return valid JSON.`;

    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    const result = await model.generateContent(prompt);
    const rawText = result.response.text().trim();

    // Parse JSON response
    let parsed;
    try {
        // Strip any accidental markdown fences
        const cleaned = rawText.replace(/```json|```/g, '').trim();
        parsed = JSON.parse(cleaned);
    } catch (err) {
        console.error('Failed to parse Gemini response:', rawText);
        // Fallback report if parsing fails
        parsed = {
            summary: 'Report generation encountered an error. Please review the transcript manually.',
            scores: { communication: 5, technicalKnowledge: 5, confidence: 5, problemSolving: 5, overall: 5 },
            strengths: ['Unable to analyze'],
            areasForImprovement: ['Unable to analyze'],
            recommendation: 'maybe',
            rationale: 'Automated analysis failed. Manual review recommended.'
        };
    }

    // Validate recommendation value
    const validRecs = ['strong_yes', 'yes', 'maybe', 'no'];
    if (!validRecs.includes(parsed.recommendation)) {
        parsed.recommendation = 'maybe';
    }

    // Save or update report
    const report = await Report.findOneAndUpdate(
        { interviewId },
        {
            interviewId,
            applicantId: interview.applicantId._id,
            interviewerId: interview.interviewerId._id,
            summary: parsed.summary,
            scores: parsed.scores,
            strengths: parsed.strengths || [],
            areasForImprovement: parsed.areasForImprovement || [],
            recommendation: parsed.recommendation,
            rationale: parsed.rationale,
            generatedAt: new Date(),
            transcriptLength: transcripts.length
        },
        { upsert: true, new: true }
    );

    // Link report to interview
    await Interview.findByIdAndUpdate(interviewId, { reportId: report._id });

    console.log(`Report generated successfully for interview: ${interviewId}`);
    return report;
};

// HTTP handler — GET /api/reports/:interviewId
const getReport = async (req, res) => {
    try {
        const { interviewId } = req.params;
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });

        const interview = await Interview.findById(interviewId);
        if (!interview) return res.status(404).json({ error: 'Interview not found' });

        const isParticipant = interview.applicantId.equals(currentUser._id) ||
                              interview.interviewerId.equals(currentUser._id);
        if (!isParticipant) return res.status(403).json({ error: 'Access denied' });

        const report = await Report.findOne({ interviewId })
            .populate('applicantId', 'name email post organization age')
            .populate('interviewerId', 'name email post organization');

        if (!report) {
            return res.status(404).json({ error: 'Report not yet generated. Complete the interview first.' });
        }

        res.json(report);
    } catch (error) {
        console.error('Error fetching report:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// HTTP handler — POST /api/reports/:interviewId/generate (manual trigger)
const triggerReportGeneration = async (req, res) => {
    try {
        const { interviewId } = req.params;
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });

        const interview = await Interview.findById(interviewId);
        if (!interview) return res.status(404).json({ error: 'Interview not found' });

        // Only interviewer can manually trigger
        if (!interview.interviewerId.equals(currentUser._id)) {
            return res.status(403).json({ error: 'Only the interviewer can generate the report' });
        }

        if (interview.status !== 'completed') {
            return res.status(400).json({ error: 'Interview must be completed first' });
        }

        // Run generation async
        res.json({ message: 'Report generation started. Check back in a few seconds.' });
        await generateReport(interviewId);
    } catch (error) {
        console.error('Error triggering report generation:', error);
    }
};

module.exports = { generateReport, getReport, triggerReportGeneration };
```

---

### 5.4 Create `reportRoutes.js`

**Create new file:** `services/gateway/src/routes/reportRoutes.js`

```javascript
const express = require('express');
const { getReport, triggerReportGeneration } = require('../controllers/reportController');
const router = express.Router();

router.get('/api/reports/:interviewId', getReport);
router.post('/api/reports/:interviewId/generate', triggerReportGeneration);

module.exports = router;
```

---

### 5.5 Update `transcriptRoutes.js`

**Replace file with:**

```javascript
const express = require('express');
const multer = require('multer');
const { verifyFirebaseToken } = require('../middleware/auth');
const { createTranscript, getTranscripts } = require('../controllers/transcriptController');

const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }
});

// POST before express.json() — must parse multipart first
router.post('/api/transcripts', verifyFirebaseToken, upload.any(), createTranscript);

// GET — after express.json() is fine
router.get('/api/transcripts/:interviewId', verifyFirebaseToken, getTranscripts);

module.exports = router;
```

---

### 5.6 Create `internalRoutes.js`

**Create new file:** `services/gateway/src/routes/internalRoutes.js`

```javascript
const express = require('express');
const Interview = require('../models/Interview');
const router = express.Router();

// Middleware: only allow calls with the correct internal secret
const requireInternalSecret = (req, res, next) => {
    const secret = req.headers['x-internal-secret'];
    if (!secret || secret !== process.env.INTERNAL_SECRET) {
        return res.status(403).json({ error: 'Forbidden' });
    }
    next();
};

router.put('/internal/interviews/:id/disconnect', requireInternalSecret, async (req, res) => {
    try {
        const interview = await Interview.findById(req.params.id);
        if (interview && interview.status === 'pending') {
            interview.status = 'cancelled';
            await interview.save();
        }
        res.json({ ok: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
```

---

### 5.7 Update `interviewController.js` — Wire Report Generation on Complete

In the `completeInterview` function, add the async report trigger:

```javascript
// At the top of the file, add:
const { generateReport } = require('./reportController');

// In completeInterview, after saving:
const completeInterview = async (req, res) => {
    try {
        const { id } = req.params;
        const interview = await Interview.findByIdAndUpdate(
            id,
            { status: 'completed', endedAt: Date.now() },
            { new: true }
        );
        if (!interview) return res.status(404).json({ error: 'Interview not found' });

        res.json(interview);

        // Fire and forget — generate report in background
        generateReport(id).catch(err => console.error('Report gen failed:', err));
    } catch (error) {
        console.error('Error completing interview:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
```

Also add `getMyInterviews` to `interviewController.js`:

```javascript
const getMyInterviews = async (req, res) => {
    try {
        const { uid } = req.user;
        const currentUser = await User.findOne({ firebaseUid: uid });
        if (!currentUser) return res.status(404).json({ error: 'User not found' });

        const query = currentUser.role === 'applicant'
            ? { applicantId: currentUser._id }
            : { interviewerId: currentUser._id };

        const interviews = await Interview.find(query)
            .populate('applicantId', 'name email post organization')
            .populate('interviewerId', 'name email post organization')
            .sort({ createdAt: -1 });

        res.json(interviews);
    } catch (error) {
        console.error('Error fetching interviews:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = { createInterview, completeInterview, getInterview, getPendingInterviews, acceptInterview, cancelInterview, getMyInterviews };
```

---

### 5.8 Update `interviewRoutes.js`

```javascript
const express = require('express');
const {
    createInterview, completeInterview, getInterview,
    getPendingInterviews, acceptInterview, cancelInterview, getMyInterviews
} = require('../controllers/interviewController');
const { requireApplicant, requireInterviewer } = require('../middleware/role');

const router = express.Router();

router.post('/api/interviews', requireApplicant, createInterview);
router.get('/api/interviews/pending', requireInterviewer, getPendingInterviews);
router.get('/api/interviews/my', getMyInterviews);                          // NEW
router.get('/api/interviews/:id', getInterview);
router.put('/api/interviews/:id/accept', requireInterviewer, acceptInterview);
router.put('/api/interviews/:id/complete', requireInterviewer, completeInterview);
router.put('/api/interviews/:id/cancel', requireApplicant, cancelInterview);

module.exports = router;
```

> **IMPORTANT:** `/api/interviews/my` MUST be defined BEFORE `/api/interviews/:id` — otherwise Express will treat "my" as an ID parameter.

---

### 5.9 Update `userController.js` — Add `getInterviewers`

```javascript
const getInterviewers = async (req, res) => {
    try {
        const interviewers = await User.find(
            { role: 'interviewer', isAvailableForInterviews: true },
            'name email post organization bio specialization _id'
        );
        res.json(interviewers);
    } catch (error) {
        console.error('Error fetching interviewers:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = { createUser, updateProfile, getCurrentUser, getInterviewers };
```

---

### 5.10 Update `userRoutes.js`

```javascript
const express = require('express');
const { updateProfile, getCurrentUser, getInterviewers } = require('../controllers/userController');

const router = express.Router();

// Note: POST /api/users (registration) is handled directly in index.js, not here
router.get('/api/users/me', getCurrentUser);
router.put('/api/users/me', updateProfile);                    // RENAMED from /profile
router.get('/api/users/interviewers', getInterviewers);        // NEW

module.exports = router;
```

---

### 5.11 Update `gateway/src/index.js`

```javascript
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { connectDB } = require('./db');
const { verifyFirebaseToken, verifyFirebaseTokenOnly } = require('./middleware/auth');
const { createUser } = require('./controllers/userController');
const userRoutes = require('./routes/userRoutes');
const interviewRoutes = require('./routes/interviewRoutes');
const transcriptRoutes = require('./routes/transcriptRoutes');
const reportRoutes = require('./routes/reportRoutes');
const internalRoutes = require('./routes/internalRoutes');

const app = express();
const PORT = process.env.PORT || 4000;

const allowedOrigins = [
    'http://localhost:5173',
    'http://localhost:8080',
    process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) callback(null, true);
        else callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-internal-secret'],
    credentials: true
}));

// Internal routes — no Firebase auth needed (uses internal secret instead)
app.use(internalRoutes);

// Transcript POST must come BEFORE express.json() to allow multer to parse multipart
app.use(transcriptRoutes);

// Body parsing
app.use(express.json());

// Registration — verify Firebase token but don't require DB user to exist yet
app.post('/api/users', verifyFirebaseTokenOnly, createUser);

// All other /api routes require full Firebase auth (token + DB user must exist)
app.use('/api', verifyFirebaseToken);

// Routes
app.use(userRoutes);
app.use(interviewRoutes);
app.use(reportRoutes);

app.get('/health', (req, res) => res.json({ status: 'gateway alive' }));

connectDB().then(() => {
    app.listen(PORT, () => console.log(`Gateway running on port ${PORT}`));
});
```

---

## 6. Backend Changes — Signaling Service

### 6.1 Install axios

```bash
cd services/signaling
npm install axios
```

### 6.2 Update `signaling/src/index.js` — Fix disconnect handler

Replace only the `disconnect` handler:

```javascript
socket.on('disconnect', async () => {
    console.log('User disconnected:', socket.id);

    for (const roomId in rooms) {
        const index = rooms[roomId].indexOf(socket.id);
        if (index !== -1) {
            // Notify Gateway to handle interview status update
            if (roomId.match(/^[0-9a-fA-F]{24}$/)) {
                try {
                    const axios = require('axios');
                    await axios.put(
                        `${process.env.GATEWAY_URL}/internal/interviews/${roomId}/disconnect`,
                        {},
                        {
                            headers: { 'x-internal-secret': process.env.INTERNAL_SECRET },
                            timeout: 3000
                        }
                    );
                    console.log(`Notified Gateway of disconnect for room ${roomId}`);
                } catch (err) {
                    console.error('Failed to notify Gateway:', err.message);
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
});
```

### 6.3 Update `signaling/.env`

Add:

```
GATEWAY_URL=http://localhost:4000
INTERNAL_SECRET=your_random_secret_here_change_this
```

Also add `INTERNAL_SECRET` to `services/gateway/.env`:

```
INTERNAL_SECRET=your_random_secret_here_change_this
```

Use the same value in both files. Generate a random string (e.g., `openssl rand -hex 32`).

---

## 7. Frontend Changes

### 7.1 Update `AuthContext.tsx` — Add role and mongoId to context

**Replace `frontend/src/contexts/AuthContext.tsx` with:**

```typescript
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/firebase';

interface AuthContextType {
    user: User | null;
    loading: boolean;
    userRole: 'applicant' | 'interviewer' | null;
    userMongoId: string | null;
    refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    loading: true,
    userRole: null,
    userMongoId: null,
    refreshUser: async () => {}
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [userRole, setUserRole] = useState<'applicant' | 'interviewer' | null>(null);
    const [userMongoId, setUserMongoId] = useState<string | null>(null);

    const fetchUserProfile = async (firebaseUser: User) => {
        try {
            const token = await firebaseUser.getIdToken();
            const response = await fetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (response.ok) {
                const data = await response.json();
                setUserRole(data.role);
                setUserMongoId(data._id);
                localStorage.setItem('userRole', data.role);
                localStorage.setItem('userMongoId', data._id);
            } else {
                // User not in DB yet (new user), clear cached role
                setUserRole(null);
                setUserMongoId(null);
            }
        } catch {
            // Use cached values as fallback
            const cached = localStorage.getItem('userRole') as 'applicant' | 'interviewer' | null;
            setUserRole(cached);
            setUserMongoId(localStorage.getItem('userMongoId'));
        }
    };

    const refreshUser = async () => {
        if (user) await fetchUserProfile(user);
    };

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            setUser(currentUser);
            if (currentUser) {
                await fetchUserProfile(currentUser);
            } else {
                setUserRole(null);
                setUserMongoId(null);
            }
            setLoading(false);
        });
        return () => unsubscribe();
    }, []);

    return (
        <AuthContext.Provider value={{ user, loading, userRole, userMongoId, refreshUser }}>
            {children}
        </AuthContext.Provider>
    );
}
```

---

### 7.2 Update `RoleProtectedRoute.tsx`

```typescript
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

interface Props {
    children: React.ReactNode;
    requiredRole: 'applicant' | 'interviewer';
}

export function RoleProtectedRoute({ children, requiredRole }: Props) {
    const { user, loading, userRole } = useAuth();

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        );
    }

    if (!user) return <Navigate to="/login" replace />;
    if (userRole !== requiredRole) return <Navigate to="/login" replace />;

    return <>{children}</>;
}
```

---

### 7.3 Update `Login.tsx` — Fix login flow

Replace the `saveUserToDB` function and all calls to it:

```typescript
// Remove saveUserToDB entirely.
// Replace with fetchExistingUser:

const fetchExistingUser = async (firebaseUser: User) => {
    try {
        const token = await firebaseUser.getIdToken();
        const response = await fetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        if (response.ok) {
            const data = await response.json();
            localStorage.setItem('userMongoId', data._id);
            localStorage.setItem('userRole', data.role);
            return data;
        }
        // 404 = new user, no record yet
        return null;
    } catch {
        return null;
    }
};

// In handleGoogleSignIn:
const userData = await fetchExistingUser(result.user);
if (userData?.role === 'applicant') navigate('/applicant');
else if (userData?.role === 'interviewer') navigate('/interviewer');
else navigate('/select-role');

// Same pattern for handleEmailSignIn.
// handleEmailSignUp already correctly navigates to /select-role (no change needed).
```

---

### 7.4 Update `CompleteProfile.tsx` — Fix route call

Change:
```typescript
// from:
await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/profile`, {
// to:
await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`, {
```

---

### 7.5 Update `ApplicantDashboard.tsx` — Fix hardcoded interviewer ID

Replace the hardcoded `interviewerId` with a dynamic selection. Add a modal that loads interviewers from the API:

```typescript
// Add state:
const [interviewers, setInterviewers] = useState<any[]>([]);
const [showInterviewerModal, setShowInterviewerModal] = useState(false);

// Add fetch:
useEffect(() => {
    const fetchInterviewers = async () => {
        const { authFetch } = await import('@/utils/authFetch');
        const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/interviewers`);
        if (res.ok) setInterviewers(await res.json());
    };
    fetchInterviewers();
}, []);

// Update handleRequestInterview to accept an interviewer parameter:
const handleRequestInterview = async (interviewerId: string) => {
    const { authFetch } = await import('@/utils/authFetch');
    const applicantId = localStorage.getItem('userMongoId');
    const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews`, {
        method: 'POST',
        body: JSON.stringify({ applicantId, interviewerId })
    });
    const data = await response.json();
    navigate(`/interview/${data._id}`);
    setShowInterviewerModal(false);
};

// Replace the "Request Interview" button with:
<Button onClick={() => setShowInterviewerModal(true)}>Request Interview</Button>

// Add a modal/dialog component that shows the list of interviewers.
// Each interviewer card shows: name, post, organization, specialization.
// Clicking an interviewer calls handleRequestInterview(interviewer._id).
```

Use shadcn `Dialog` component for the modal. The modal is already available via `@/components/ui/dialog`.

---

### 7.6 Update `InterviewRoom.tsx` — Fix status check

In the `verifyInterviewAccess` function, after a successful 200 response, add:

```typescript
const interviewData = await response.json();
const userRole = localStorage.getItem('userRole');

if (interviewData.status === 'completed' || interviewData.status === 'cancelled') {
    toast.error('This interview has already ended.');
    navigate(userRole === 'interviewer' ? '/interviewer' : '/applicant');
    return;
}

if (userRole === 'interviewer' && interviewData.status === 'pending') {
    toast.error('You have not accepted this interview yet.');
    navigate('/interviewer');
    return;
}
```

Also add a "Complete Interview" button for the interviewer role that calls the complete API and navigates to the report:

```typescript
const handleCompleteInterview = async () => {
    if (!id) return;
    const { authFetch } = await import('@/utils/authFetch');
    await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/${id}/complete`, {
        method: 'PUT'
    });
    toast.success('Interview completed. Generating report...');
    navigate(`/report/${id}`);
};

// In the controls section, show this button only if user is interviewer:
const userRole = localStorage.getItem('userRole');
{userRole === 'interviewer' && (
    <Button variant="default" onClick={handleCompleteInterview}>
        Complete Interview
    </Button>
)}
```

---

### 7.7 Rewrite `Report.tsx` — Connect to real API

Replace the mock data with real API calls. The Report page should:

1. On mount, fetch `GET /api/reports/:interviewId` using the `id` param from the URL.
2. If 404 (report not yet ready), show a "Generating report..." spinner and poll every 5 seconds.
3. Once data arrives, show the full report.

```typescript
export default function Report() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [report, setReport] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [polling, setPolling] = useState(false);

    useEffect(() => {
        if (!id) return;

        const fetchReport = async () => {
            const { authFetch } = await import('@/utils/authFetch');
            const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/reports/${id}`);

            if (response.ok) {
                const data = await response.json();
                setReport(data);
                setLoading(false);
                setPolling(false);
            } else if (response.status === 404) {
                // Report not ready yet — poll
                setPolling(true);
                setLoading(false);
            } else {
                setLoading(false);
            }
        };

        fetchReport();

        // Poll every 5 seconds if report not ready
        const interval = setInterval(() => {
            if (polling) fetchReport();
        }, 5000);

        return () => clearInterval(interval);
    }, [id, polling]);

    if (loading) {
        return <div className="flex min-h-screen items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>;
    }

    if (polling) {
        return <div className="flex min-h-screen items-center justify-center flex-col gap-4">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            <p className="text-muted-foreground">Generating AI report... This may take a moment.</p>
        </div>;
    }

    if (!report) {
        return <div>Report not found.</div>;
    }

    // Render report using real data:
    // report.summary, report.scores.*, report.strengths,
    // report.areasForImprovement, report.recommendation, report.rationale
    // report.applicantId.name, report.applicantId.post, etc.
}
```

The recommendation display:

```typescript
const recommendationLabels = {
    strong_yes: { label: 'Strong Hire', color: 'text-green-600' },
    yes: { label: 'Hire', color: 'text-blue-600' },
    maybe: { label: 'Maybe', color: 'text-yellow-600' },
    no: { label: 'Do Not Hire', color: 'text-red-600' }
};
```

---

### 7.8 Add Transcript View to `InterviewerDashboard.tsx`

Add links to past interviews. For each completed interview in `GET /api/interviews/my`, show:
- Interview date
- Applicant name
- Status badge
- "View Report" button → `/report/:interviewId`
- "View Transcript" button → opens a modal with transcript data from `GET /api/transcripts/:interviewId`

```typescript
// Fetch on mount:
const [myInterviews, setMyInterviews] = useState<any[]>([]);

useEffect(() => {
    const fetchMyInterviews = async () => {
        const { authFetch } = await import('@/utils/authFetch');
        const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/my`);
        if (res.ok) setMyInterviews(await res.json());
    };
    fetchMyInterviews();
}, []);
```

---

### 7.9 Add History Section to `ApplicantDashboard.tsx`

Show a list of the applicant's past interviews using `GET /api/interviews/my`:

```typescript
const [myInterviews, setMyInterviews] = useState<any[]>([]);
useEffect(() => {
    const fetchMyInterviews = async () => {
        const { authFetch } = await import('@/utils/authFetch');
        const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/my`);
        if (res.ok) setMyInterviews(await res.json());
    };
    fetchMyInterviews();
}, []);
```

For completed interviews, show a "View Report" button that navigates to `/report/:interviewId`.

---

## 8. Environment Variables

### `services/gateway/.env` (final)

```env
MONGO_URI=<your MongoDB connection string>
PORT=4000
FRONTEND_URL=http://localhost:5173
GEMINI_API_KEY=<your Gemini API key from aistudio.google.com>
GOOGLE_APPLICATION_CREDENTIALS=./src/config/google-credentials.json
INTERNAL_SECRET=<random 32-char hex string — same as signaling>
```

### `services/signaling/.env` (final)

```env
PORT=5000
FRONTEND_URL=http://localhost:5173
GATEWAY_URL=http://localhost:4000
INTERNAL_SECRET=<same random 32-char hex string as gateway>
```

### `frontend/.env` (no changes needed)

```env
VITE_GATEWAY_URL=http://localhost:4000
VITE_SIGNALING_URL=http://localhost:5000
```

---

## 9. Implementation Order

Execute changes in this exact order. Each step must work before proceeding to the next.

```
PHASE 1 — Fix Critical Bugs (Backend)
──────────────────────────────────────
Step 1:  Update auth.js — add verifyFirebaseTokenOnly
Step 2:  Update gateway/src/index.js — restructure middleware order
Step 3:  Update userController.js — fix createUser (no role overwrite)
Step 4:  Rename PUT /api/users/profile → PUT /api/users/me in userRoutes.js
Step 5:  Update Transcript model — add index, sequenceNumber
Step 6:  Update Interview model — add reportId, fix startedAt
Step 7:  Update User model — add bio, specialization, isAvailableForInterviews
Step 8:  Create internalRoutes.js
Step 9:  Fix signaling disconnect handler — call gateway instead of direct MongoDB
Step 10: Add GATEWAY_URL and INTERNAL_SECRET to signaling/.env and gateway/.env

PHASE 2 — New Backend Features
──────────────────────────────────────
Step 11: Install @google-cloud/speech in gateway, uninstall fluent-ffmpeg
Step 12: Install @google/generative-ai in gateway
Step 13: Install axios in signaling
Step 14: Rewrite transcriptController.js — use Google Speech
Step 15: Create reportController.js — Gemini integration
Step 16: Create reportRoutes.js
Step 17: Update transcriptRoutes.js — add GET /api/transcripts/:interviewId
Step 18: Update interviewController.js — add getMyInterviews, wire report gen in completeInterview
Step 19: Update interviewRoutes.js — add /my route (before /:id)
Step 20: Update userController.js — add getInterviewers
Step 21: Update userRoutes.js — add interviewers route

PHASE 3 — Fix Frontend Bugs
──────────────────────────────────────
Step 22: Rewrite AuthContext.tsx — add userRole, userMongoId, refreshUser
Step 23: Update RoleProtectedRoute.tsx — use context instead of localStorage
Step 24: Fix Login.tsx — replace saveUserToDB with fetchExistingUser
Step 25: Fix CompleteProfile.tsx — update API endpoint to /api/users/me

PHASE 4 — New Frontend Features
──────────────────────────────────────
Step 26: Update ApplicantDashboard.tsx — interviewer selection modal, my interviews list
Step 27: Update InterviewRoom.tsx — status check on entry, Complete Interview button
Step 28: Rewrite Report.tsx — connect to real API, polling, full data display
Step 29: Update InterviewerDashboard.tsx — my interviews list, view transcript modal
Step 30: Update ApplicantDashboard.tsx — my interviews list, view report links

PHASE 5 — Testing
──────────────────────────────────────
Step 31: Test full flow: register → role select → profile → request → accept → room → complete → report
Step 32: Verify transcripts are stored per interview
Step 33: Verify AI report generates after completion
Step 34: Verify both applicant and interviewer can view report
Step 35: Verify disconnect auto-cancels pending interviews via gateway
```

---

## Notes for the AI Agent

- **Do not use `require` at function call time** in production code (e.g., `const axios = require('axios')` inside a function). Move all requires to the top of the file.
- **Always check if a model already has an index** before adding one to avoid duplicate index errors.
- **The `GET /api/interviews/my` route must be registered BEFORE `GET /api/interviews/:id`** in Express, or "my" will be treated as an ID string and the query will fail.
- **The `POST /api/transcripts` route must remain BEFORE `app.use(express.json())`** in `index.js` so multer can parse the multipart body.
- **Use `upsert: true` in `Report.findOneAndUpdate`** so re-running report generation overwrites the old one cleanly.
- **Gemini API key does NOT require billing** for `gemini-1.5-flash` under free tier limits. Use this model only.
- **Google Speech-to-Text encoding must be `WEBM_OPUS`** for browser MediaRecorder output. Do NOT use `LINEAR16` or `FLAC` — the browser doesn't produce those.
- **Never hardcode MongoDB ObjectIds** in frontend code. Always fetch from API.
- **The `interviewId` stored in localStorage (`localStorage.setItem('interviewId', ...)`)** in the interviewer dashboard is currently used for "Join Latest Interview". Keep this behavior but also add the proper `/my` endpoint as the source of truth.
- **Environment variables with `VITE_` prefix** are the only ones accessible in the frontend. Backend vars are never exposed to the browser.
- **Place `google-credentials.json`** in `services/gateway/src/config/` and add this path to `.gitignore` — never commit credentials to git.
