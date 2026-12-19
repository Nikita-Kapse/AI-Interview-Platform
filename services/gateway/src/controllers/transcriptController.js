const Transcript = require('../models/Transcript');
const Interview = require('../models/Interview');
const User = require('../models/User');

/**
 * POST /api/transcripts
 * Accepts pre-transcribed text from the frontend (via Web Speech API)
 * and saves the result to MongoDB. This completely bypasses backend
 * AI rate limits and audio processing overhead.
 */
const createTranscript = async (req, res) => {
    try {
        const { interviewId, text } = req.body;

        if (!interviewId) {
            return res.status(400).json({ error: 'interviewId is required' });
        }

        const speaker = req.user.role?.toLowerCase();
        if (!['applicant', 'interviewer'].includes(speaker)) {
            return res.status(400).json({ error: 'Invalid user role' });
        }

        // Ignore empty transcript submissions
        if (!text || text.trim().length === 0) {
            return res.status(200).json({ text: '' });
        }

        // Verify user is a participant of this interview
        const interview = await Interview.findById(interviewId);
        if (!interview) return res.status(404).json({ error: 'Interview not found' });

        const currentUser = await User.findOne({ firebaseUid: req.user.uid });
        const isParticipant =
            interview.applicantId.equals(currentUser._id) ||
            interview.interviewerId.equals(currentUser._id);
        if (!isParticipant) return res.status(403).json({ error: 'Access denied' });

        // Server-side dedup: reject exact duplicate from same speaker within 3 seconds
        const recentDuplicate = await Transcript.findOne({
            interviewId,
            speaker,
            text: text.trim(),
            timestamp: { $gte: new Date(Date.now() - 3000) }
        });
        if (recentDuplicate) {
            // Idempotent — return existing entry, not an error
            return res.json({ text: recentDuplicate.text });
        }

        // Count existing transcripts for sequence number
        const existingCount = await Transcript.countDocuments({ interviewId });

        // Save transcript entry to MongoDB
        const transcript = new Transcript({
            interviewId,
            speaker,
            text: text.trim(),
            sequenceNumber: existingCount,
            timestamp: new Date()
        });
        await transcript.save();

        res.json({ text: transcript.text });
    } catch (error) {
        console.error('[Transcript] Error saving transcript:', error.message);
        res.status(500).json({ error: 'Failed to save transcript' });
    }
};

/**
 * GET /api/transcripts/:interviewId
 * Returns all transcript entries for an interview in chronological order.
 * Both participants can access.
 */
const getTranscripts = async (req, res) => {
    try {
        const { interviewId } = req.params;
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });

        if (!currentUser) return res.status(404).json({ error: 'User not found' });

        const interview = await Interview.findById(interviewId);
        if (!interview) return res.status(404).json({ error: 'Interview not found' });

        const isParticipant =
            interview.applicantId.equals(currentUser._id) ||
            interview.interviewerId.equals(currentUser._id);
        if (!isParticipant) return res.status(403).json({ error: 'Access denied' });

        const transcripts = await Transcript.find({ interviewId }).sort({ timestamp: 1 });
        res.json(transcripts);
    } catch (error) {
        console.error('[Transcript] Error fetching transcripts:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = { createTranscript, getTranscripts };
