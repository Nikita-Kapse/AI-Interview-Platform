const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
    interviewId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Interview',
        required: true,
        unique: true,       // One report per interview
        index: true
    },
    applicantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    interviewerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },

    // AI-generated content
    summary: {
        type: String,
        required: true      // 2-4 sentence summary of the interview
    },
    scores: {
        communication:      { type: Number, min: 0, max: 10, required: true },
        technicalKnowledge: { type: Number, min: 0, max: 10, required: true },
        confidence:         { type: Number, min: 0, max: 10, required: true },
        problemSolving:     { type: Number, min: 0, max: 10, required: true },
        overall:            { type: Number, min: 0, max: 10, required: true }
    },
    strengths:            [{ type: String }],
    areasForImprovement:  [{ type: String }],
    recommendation: {
        type: String,
        enum: ['strong_yes', 'yes', 'maybe', 'no'],
        required: true
    },
    rationale: {
        type: String,
        required: true      // 1-2 sentence hiring rationale
    },

    // Metadata
    generatedAt: {
        type: Date,
        default: Date.now
    },
    transcriptLength: {
        type: Number,
        default: 0          // Total number of transcript entries used
    }
});

module.exports = mongoose.model('Report', reportSchema);
