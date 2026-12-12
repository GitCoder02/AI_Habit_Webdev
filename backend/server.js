// backend/server.js
require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

// Import routes
const authRoutes = require('./routes/auth');
const protectedRoutes = require('./routes/protected');
const habitRoutes = require('./routes/habits');
const goalsRoutes = require('./routes/goals');
const eventsRoutes = require('./routes/events');
const googleRoutes = require('./routes/google');
const dashboardRoutes = require('./routes/dashboard');
const aiRoutes = require('./routes/ai');
const notificationRoutes = require('./routes/notifications');
const testRoutes = require('./routes/test');

// Import services
const chatCoachService = require('./services/chatCoachService');

// Import jobs
const { startDailyAnalysis } = require('./jobs/dailyAnalysis');

const app = express();
const server = http.createServer(app);

// Support single or comma-separated CLIENT_ORIGIN values without trailing slashes
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const corsOriginCheck = (origin, callback) => {
  // Allow non-browser requests (curl, server health checks, mobile apps)
  if (!origin) return callback(null, true);
  const normalized = origin.replace(/\/+$/, '');
  if (allowedOrigins.includes(normalized)) {
    return callback(null, true);
  }
  return callback(new Error(`Origin ${origin} not allowed by CORS`));
};

// Socket.io
const io = new Server(server, {
  cors: {
    origin: corsOriginCheck,
    methods: ['GET', 'POST'],
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization']
  },
  transports: ['websocket', 'polling']
});

// Make io globally accessible for notification emissions
global.io = io;

// Middlewares
app.use(express.json());
app.use(helmet());
app.use(cors({
  origin: corsOriginCheck,
  credentials: true
}));

// MongoDB
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB connected'))
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err);
    process.exit(1);
  });

// REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api', protectedRoutes);
app.use('/api/habits', habitRoutes);
app.use('/api/goals', goalsRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/google', googleRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/test', testRoutes);

app.get('/', (_req, res) => res.send('Habit Coach API'));
app.get('/health', (_req, res) => res.status(200).json({ status: 'ok' }));

// ========== SOCKET.IO HANDLERS ==========
io.on('connection', (socket) => {
  console.log('✅ [Socket.io] Client connected:', socket.id);

  // ===== AUTHENTICATION =====
  socket.on('authenticate', async (token) => {
    try {
      if (!token) {
        socket.emit('authenticated', { success: false, error: 'No token' });
        return;
      }
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;
      socket.emit('authenticated', { success: true });
      console.log('✅ [Socket.io] Authenticated:', decoded.id);
    } catch (error) {
      console.error('❌ [Socket.io] Auth error:', error.message);
      socket.emit('authenticated', { success: false, error: 'Invalid token' });
    }
  });

  // ===== CHAT HANDLERS =====
  socket.on('chatMessage', async (data) => {
    try {
      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }
      const { message, conversationId } = data;
      console.log('📩 [Socket.io] Message:', message);
      socket.emit('typing', true);
      const response = await chatCoachService.generateChatResponse(
        socket.userId,
        message,
        conversationId || 'default'
      );
      socket.emit('typing', false);
      socket.emit('chatResponse', response);
      console.log('✅ [Socket.io] Response sent');
    } catch (error) {
      console.error('❌ [Socket.io] Error:', error);
      socket.emit('typing', false);
      socket.emit('error', { message: 'Failed to generate response' });
    }
  });

  socket.on('getChatHistory', async (data) => {
    try {
      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }
      const { conversationId } = data;
      console.log('📜 [Socket.io] Loading history');
      const history = await chatCoachService.getChatHistory(
        socket.userId,
        conversationId || 'default'
      );
      socket.emit('chatHistory', { messages: history });
      console.log('✅ [Socket.io] History sent:', history.length);
    } catch (error) {
      console.error('❌ [Socket.io] History error:', error);
      socket.emit('error', { message: 'Failed to load history' });
    }
  });

  // ===== NOTIFICATION HANDLERS (PHASE 3) =====
  socket.on('subscribeNotifications', () => {
    if (!socket.userId) {
      socket.emit('error', { message: 'Not authenticated' });
      return;
    }
    // Join user-specific room for targeted notifications
    socket.join(`user:${socket.userId}`);
    console.log(`✅ [Socket.io] User ${socket.userId} subscribed to notifications`);
  });

  // ===== DISCONNECT =====
  socket.on('disconnect', (reason) => {
    console.log('❌ [Socket.io] Disconnected:', socket.id, 'Reason:', reason);
  });
});

// ========== START SERVER ==========
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`✅ Server running on port ${PORT}`);
  console.log('✅ Socket.io ready for connections');
  
  // Start daily analysis cron job (Phase 3)
  startDailyAnalysis();
});
