const express = require('express');
const { getReport, triggerReportGeneration } = require('../controllers/reportController');

const router = express.Router();

// GET /api/reports/:interviewId — fetch AI report for an interview (both participants)
router.get('/api/reports/:interviewId', getReport);

// POST /api/reports/:interviewId/generate — manually re-trigger report generation (interviewer only)
router.post('/api/reports/:interviewId/generate', triggerReportGeneration);

module.exports = router;
