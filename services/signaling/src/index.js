require("dotenv").config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const axios = require('axios');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: function (origin, callback) {
            if (!origin) return callback(null, true);
            if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
                return callback(null, true);
            }
            const allowedOrigins = (process.env.FRONTEND_URL || '').split(',').map(s => s.trim()).filter(Boolean);
            if (allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            callback(new Error(`CORS: Origin ${origin} not allowed`));
        },
        methods: ['GET', 'POST'],
        credentials: true
    }
});

const PORT = process.env.PORT || 5000;

// Track room users
const rooms = {};
const publicKeys = {};

// Middleware
app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'signaling alive' });
});

// POST /emit-to-room — called by gateway to broadcast events to a room
// Protected by internal secret
app.post('/emit-to-room', (req, res) => {
    const secret = req.headers['x-internal-secret'];
    if (!secret || secret !== process.env.INTERNAL_SECRET) {
        return res.status(403).json({ error: 'Forbidden' });
    }
    const { roomId, event, data } = req.body;
    if (!roomId || !event) {
        return res.status(400).json({ error: 'roomId and event are required' });
    }
    io.to(roomId).emit(event, data || {});
    console.log(`[Signaling] Emitted '${event}' to room ${roomId}`);
    res.json({ ok: true });
});

// Socket.io connection handling
io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    // Handle join-room event
    socket.on('join-room', (roomId) => {
        console.log(`Socket ${socket.id} joining room: ${roomId}`);

        socket.join(roomId);

        rooms[roomId] = rooms[roomId] || [];
        rooms[roomId].push(socket.id);

        console.log(`Room ${roomId} now has ${rooms[roomId].length} user(s)`);

        // Emit "ready" event when exactly 2 users are in the room
        if (rooms[roomId].length === 2) {
            console.log(`Room ${roomId} is ready with 2 users`);
            io.to(roomId).emit('ready', { socketIds: rooms[roomId] });
        }
    });

    // Handle public key exchange
    socket.on('public-key', (key, roomId) => {
        publicKeys[roomId] = publicKeys[roomId] || {};
        publicKeys[roomId][socket.id] = key;

        // When both peers have submitted their keys, emit to room
        if (Object.keys(publicKeys[roomId]).length === 2) {
            io.to(roomId).emit('public-keys', publicKeys[roomId]);
        }
    });

    // Handle encrypted messages
    socket.on('secure-message', (payload, roomId) => {
        socket.to(roomId).emit('secure-message', payload);
    });

    // Handle WebRTC offer
    socket.on('offer', (data) => {
        console.log(`Received offer from ${socket.id} for room: ${data.roomId}`);
        socket.to(data.roomId).emit('offer', {
            sdp: data.sdp,
            roomId: data.roomId
        });
    });

    // Handle WebRTC answer
    socket.on('answer', (data) => {
        console.log(`Received answer from ${socket.id} for room: ${data.roomId}`);
        socket.to(data.roomId).emit('answer', {
            sdp: data.sdp,
            roomId: data.roomId
        });
    });

    // Handle ICE candidate
    socket.on('ice-candidate', (data) => {
        console.log(`Received ICE candidate from ${socket.id} for room: ${data.roomId}`);
        socket.to(data.roomId).emit('ice-candidate', {
            candidate: data.candidate,
            roomId: data.roomId
        });
    });

    socket.on('disconnect', async () => {
        console.log('User disconnected:', socket.id);

        for (const roomId in rooms) {
            const index = rooms[roomId].indexOf(socket.id);
            if (index !== -1) {
                // Notify Gateway to handle interview status update (via internal API)
                // Only for valid MongoDB ObjectIds (interview rooms)
                if (roomId.match(/^[0-9a-fA-F]{24}$/)) {
                    try {
                        await axios.put(
                            `${process.env.GATEWAY_URL}/internal/interviews/${roomId}/disconnect`,
                            {},
                            {
                                headers: { 'x-internal-secret': process.env.INTERNAL_SECRET },
                                timeout: 3000
                            }
                        );
                        console.log(`Notified Gateway of disconnect for room ${roomId}`);
                    } catch (err) {
                        console.error('Failed to notify Gateway:', err.message);
                    }
                }

                rooms[roomId].splice(index, 1);
                console.log(`Removed ${socket.id} from room ${roomId}`);

                // Clean up empty rooms
                if (rooms[roomId].length === 0) {
                    delete rooms[roomId];
                    console.log(`Room ${roomId} deleted (empty)`);
                }
            }
        }

        // Remove socket from publicKeys
        for (const roomId in publicKeys) {
            if (publicKeys[roomId]?.[socket.id]) {
                delete publicKeys[roomId][socket.id];
                if (Object.keys(publicKeys[roomId]).length === 0) {
                    delete publicKeys[roomId];
                }
            }
        }
    });
});

// Start server
server.listen(PORT, () => {
    console.log(`Signaling running on port ${PORT}`);
});
