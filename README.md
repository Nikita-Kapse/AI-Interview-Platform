# AI_CP Project

This is a monorepo containing both frontend and backend services.

## Project Structure

```
AI_CP/
├── frontend/          # React + Vite frontend application
│   ├── src/
│   ├── public/
│   └── package.json
└── services/          # Backend microservices
    ├── gateway/       # API Gateway (Port 4000)
    └── signaling/     # WebRTC Signaling Server (Port 5000)
```

## Getting Started

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Backend Services

**Gateway Service (Port 4000):**
```bash
cd services/gateway
npm install
npm start
```

**Signaling Service (Port 5000):**
```bash
cd services/signaling
npm install
npm start
```

## Services

- **Gateway**: Express server on port 4000 with `/health` endpoint
- **Signaling**: Express + Socket.io server on port 5000 with room support
