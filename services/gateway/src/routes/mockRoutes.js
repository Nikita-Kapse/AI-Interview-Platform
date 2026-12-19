const express = require('express');
const multer = require('multer');
const { verifyFirebaseToken } = require('../middleware/auth');
const {
    startMockInterview,
    chatWithMockInterviewer,
    parsePdfResume,
    generateMockReport,
    saveMockTranscript
} = require('../controllers/mockController');

const router = express.Router();

// JSON parser for routes that receive application/json bodies.
// Required because mockRoutes is mounted BEFORE the global express.json()
// (so multer can parse multipart/form-data without conflict on /parse-pdf).
const jsonParser = express.json();

// Multer — memory storage for PDF parsing (no disk writes)
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
    fileFilter: (req, file, cb) => {
        if (file.mimetype !== 'application/pdf') {
            return cb(new Error('Only PDF files are accepted'));
        }
        cb(null, true);
    }
});

// All mock routes require Firebase auth — protects Gemini API quota
// JSON routes get jsonParser inline; PDF route gets multer
router.post('/api/mock/start',      verifyFirebaseToken, jsonParser, startMockInterview);
router.post('/api/mock/chat',       verifyFirebaseToken, jsonParser, chatWithMockInterviewer);
router.post('/api/mock/parse-pdf',  verifyFirebaseToken, upload.single('resume'), parsePdfResume);
router.post('/api/mock/report',     verifyFirebaseToken, jsonParser, generateMockReport);
router.post('/api/mock/transcript', verifyFirebaseToken, jsonParser, saveMockTranscript);

module.exports = router;
