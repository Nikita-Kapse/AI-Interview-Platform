const User = require('../models/User');

/**
 * POST /api/users — Register a new user.
 * Only called ONCE for new users (via verifyFirebaseTokenOnly middleware).
 * Returning users are handled by GET /api/users/me — never call POST again.
 */
const createUser = async (req, res) => {
    try {
        const { firebaseUid, email, role } = req.body;

        if (!firebaseUid || !email) {
            return res.status(400).json({ error: 'firebaseUid and email are required' });
        }

        // If user already exists, return them — NEVER overwrite existing role
        const existingUser = await User.findOne({ firebaseUid });
        if (existingUser) {
            return res.json(existingUser);
        }

        if (!role || !['applicant', 'interviewer'].includes(role)) {
            return res.status(400).json({
                error: 'Valid role (applicant or interviewer) is required for new users'
            });
        }

        const newUser = new User({ firebaseUid, email, role });
        await newUser.save();

        res.json(newUser);
    } catch (error) {
        console.error('Error creating user:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * PUT /api/users/me — Update current user's profile.
 */
const updateProfile = async (req, res) => {
    try {
        const { uid } = req.user;
        const { name, age, post, organization, bio, specialization, isAvailableForInterviews } = req.body;

        const user = await User.findOne({ firebaseUid: uid });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        if (name !== undefined) user.name = name;
        if (age !== undefined) user.age = age;
        if (post !== undefined) user.post = post;
        if (organization !== undefined) user.organization = organization;
        if (bio !== undefined) user.bio = bio;
        if (specialization !== undefined) user.specialization = specialization;
        if (isAvailableForInterviews !== undefined) user.isAvailableForInterviews = isAvailableForInterviews;

        await user.save();

        res.json(user);
    } catch (error) {
        console.error('Error updating profile:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * GET /api/users/me — Get current authenticated user's profile.
 */
const getCurrentUser = async (req, res) => {
    try {
        const { uid } = req.user;

        const user = await User.findOne({ firebaseUid: uid });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json(user);
    } catch (error) {
        console.error('Error fetching current user:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * GET /api/users/interviewers — List all available interviewers.
 *
 * Uses { $ne: false } instead of { $eq: true } so that existing users in MongoDB
 * who were created before the isAvailableForInterviews field was added are still
 * returned (their field is undefined/missing, which is NOT false).
 *
 * Also runs a one-time backfill to stamp the field on all existing interviewers.
 */
const getInterviewers = async (req, res) => {
    try {
        // Backfill: set isAvailableForInterviews = true for all interviewers who don't have it
        await User.updateMany(
            { role: 'interviewer', isAvailableForInterviews: { $exists: false } },
            { $set: { isAvailableForInterviews: true } }
        );

        const interviewers = await User.find(
            { role: 'interviewer', isAvailableForInterviews: { $ne: false } },
            'name email post organization bio specialization _id isAvailableForInterviews'
        ).sort({ name: 1 });

        console.log(`[Interviewers] Found ${interviewers.length} available interviewers`);
        res.json(interviewers);
    } catch (error) {
        console.error('Error fetching interviewers:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = { createUser, updateProfile, getCurrentUser, getInterviewers };
