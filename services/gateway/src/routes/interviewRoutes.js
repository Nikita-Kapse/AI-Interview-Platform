const express = require('express');
const {
    createInterview,
    completeInterview,
    getInterview,
    getPendingInterviews,
    acceptInterview,
    cancelInterview,
    getMyInterviews,
    inviteApplicant,
    acceptInvite
} = require('../controllers/interviewController');
const { requireApplicant, requireInterviewer } = require('../middleware/role');

const router = express.Router();

// Static routes MUST come before /:id parameterized routes
router.post('/api/interviews', requireApplicant, createInterview);
router.post('/api/interviews/invite', requireInterviewer, inviteApplicant);
router.get('/api/interviews/pending', requireInterviewer, getPendingInterviews);
router.get('/api/interviews/my', getMyInterviews);

// Parameterized routes
router.get('/api/interviews/:id', getInterview);
router.put('/api/interviews/:id/accept', requireInterviewer, acceptInterview);
router.put('/api/interviews/:id/accept-invite', acceptInvite);       // BUG-3: applicant accepts invite
router.put('/api/interviews/:id/complete', requireInterviewer, completeInterview);
router.put('/api/interviews/:id/cancel', cancelInterview);           // BUG-2: no role restriction

module.exports = router;
