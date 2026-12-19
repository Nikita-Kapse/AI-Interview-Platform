const express = require('express');
const Interview = require('../models/Interview');
const router = express.Router();

/**
 * Internal middleware — only allows calls with the correct INTERNAL_SECRET header.
 * This route is NOT protected by Firebase auth; it's called server-to-server
 * (from the signaling service to the gateway).
 */
const requireInternalSecret = (req, res, next) => {
    const secret = req.headers['x-internal-secret'];
    if (!secret || secret !== process.env.INTERNAL_SECRET) {
        return res.status(403).json({ error: 'Forbidden' });
    }
    next();
};

/**
 * PUT /internal/interviews/:id/disconnect
 * Called by the signaling server when a socket disconnects from a room.
 * Cancels the interview if it is still in 'pending' status.
 */
router.put('/internal/interviews/:id/disconnect', requireInternalSecret, async (req, res) => {
    try {
        const interview = await Interview.findById(req.params.id);
        if (interview && interview.status === 'pending') {
            interview.status = 'cancelled';
            await interview.save();
            console.log(`Interview ${req.params.id} cancelled via internal disconnect`);
        }
        res.json({ ok: true });
    } catch (error) {
        console.error('Internal disconnect error:', error);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
