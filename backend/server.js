const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const apiRoutes = require('./routes/api');
const setupChatSocket = require('./sockets/chatSocket');

// Initialize Express, HTTP Server and Socket.io
const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: '*', // Allow frontend development ports
    methods: ['GET', 'POST']
  }
});

app.set('socketio', io);

// Port and DB configuration
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/anonymous_chat';

// Middleware
app.use(cors());
app.use(express.json());

// API Routes
app.use('/api', apiRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'Anonymous chat backend is healthy' });
});

// Bind WebSocket logic
setupChatSocket(io);

const Status = require('./models/Status');

// Connect to MongoDB
console.log('Connecting to MongoDB database with URI:', MONGO_URI);
mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('Successfully connected to MongoDB Database.');

    // Status cleanup: ensure all statuses older than 24h are deleted from the database
    const purgeExpiredStatuses = async () => {
      try {
        const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const res = await Status.deleteMany({ createdAt: { $lt: cutoff } });
        if (res.deletedCount > 0) {
          console.log(`[Status Cleanup] Removed ${res.deletedCount} expired status(es) from database.`);
        }
      } catch (err) {
        console.error('Status cleanup error:', err);
      }
    };
    purgeExpiredStatuses();
    setInterval(purgeExpiredStatuses, 30 * 60 * 1000); // Run every 30 mins

    // Start HTTP Server
    server.listen(PORT, () => {
      console.log(`Server engine is running on port: ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Database Connection Failure:', err);
    process.exit(1);
  });

// Nodemon reload trigger
