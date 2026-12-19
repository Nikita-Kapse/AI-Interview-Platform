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
        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
        const result = await model.generateContent(prompt);
        const rawText = result.response.text().trim();
        const cleaned = rawText.replace(/```json|```/g, '').trim();
        return JSON.parse(cleaned);
    } catch (err) {
        console.error('[Job] Failed to score resume via Gemini:', err.message);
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
const createJob = async (req, res) => {
    try {
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });
        if (!currentUser) return res.status(404).json({ error: 'User not found' });
        if (currentUser.role !== 'interviewer') return res.status(403).json({ error: 'Only interviewers can post jobs' });

        let { title, company, description, requirements, location, employmentType } = req.body;

        // If a PDF was uploaded, extract its text as the description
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
const getMyJobs = async (req, res) => {
    try {
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });
        if (!currentUser) return res.status(404).json({ error: 'User not found' });

        const jobs = await JobPosting.find({ interviewerId: currentUser._id }).sort({ createdAt: -1 });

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
const applyToJob = async (req, res) => {
    try {
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });
        if (!currentUser) return res.status(404).json({ error: 'User not found' });
        if (currentUser.role !== 'applicant') return res.status(403).json({ error: 'Only applicants can apply' });

        const job = await JobPosting.findById(req.params.jobId);
        if (!job) return res.status(404).json({ error: 'Job not found' });
        if (!job.isOpen) return res.status(400).json({ error: 'This job posting is closed' });

        const existing = await JobApplication.findOne({
            jobPostingId: job._id,
            applicantId: currentUser._id
        });
        if (existing) return res.status(409).json({ error: 'You have already applied to this job' });

        if (!req.file) return res.status(400).json({ error: 'Resume PDF is required' });

        const resumeText = await extractPdfText(req.file.buffer);
        if (!resumeText || resumeText.length < 50) {
            return res.status(400).json({ error: 'Could not extract text from your resume PDF. Make sure it is not a scanned image.' });
        }

        const { coverNote } = req.body;
        const jdText = [job.title, job.company, job.description, job.requirements].filter(Boolean).join('\n\n');

        const application = new JobApplication({
            jobPostingId: job._id,
            applicantId: currentUser._id,
            resumeText,
            coverNote: coverNote || '',
            matchScore: null,
            status: 'applied'
        });
        await application.save();

        // Respond immediately — scoring runs async in background
        res.json(application);

        // Background scoring — non-blocking IIFE
        (async () => {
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
                console.error('[Job] Background scoring failed:', err.message);
            }
        })();
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({ error: 'You have already applied to this job' });
        }
        console.error('[Job] Error applying to job:', err);
        res.status(500).json({ error: err.message || 'Internal server error' });
    }
};

// ─── GET /api/jobs/:jobId/applications ──────────────────────────────────────
const getJobApplications = async (req, res) => {
    try {
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });
        if (!currentUser) return res.status(404).json({ error: 'User not found' });

        const job = await JobPosting.findById(req.params.jobId);
        if (!job) return res.status(404).json({ error: 'Job not found' });
        if (!job.interviewerId.equals(currentUser._id)) return res.status(403).json({ error: 'Forbidden' });

        const applications = await JobApplication.find({ jobPostingId: job._id })
            .populate('applicantId', 'name email post organization age')
            .sort({ matchScore: -1 });

        res.json(applications);
    } catch (err) {
        console.error('[Job] Error fetching applications:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ─── GET /api/applications/mine ─────────────────────────────────────────────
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
const getApplicationById = async (req, res) => {
    try {
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });
        if (!currentUser) return res.status(404).json({ error: 'User not found' });

        const application = await JobApplication.findById(req.params.id)
            .populate('jobPostingId')
            .populate('applicantId', 'name email post organization age');

        if (!application) return res.status(404).json({ error: 'Application not found' });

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
const requestInterviewFromApplication = async (req, res) => {
    try {
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });
        if (!currentUser) return res.status(404).json({ error: 'User not found' });
        if (currentUser.role !== 'applicant') return res.status(403).json({ error: 'Only applicants can request interviews' });

        const application = await JobApplication.findById(req.params.id).populate('jobPostingId');
        if (!application) return res.status(404).json({ error: 'Application not found' });
        if (!application.applicantId.equals(currentUser._id)) return res.status(403).json({ error: 'Forbidden' });

        if (application.status !== 'applied') {
            return res.status(400).json({ error: 'Interview already requested or application is not in applied state' });
        }

        const interviewerId = application.jobPostingId.interviewerId;

        const interview = new Interview({
            applicantId: currentUser._id,
            interviewerId,
            status: 'pending',
            jobApplicationId: application._id
        });
        await interview.save();

        application.status = 'interview_requested';
        application.interviewId = interview._id;
        await application.save();

        res.json({ interview, application });
    } catch (err) {
        console.error('[Job] Error requesting interview:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ─── POST /api/jobs/match-resume ─────────────────────────────────────────────
// Applicant sends their resume; backend fetches all open JDs and ranks them.
const matchResumeToJobs = async (req, res) => {
    try {
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });
        if (!currentUser) return res.status(404).json({ error: 'User not found' });
        if (currentUser.role !== 'applicant') {
            return res.status(403).json({ error: 'Only applicants can use job matching' });
        }

        let resumeText = req.body.resumeText;
        if (!resumeText && req.file) {
            resumeText = await extractPdfText(req.file.buffer);
        }
        if (!resumeText || resumeText.length < 30) {
            return res.status(400).json({ error: 'Resume text is required' });
        }

        const jobs = await JobPosting.find({ isOpen: true })
            .populate('interviewerId', 'name organization')
            .sort({ createdAt: -1 });

        if (jobs.length === 0) {
            return res.json({ matches: [], message: 'No open job postings found.' });
        }

        const jobsText = jobs.map((job, idx) =>
            `JOB ${idx + 1} (ID: ${job._id}):
Title: ${job.title}
Company: ${job.company}
Location: ${job.location}
Type: ${job.employmentType}
Description: ${(job.description || '').slice(0, 800)}
Requirements: ${(job.requirements || '').slice(0, 400)}`
        ).join('\n\n---\n\n');

        const prompt = `You are a career advisor. Given the candidate's resume and a list of job postings, rank the TOP 5 most suitable jobs for this candidate.

CANDIDATE RESUME:
${resumeText.slice(0, 2000)}

AVAILABLE JOBS:
${jobsText}

Respond ONLY with a valid JSON array. No markdown, no explanation. Each item must have:
{
  "jobId": "<the exact ID string from JOB N (ID: ...)>",
  "matchScore": <integer 0-100>,
  "whyGoodFit": "<1-2 sentences explaining why this job suits the candidate>",
  "keyMatchedSkills": ["skill1", "skill2", "skill3"]
}

Return ONLY the top 5 best matches sorted from best to worst. If fewer than 5 jobs exist, return all.`;

        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
        const result = await model.generateContent(prompt);
        const rawText = result.response.text().trim().replace(/```json|```/g, '').trim();

        let rankings;
        try {
            rankings = JSON.parse(rawText);
        } catch {
            return res.status(500).json({ error: 'AI ranking failed. Please try again.' });
        }

        const enriched = rankings.map((r) => {
            const job = jobs.find(j => j._id.toString() === r.jobId);
            if (!job) return null;
            return {
                matchScore: r.matchScore,
                whyGoodFit: r.whyGoodFit,
                keyMatchedSkills: r.keyMatchedSkills || [],
                job: {
                    _id: job._id,
                    title: job.title,
                    company: job.company,
                    location: job.location,
                    employmentType: job.employmentType,
                    description: (job.description || '').slice(0, 300),
                    interviewerId: job.interviewerId
                }
            };
        }).filter(Boolean);

        res.json({ matches: enriched });
    } catch (err) {
        console.error('[Job] Match resume error:', err);
        res.status(500).json({ error: err.message || 'Internal server error' });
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
    requestInterviewFromApplication,
    matchResumeToJobs
};
