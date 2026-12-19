const mongoose = require('mongoose');

const transcriptSchema = new mongoose.Schema({
    interviewId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Interview',
        required: true,
        index: true         // Fast lookup by interviewId
    },
    speaker: {
        type: String,
        required: true,
        enum: ['applicant', 'interviewer']
    },
    text: {
        type: String,
        required: true
    },
    sequenceNumber: {
        type: Number,
        default: 0          // Track order of chunks within the interview
    },
    timestamp: {
        type: Date,
        default: Date.now
    }
});

// Compound index for fetching all transcripts for an interview in chronological order
transcriptSchema.index({ interviewId: 1, timestamp: 1 });

const Transcript = mongoose.model('Transcript', transcriptSchema);

module.exports = Transcript;
