const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    firebaseUid: {
        type: String,
        required: true,
        unique: true
    },
    email: {
        type: String,
        required: true
    },
    role: {
        type: String,
        enum: ['applicant', 'interviewer'],
        required: true
    },
    name: {
        type: String,
        required: false
    },
    age: {
        type: Number,
        required: false
    },
    post: {
        type: String,
        required: false
    },
    organization: {
        type: String,
        required: false
    },
    // Interviewer discovery fields
    bio: {
        type: String,
        default: ''         // Short bio shown to applicants when selecting an interviewer
    },
    specialization: {
        type: String,
        default: ''         // e.g., "Frontend Engineering", "Product Management"
    },
    isAvailableForInterviews: {
        type: Boolean,
        default: true       // Interviewers can toggle this off
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

const User = mongoose.model('User', userSchema);

module.exports = User;
