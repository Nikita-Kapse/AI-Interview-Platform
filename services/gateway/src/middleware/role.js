const User = require('../models/User');

/**
 * Middleware to require applicant role
 * Expects req.user.uid to be set by verifyFirebaseToken middleware
 */
const requireApplicant = async (req, res, next) => {
    try {
        const { uid } = req.user;

        // Load user from database by Firebase UID
        const user = await User.findOne({ firebaseUid: uid });

        if (!user) {
            return res.status(403).json({ error: 'Forbidden: User not found' });
        }

        if (user.role !== 'applicant') {
            return res.status(403).json({ error: 'Forbidden: Applicant role required' });
        }

        // Attach user to request for downstream use
        req.dbUser = user;
        next();
    } catch (error) {
        console.error('Role verification error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Middleware to require interviewer role
 * Expects req.user.uid to be set by verifyFirebaseToken middleware
 */
const requireInterviewer = async (req, res, next) => {
    try {
        const { uid } = req.user;

        // Load user from database by Firebase UID
        const user = await User.findOne({ firebaseUid: uid });

        if (!user) {
            return res.status(403).json({ error: 'Forbidden: User not found' });
        }

        if (user.role !== 'interviewer') {
            return res.status(403).json({ error: 'Forbidden: Interviewer role required' });
        }

        // Attach user to request for downstream use
        req.dbUser = user;
        next();
    } catch (error) {
        console.error('Role verification error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = { requireApplicant, requireInterviewer };
