const mongoose = require('mongoose');

const jobApplicationSchema = new mongoose.Schema({
    jobPostingId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'JobPosting',
        required: true
    },
    applicantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    resumeText: {
        type: String,
        required: true
    },
    coverNote: {
        type: String,
        default: ''
    },
    matchScore: {
        type: Number,
        default: null
    },
    matchAnalysis: {
        matchedSkills: [String],
        missingSkills: [String],
        summary: String,
        recommendation: {
            type: String,
            enum: ['strong_match', 'good_match', 'partial_match', 'poor_match'],
            default: 'partial_match'
        }
    },
    status: {
        type: String,
        enum: ['applied', 'interview_requested', 'interview_scheduled', 'rejected', 'accepted'],
        default: 'applied'
    },
    interviewId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Interview',
        default: null
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

// Prevent duplicate applications: one applicant per job posting
jobApplicationSchema.index({ jobPostingId: 1, applicantId: 1 }, { unique: true });

module.exports = mongoose.model('JobApplication', jobApplicationSchema);
