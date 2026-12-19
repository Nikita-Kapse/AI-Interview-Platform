const express = require('express');
const { updateProfile, getCurrentUser, getInterviewers } = require('../controllers/userController');

const router = express.Router();

// Note: POST /api/users (registration) is handled directly in index.js
// with verifyFirebaseTokenOnly middleware — NOT here.

router.get('/api/users/me', getCurrentUser);
router.put('/api/users/me', updateProfile);                    // renamed from /profile
router.get('/api/users/interviewers', getInterviewers);        // new — for applicant to browse interviewers

module.exports = router;
