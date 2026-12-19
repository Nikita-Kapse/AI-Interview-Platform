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
    requestInterviewFromApplication,
    matchResumeToJobs
} = require('../controllers/jobController');

const router = express.Router();

// Job Posting routes
router.post('/api/jobs', upload.single('jdPdf'), createJob);
router.get('/api/jobs', getOpenJobs);
router.get('/api/jobs/mine', getMyJobs);
// Smart Job Match — must be before /:id to avoid ID conflict
router.post('/api/jobs/match-resume', upload.single('resumePdf'), matchResumeToJobs);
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
