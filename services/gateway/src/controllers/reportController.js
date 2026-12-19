const { GoogleGenerativeAI } = require('@google/generative-ai');
const Report = require('../models/Report');
const Interview = require('../models/Interview');
const Transcript = require('../models/Transcript');
const User = require('../models/User');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const GEMINI_MODELS = ['gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-1.5-flash-8b'];
async function callGemini(prompt) {
    let lastError;
    for (const modelName of GEMINI_MODELS) {
        try {
            const model = genAI.getGenerativeModel({ model: modelName });
            const result = await model.generateContent(prompt);
            return result.response.text().trim();
        } catch (err) {
            lastError = err;
            if (err.message && (err.message.includes('429') || err.message.includes('quota'))) {
                console.warn(`[Gemini] ${modelName} quota hit, trying next...`);
                continue;
            }
            throw err;
        }
    }
    throw lastError;
}


/**
 * Internal function — called automatically when an interview is marked complete.
 * Also exported for the manual re-trigger endpoint.
 */
const generateReport = async (interviewId) => {
    console.log(`[Report] Generating report for interview: ${interviewId}`);

    // Fetch all transcripts in chronological order
    const transcripts = await Transcript.find({ interviewId }).sort({ timestamp: 1 });

    // Fetch interview with participant details
    const interview = await Interview.findById(interviewId)
        .populate('applicantId', 'name post organization')
        .populate('interviewerId', 'name post organization');

    if (!interview) throw new Error('Interview not found');

    // Build transcript text for Gemini
    const transcriptText = transcripts.length > 0
        ? transcripts.map(t => `[${t.speaker.toUpperCase()}]: ${t.text}`).join('\n')
        : 'No transcript available for this interview.';

    const prompt = `You are an expert HR evaluator. Analyze the following interview transcript and provide a structured evaluation.

INTERVIEW DETAILS:
- Candidate: ${interview.applicantId?.name || 'Unknown'} (${interview.applicantId?.post || 'Unknown role'} at ${interview.applicantId?.organization || 'Unknown org'})
- Interviewer: ${interview.interviewerId?.name || 'Unknown'}
- Interview Duration: from ${interview.startedAt?.toISOString() || 'unknown'} to ${interview.endedAt?.toISOString() || 'unknown'}

TRANSCRIPT:
${transcriptText}

Respond ONLY with a valid JSON object. No markdown, no explanation, just the JSON. Use this exact structure:

{
  "summary": "2-4 sentence summary of the overall interview",
  "scores": {
    "communication": <integer 0-10>,
    "technicalKnowledge": <integer 0-10>,
    "confidence": <integer 0-10>,
    "problemSolving": <integer 0-10>,
    "overall": <integer 0-10>
  },
  "strengths": ["strength 1", "strength 2", "strength 3"],
  "areasForImprovement": ["area 1", "area 2", "area 3"],
  "recommendation": "<one of: strong_yes, yes, maybe, no>",
  "rationale": "1-2 sentence hiring recommendation rationale"
}

If the transcript is empty or very short, base your evaluation on the lack of information and give moderate-to-low scores. Always return valid JSON.`;

    let parsed;
    try {
        const rawText = await callGemini(prompt);

        // Parse JSON response — strip accidental markdown fences
        const cleaned = rawText.replace(/```json|```/g, '').trim();
        parsed = JSON.parse(cleaned);
    } catch (err) {
        console.error('[Report] Failed to generate or parse Gemini response:', err.message);
        // Fallback report if generation or parsing fails
        parsed = {
            summary: 'Report generation encountered an error (Invalid API Key, Quota Exceeded, or Model unavailable). Please review the transcript manually.',
            scores: { communication: 5, technicalKnowledge: 5, confidence: 5, problemSolving: 5, overall: 5 },
            strengths: ['Unable to analyze — AI generation failed'],
            areasForImprovement: ['Unable to analyze — AI generation failed'],
            recommendation: 'maybe',
            rationale: 'Automated analysis failed. Manual review recommended.'
        };
    }

    // Validate recommendation value
    const validRecs = ['strong_yes', 'yes', 'maybe', 'no'];
    if (!validRecs.includes(parsed.recommendation)) {
        parsed.recommendation = 'maybe';
    }

    // Save or update report (upsert — safe to re-run)
    const report = await Report.findOneAndUpdate(
        { interviewId },
        {
            interviewId,
            applicantId: interview.applicantId._id,
            interviewerId: interview.interviewerId._id,
            summary: parsed.summary,
            scores: parsed.scores,
            strengths: parsed.strengths || [],
            areasForImprovement: parsed.areasForImprovement || [],
            recommendation: parsed.recommendation,
            rationale: parsed.rationale,
            generatedAt: new Date(),
            transcriptLength: transcripts.length
        },
        { upsert: true, new: true }
    );

    // Link report to interview record
    await Interview.findByIdAndUpdate(interviewId, { reportId: report._id });

    console.log(`[Report] Successfully generated for interview: ${interviewId}`);
    return report;
};

/**
 * GET /api/reports/:interviewId
 * Returns the AI-generated report for an interview.
 * Both participants (applicant and interviewer) can view.
 */
const getReport = async (req, res) => {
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

        const report = await Report.findOne({ interviewId })
            .populate('applicantId', 'name email post organization age')
            .populate('interviewerId', 'name email post organization');

        if (!report) {
            return res.status(404).json({ error: 'Report not yet generated. Complete the interview first.' });
        }

        res.json(report);
    } catch (error) {
        console.error('[Report] Error fetching report:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * POST /api/reports/:interviewId/generate
 * Manual trigger — interviewer only. Re-generates the report.
 * Responds immediately, then runs generation in background.
 */
const triggerReportGeneration = async (req, res) => {
    try {
        const { interviewId } = req.params;
        const currentUser = await User.findOne({ firebaseUid: req.user.uid });

        if (!currentUser) return res.status(404).json({ error: 'User not found' });

        const interview = await Interview.findById(interviewId);
        if (!interview) return res.status(404).json({ error: 'Interview not found' });

        if (!interview.interviewerId.equals(currentUser._id)) {
            return res.status(403).json({ error: 'Only the interviewer can generate the report' });
        }

        if (interview.status !== 'completed') {
            return res.status(400).json({ error: 'Interview must be completed first' });
        }

        res.json({ message: 'Report generation started. Check back in a few seconds.' });

        // Run in background after response is sent
        generateReport(interviewId).catch(err =>
            console.error('[Report] Manual generation failed:', err)
        );
    } catch (error) {
        console.error('[Report] Error triggering generation:', error);
    }
};

module.exports = { generateReport, getReport, triggerReportGeneration };
