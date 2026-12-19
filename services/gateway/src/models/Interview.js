const mongoose = require('mongoose');

const interviewSchema = new mongoose.Schema({
    interviewerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    applicantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    status: {
        type: String,
        enum: ['pending', 'ongoing', 'completed', 'cancelled'],
        default: 'pending'
    },
    reportId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Report',
        default: null       // Populated after AI report is generated
    },
    jobApplicationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'JobApplication',
        default: null       // null for direct requests; set for job-application-based interviews
    },
    invitedByInterviewer: {
        type: Boolean,
        default: false
    },
    scheduledAt: {
        type: Date,
        default: null   // null = unscheduled (immediate/ad-hoc)
    },
    startedAt: {
        type: Date           // SET when interviewer accepts (status → ongoing)
    },
    endedAt: {
        type: Date           // SET when interview is completed
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

const Interview = mongoose.model('Interview', interviewSchema);

module.exports = Interview;
