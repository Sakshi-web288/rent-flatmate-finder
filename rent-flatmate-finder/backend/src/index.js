require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

const authRoutes = require('./routes/auth');
const listingsRoutes = require('./routes/listings');
const interestsRoutes = require('./routes/interests');
const chatRoutes = require('./routes/chat');
const adminRoutes = require('./routes/admin');
const { registerChatHandlers } = require('./sockets/chat');

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRoutes);
app.use('/api', listingsRoutes);
app.use('/api', interestsRoutes);
app.use('/api', chatRoutes);
app.use('/api', adminRoutes);

// Central error handler as a safety net for unexpected failures.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CLIENT_URL || '*' },
});
registerChatHandlers(io);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Rent & Flatmate Finder API listening on port ${PORT}`);
});
