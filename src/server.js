import userRoutes from './routes/users.js';
import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { Server } from 'socket.io';

import playerRoutes from './routes/players.js';
import auctionRoutes from './routes/auctions.js';

const app = express();
const server = http.createServer(app);

const clientOriginEnv = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const allowedOrigins = clientOriginEnv.includes(',')
  ? clientOriginEnv.split(',').map(s => s.trim())
  : clientOriginEnv;

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST']
  }
});

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'CrickAuction API'
  });
});

app.use('/api/players', playerRoutes);
app.use('/api/auctions', auctionRoutes(io));
app.use('/api/users', userRoutes); 


// Central error handler
app.use((error, req, res, next) => {
  console.error('API error:', error);

  if (res.headersSent) {
    return next(error);
  }

  res.status(error.status || 500).json({
    error:
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : error.message
  });
});

io.on('connection', socket => {
  // Join auction room (supports MongoDB _id or roomCode)
  socket.on('auction:join', async roomIdentifier => {
    try {
      if (typeof roomIdentifier !== 'string' || !roomIdentifier.trim()) {
        return socket.emit('auction:error', { error: 'Invalid room identifier' });
      }

      const identifier = roomIdentifier.trim();
      let auctionId = null;
      let roomCode = null;

      if (mongoose.Types.ObjectId.isValid(identifier)) {
        const found = await mongoose.model('Auction').findById(identifier).select('_id roomCode');
        if (found) {
          auctionId = found._id.toString();
          roomCode = found.roomCode;
        }
      }

      if (!auctionId) {
        const found = await mongoose.model('Auction').findOne({
          roomCode: identifier.toUpperCase()
        }).select('_id roomCode');
        if (found) {
          auctionId = found._id.toString();
          roomCode = found.roomCode;
        }
      }

      if (!auctionId) {
        return socket.emit('auction:error', { error: 'Auction room not found' });
      }

      // Join both ObjectId and roomCode channels for seamless broadcast compatibility
      socket.join(`auction:${auctionId}`);
      socket.join(`auction:${roomCode}`);

      socket.emit('auction:joined', {
        auctionId,
        roomCode,
        message: `Successfully connected to auction ${roomCode}`
      });

    } catch (err) {
      console.error('Socket room join error:', err.message);
      socket.emit('auction:error', { error: 'Failed to join auction channel' });
    }
  });

  socket.on('auction:leave', roomIdentifier => {
    if (typeof roomIdentifier === 'string') {
      socket.leave(`auction:${roomIdentifier}`);
    }
  });
});

const port = Number(process.env.PORT || 4000);
const mongoUri = process.env.MONGODB_URI;

if (!mongoUri) {
  throw new Error('MONGODB_URI is required');
}

await mongoose.connect(mongoUri);

server.listen(port, () => {
  console.log(`CrickAuction API listening on :${port}`);
});
