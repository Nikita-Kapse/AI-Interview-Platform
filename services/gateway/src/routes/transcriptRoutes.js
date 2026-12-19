const express = require('express');
const { verifyFirebaseToken } = require('../middleware/auth');
const { createTranscript, getTranscripts } = require('../controllers/transcriptController');

const router = express.Router();

// POST /api/transcripts — Save live transcript text
router.post('/api/transcripts', verifyFirebaseToken, createTranscript);

// GET /api/transcripts/:interviewId — Fetch all transcript entries for an interview
router.get('/api/transcripts/:interviewId', verifyFirebaseToken, getTranscripts);

module.exports = router;
