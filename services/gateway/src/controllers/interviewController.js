const Interview = require('../models/Interview');
const User = require('../models/User');

// ─── Create Interview (applicant-initiated) ───────────────────────────────────
const createInterview = async (req, res) => {
    try {
        const { applicantId, interviewerId, scheduledAt } = req.body;

        if (!applicantId || !interviewerId) {
            return res.status(400).json({ error: 'applicantId and interviewerId are required' });
        }

        const newInterview = new Interview({
            applicantId,
            interviewerId,
            status: 'pending',
            jobApplicationId: req.body.jobApplicationId || null,
            scheduledAt: scheduledAt ? new Date(scheduledAt) : null
        });

        await newInterview.save();
        res.json(newInterview);
    } catch (error) {
        console.error('Error creating interview:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ─── Complete Interview ───────────────────────────────────────────────────────
const completeInterview = async (req, res) => {
    try {
        const { id } = req.params;

        const interview = await Interview.findByIdAndUpdate(
            id,
            { status: 'completed', endedAt: Date.now() },
            { new: true }
        );

        if (!interview) {
            return res.status(404).json({ error: 'Interview not found' });
        }

        // Respond immediately
        res.json(interview);

        // Notify signaling server to push 'interview-completed' to both peers in the room
        try {
            const axios = require('axios');
            await axios.post(
                `${process.env.SIGNALING_URL}/emit-to-room`,
                { roomId: id, event: 'interview-completed', data: { interviewId: id } },
                {
                    headers: { 'x-internal-secret': process.env.INTERNAL_SECRET },
                    timeout: 3000
                }
            );
            console.log(`[Gateway] Notified signaling to close room ${id}`);
        } catch (err) {
            console.error('[Gateway] Failed to notify signaling server:', err.message);
            // Non-fatal — report generation still proceeds
        }

        // Generate AI report in background
        const { generateReport } = require('./reportController');
        generateReport(id).catch(err => console.error('Report generation failed:', err));
    } catch (error) {
        console.error('Error completing interview:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ─── Get Single Interview ─────────────────────────────────────────────────────
const getInterview = async (req, res) => {
    try {
        const { id } = req.params;
        const { uid } = req.user;

        const interview = await Interview.findById(id)
            .populate('applicantId')
            .populate('interviewerId');

        if (!interview) {
            return res.status(404).json({ error: 'Interview not found' });
        }

        const currentUser = await User.findOne({ firebaseUid: uid });
        if (!currentUser) {
            return res.status(403).json({ error: 'Forbidden: User not found' });
        }

        const isApplicant = interview.applicantId._id.equals(currentUser._id);
        const isInterviewer = interview.interviewerId._id.equals(currentUser._id);

        if (!isApplicant && !isInterviewer) {
            return res.status(403).json({ error: 'Forbidden: Access denied' });
        }

        res.json(interview);
    } catch (error) {
        console.error('Error fetching interview:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ─── Get Pending Interviews (for interviewer dashboard) ───────────────────────
const getPendingInterviews = async (req, res) => {
    try {
        const { uid } = req.user;
        const currentUser = await User.findOne({ firebaseUid: uid });

        if (!currentUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        const pendingInterviews = await Interview.find({
            interviewerId: currentUser._id,
            status: 'pending'
        })
            .populate('applicantId', 'name post organization email')
            .populate({
                path: 'jobApplicationId',
                populate: { path: 'jobPostingId', select: 'title company' }
            });

        res.json(pendingInterviews);
    } catch (error) {
        console.error('Error fetching pending interviews:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ─── Accept Interview (interviewer accepts applicant's request) ───────────────
const acceptInterview = async (req, res) => {
    try {
        const { id } = req.params;

        const interview = await Interview.findByIdAndUpdate(
            id,
            { status: 'ongoing', startedAt: Date.now() },
            { new: true }
        );

        if (!interview) {
            return res.status(404).json({ error: 'Interview not found' });
        }

        res.json(interview);
    } catch (error) {
        console.error('Error accepting interview:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ─── Cancel Interview (BUG-2 fix: both applicant AND interviewer can cancel) ──
const cancelInterview = async (req, res) => {
    try {
        const { id } = req.params;
        const { uid } = req.user;

        const currentUser = await User.findOne({ firebaseUid: uid });
        if (!currentUser) return res.status(404).json({ error: 'User not found' });

        const interview = await Interview.findById(id);
        if (!interview) return res.status(404).json({ error: 'Interview not found' });

        const isApplicant = interview.applicantId.equals(currentUser._id);
        const isInterviewer = interview.interviewerId.equals(currentUser._id);

        if (!isApplicant && !isInterviewer) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        if (interview.status !== 'pending') {
            return res.status(400).json({ error: 'Only pending interviews can be cancelled' });
        }

        interview.status = 'cancelled';
        await interview.save();
        res.json(interview);
    } catch (error) {
        console.error('Error cancelling interview:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ─── Get My Interviews ────────────────────────────────────────────────────────
const getMyInterviews = async (req, res) => {
    try {
        const { uid } = req.user;
        const currentUser = await User.findOne({ firebaseUid: uid });
        if (!currentUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        const query = currentUser.role === 'applicant'
            ? { applicantId: currentUser._id }
            : { interviewerId: currentUser._id };

        const interviews = await Interview.find(query)
            .populate('applicantId', 'name email post organization')
            .populate('interviewerId', 'name email post organization')
            .sort({ createdAt: -1 });

        res.json(interviews);
    } catch (error) {
        console.error('Error fetching my interviews:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ─── Invite Applicant (interviewer-initiated, with optional scheduledAt) ──────
const inviteApplicant = async (req, res) => {
    try {
        const { applicantId, jobApplicationId, scheduledAt } = req.body;
        const { uid } = req.user;

        const currentUser = await User.findOne({ firebaseUid: uid });
        if (!currentUser || currentUser.role !== 'interviewer') {
            return res.status(403).json({ error: 'Only interviewers can invite applicants' });
        }

        const interview = new Interview({
            applicantId,
            interviewerId: currentUser._id,
            jobApplicationId: jobApplicationId || null,
            status: 'pending',
            invitedByInterviewer: true,
            scheduledAt: scheduledAt ? new Date(scheduledAt) : null
        });

        await interview.save();

        if (jobApplicationId) {
            const JobApplication = require('../models/JobApplication');
            await JobApplication.findByIdAndUpdate(jobApplicationId, {
                status: 'interview_requested',
                interviewId: interview._id
            });
        }

        res.json(interview);
    } catch (err) {
        console.error('Error inviting applicant:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ─── Accept Invite (BUG-3: applicant accepts interviewer invite) ──────────────
const acceptInvite = async (req, res) => {
    try {
        const { id } = req.params;
        const { uid } = req.user;

        const currentUser = await User.findOne({ firebaseUid: uid });
        if (!currentUser) return res.status(404).json({ error: 'User not found' });

        const interview = await Interview.findById(id);
        if (!interview) return res.status(404).json({ error: 'Interview not found' });

        if (!interview.applicantId.equals(currentUser._id)) {
            return res.status(403).json({ error: 'Only the invited applicant can accept this invite' });
        }

        if (!interview.invitedByInterviewer) {
            return res.status(400).json({ error: 'This interview was not initiated by an interviewer' });
        }

        if (interview.status !== 'pending') {
            return res.status(400).json({ error: 'Interview is not in pending state' });
        }

        interview.status = 'ongoing';
        interview.startedAt = new Date();
        await interview.save();

        res.json(interview);
    } catch (error) {
        console.error('Error accepting invite:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = {
    createInterview,
    completeInterview,
    getInterview,
    getPendingInterviews,
    acceptInterview,
    cancelInterview,
    getMyInterviews,
    inviteApplicant,
    acceptInvite
};
