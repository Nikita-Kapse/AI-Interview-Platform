// Prevent pdf-parse from running its built-in test on startup (required for Render/production)
process.env.PDF_PARSE_TEST = 'false';
require("dotenv").config();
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
const jobRoutes = require('./routes/jobRoutes');
const mockRoutes = require('./routes/mockRoutes');

const app = express();
const PORT = process.env.PORT || 4000;

// Allow any localhost port (for dev) plus all configured FRONTEND_URL values (comma-separated)
app.use(cors({
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);
        if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
            return callback(null, true);
        }
        const allowedOrigins = (process.env.FRONTEND_URL || '').split(',').map(s => s.trim()).filter(Boolean);
        if (allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        callback(new Error(`CORS: Origin ${origin} not allowed`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-internal-secret'],
    credentials: true
}));

// ─── Internal routes (server-to-server, no Firebase auth) ────────────────────
// Must come before express.json() and Firebase middleware
app.use(internalRoutes);

// ─── Mock PDF upload MUST come before express.json() ─────────────────────────
// Multer and express.json() conflict if both try to parse the same body.
app.use(mockRoutes);

// ─── Body parsing (JSON — for all other routes) ────────────────────────────────
app.use(express.json());

// ─── Registration (token-only — user may not exist in DB yet) ─────────────────
app.post('/api/users', verifyFirebaseTokenOnly, createUser);

// ─── All other /api routes require full auth (token + DB user must exist) ──────
app.use('/api', verifyFirebaseToken);

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use(userRoutes);
app.use(interviewRoutes);
app.use(transcriptRoutes);
app.use(reportRoutes);
app.use(jobRoutes);
// NOTE: mockRoutes is mounted before express.json() — do NOT mount again here

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
    res.json({ status: 'gateway alive' });
});

// ─── Start ────────────────────────────────────────────────────────────────────
connectDB().then(() => {
    app.listen(PORT, () => {
        console.log(`Gateway running on port ${PORT}`);
    });
});
