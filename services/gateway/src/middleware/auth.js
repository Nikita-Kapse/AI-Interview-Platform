const admin = require('firebase-admin');
const User = require('../models/User');

// Initialize Firebase Admin SDK — use env var in production, JSON file in dev
if (!admin.apps.length) {
    let credential;

    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
        // Production: JSON string stored in environment variable
        const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
        credential = admin.credential.cert(serviceAccount);
    } else {
        // Local development: load from file
        try {
            const serviceAccount = require('../config/interview-platform-b7da1-firebase-adminsdk-fbsvc-e04c7d3a30.json');
            credential = admin.credential.cert(serviceAccount);
        } catch {
            throw new Error('No Firebase credentials found. Set FIREBASE_SERVICE_ACCOUNT_JSON env var or provide the JSON file.');
        }
    }

    admin.initializeApp({ credential });
}

/**
 * Full auth middleware — verifies Firebase token AND requires user to exist in MongoDB.
 * Used for all protected routes where the user must already be registered.
 */
const verifyFirebaseToken = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }

        const token = authHeader.split('Bearer ')[1];

        if (!token) {
            return res.status(401).json({ error: 'Invalid token' });
        }

        // Verify the Firebase ID token
        const decodedToken = await admin.auth().verifyIdToken(token);

        // Fetch user from database to get role
        const user = await User.findOne({ firebaseUid: decodedToken.uid });

        if (!user) {
            return res.status(404).json({ error: 'User not found in database' });
        }

        // Attach user info with role to request
        req.user = {
            uid: decodedToken.uid,
            email: decodedToken.email,
            role: user.role
        };

        next();
    } catch (error) {
        console.error('Token verification error:', error);
        return res.status(401).json({ error: 'Invalid token' });
    }
};

/**
 * Lightweight token-only verifier — verifies Firebase token signature but does NOT
 * require the user to exist in MongoDB. Used for the registration endpoint (POST /api/users)
 * where the user is being created for the first time.
 */
const verifyFirebaseTokenOnly = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }

        const token = authHeader.split('Bearer ')[1];

        if (!token) {
            return res.status(401).json({ error: 'Invalid token' });
        }

        const decodedToken = await admin.auth().verifyIdToken(token);

        // Only attach uid and email — no DB lookup required
        req.user = {
            uid: decodedToken.uid,
            email: decodedToken.email
        };

        next();
    } catch (error) {
        console.error('Token-only verification error:', error);
        return res.status(401).json({ error: 'Invalid token' });
    }
};

module.exports = { verifyFirebaseToken, verifyFirebaseTokenOnly };
