const { GoogleGenerativeAI } = require('@google/generative-ai');
const pdfParse = require('pdf-parse');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// ─── Gemini helper: tries models in order, falls back on 429/quota ────────────
const GEMINI_MODELS = [
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite',
    'gemini-1.5-flash-8b',
];

async function callGemini(prompt) {
    let lastError;
    for (const modelName of GEMINI_MODELS) {
        try {
            const model = genAI.getGenerativeModel({ model: modelName });
            const result = await model.generateContent(prompt);
            return result.response.text().trim();
        } catch (err) {
            lastError = err;
            const is429 = err.message && (err.message.includes('429') || err.message.includes('quota'));
            if (is429) {
                console.warn(`[Gemini] ${modelName} quota hit, trying next model...`);
                continue; // Try next model
            }
            throw err; // Non-quota error — stop retrying
        }
    }
    throw lastError; // All models exhausted
}

// ─── POST /api/mock/start ─────────────────────────────────────────────────────
const startMockInterview = async (req, res) => {
    try {
        const { jdText, resumeText } = req.body;

        if (!jdText || jdText.trim().length < 10) {
            return res.status(400).json({ error: 'Job description is required (minimum 10 characters).' });
        }

        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

        const sessionContext = `You are a professional interviewer conducting a voice-based mock job interview.

JOB DESCRIPTION:
${jdText.trim()}

${resumeText ? `CANDIDATE RESUME:\n${resumeText.trim()}` : 'No resume provided.'}

INSTRUCTIONS:
- You are conducting a real, professional voice interview for the role described above.
- Ask ONE question at a time. Never ask multiple questions in a single response.
- Keep each question to 1-2 sentences maximum (the candidate will hear this via text-to-speech).
- Alternate between technical and behavioral questions. Start with an introduction/icebreaker.
- After the candidate answers, acknowledge briefly (1 short sentence) then ask the next question.
- After exactly 6 questions total have been asked and answered, say "INTERVIEW_COMPLETE" on its own line, followed by a 2-sentence closing remark thanking the candidate and telling them their report is being generated.
- Vary your questions based on the JD. Ask role-specific technical questions.
- Do not repeat questions.
- Never break character. You are a real interviewer, not an AI.`;

        const prompt = `${sessionContext}

Begin the interview now. Start with a warm greeting and ask the candidate to briefly introduce themselves. Keep it to 2 sentences maximum.`;

        const result = await model.generateContent(prompt);
        const firstQuestion = result.response.text().trim();

        res.json({ firstQuestion, sessionContext });
    } catch (error) {
        console.error('[Mock] Start error:', error.message);
        res.status(500).json({ error: 'Failed to start mock interview. Check GEMINI_API_KEY.' });
    }
};

// ─── POST /api/mock/chat ──────────────────────────────────────────────────────
const chatWithMockInterviewer = async (req, res) => {
    try {
        const { answer, history, sessionContext } = req.body;

        if (!answer || answer.trim().length === 0) {
            return res.status(400).json({ error: 'Answer is required.' });
        }
        if (!sessionContext) {
            return res.status(400).json({ error: 'sessionContext is required. Call /api/mock/start first.' });
        }

        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

        const conversationSoFar = (history || [])
            .map(h => `${h.role === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${h.text}`)
            .join('\n');

        const prompt = `${sessionContext}

CONVERSATION SO FAR:
${conversationSoFar}

Candidate: ${answer.trim()}

Interviewer (respond now — max 2 sentences, then ask the next question OR say INTERVIEW_COMPLETE if 6 questions have been completed):`;

        const result = await model.generateContent(prompt);
        let responseText = result.response.text().trim();

        let isComplete = false;
        if (responseText.includes('INTERVIEW_COMPLETE')) {
            isComplete = true;
            responseText = responseText.replace('INTERVIEW_COMPLETE', '').trim();
            if (!responseText) {
                responseText = 'Thank you for completing the interview. Your report is being generated now.';
            }
        }

        res.json({ reply: responseText, isComplete });
    } catch (error) {
        console.error('[Mock] Chat error:', error.message);
        res.status(500).json({ error: 'Failed to get AI response.' });
    }
};

// ─── POST /api/mock/parse-pdf ─────────────────────────────────────────────────
const parsePdfResume = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No PDF file uploaded.' });
        }

        const data = await pdfParse(req.file.buffer);
        const text = data.text.trim();

        if (!text || text.length < 20) {
            return res.status(400).json({ error: 'Could not extract readable text from PDF. Try a different file.' });
        }

        res.json({ text });
    } catch (error) {
        console.error('[Mock] PDF parse error:', error.message);
        res.status(500).json({ error: 'Failed to parse PDF.' });
    }
};

// ─── POST /api/mock/report ────────────────────────────────────────────────────
const generateMockReport = async (req, res) => {
    try {
        const { history, sessionContext } = req.body;

        if (!history || history.length === 0) {
            return res.status(400).json({ error: 'No conversation history provided.' });
        }

        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

        const conversationText = history
            .map(h => `[${h.role === 'interviewer' ? 'INTERVIEWER' : 'CANDIDATE'}]: ${h.text}`)
            .join('\n');

        const prompt = `You are an expert HR evaluator. Analyze this mock interview and provide a structured evaluation.

CONTEXT:
${sessionContext || 'General mock interview'}

INTERVIEW TRANSCRIPT:
${conversationText}

Respond ONLY with a valid JSON object. No markdown, no backticks, no explanation. Use this exact structure:

{
  "summary": "2-4 sentence summary of the candidate's overall performance in this mock interview",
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
  "rationale": "1-2 sentence rationale for the hiring recommendation"
}`;

        const result = await model.generateContent(prompt);
        const rawText = result.response.text().trim();

        let parsed;
        try {
            const cleaned = rawText.replace(/```json|```/g, '').trim();
            parsed = JSON.parse(cleaned);
        } catch {
            parsed = {
                summary: 'Report generation encountered a parsing error. Review the transcript manually.',
                scores: { communication: 5, technicalKnowledge: 5, confidence: 5, problemSolving: 5, overall: 5 },
                strengths: ['Completed the mock interview'],
                areasForImprovement: ['Report generation failed — retry'],
                recommendation: 'maybe',
                rationale: 'Automated analysis failed. Manual review recommended.'
            };
        }

        const validRecs = ['strong_yes', 'yes', 'maybe', 'no'];
        if (!validRecs.includes(parsed.recommendation)) parsed.recommendation = 'maybe';

        res.json(parsed);
    } catch (error) {
        console.error('[Mock] Report generation error:', error.message);
        res.status(500).json({ error: 'Failed to generate report.' });
    }
};

// Mock transcripts are session-only — not persisted to DB
const saveMockTranscript = async (req, res) => {
    res.status(200).json({ message: 'Mock transcripts are session-only and not persisted.' });
};

module.exports = {
    startMockInterview,
    chatWithMockInterviewer,
    parsePdfResume,
    generateMockReport,
    saveMockTranscript
};
