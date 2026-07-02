const jwt = require('jsonwebtoken');
const db = require('../db');

function getInterestIfParticipant(interestId, userId) {
  const interest = db
    .prepare(`SELECT i.*, l.owner_id, l.location FROM interests i JOIN listings l ON l.id = i.listing_id WHERE i.id = ?`)
    .get(interestId);
  if (!interest) return null;
  if (interest.status !== 'accepted') return null;
  if (interest.tenant_id !== userId && interest.owner_id !== userId) return null;
  return interest;
}

function registerChatHandlers(io) {
  // Auth handshake: client passes JWT in the connection query/auth payload.
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) return next(new Error('Missing auth token'));
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = payload;
      next();
    } catch (err) {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('chat:join', ({ interestId }, ack) => {
      const interest = getInterestIfParticipant(interestId, socket.user.id);
      if (!interest) return ack?.({ error: 'Not authorized to join this thread' });
      socket.join(`thread:${interestId}`);
      ack?.({ ok: true });
    });

    socket.on('chat:message', ({ interestId, body }, ack) => {
      const interest = getInterestIfParticipant(interestId, socket.user.id);
      if (!interest) return ack?.({ error: 'Not authorized to message in this thread' });
      if (!body || !body.trim()) return ack?.({ error: 'Message body is required' });

      const result = db
        .prepare('INSERT INTO messages (interest_id, sender_id, body) VALUES (?, ?, ?)')
        .run(interestId, socket.user.id, body.trim());

      const message = db.prepare('SELECT * FROM messages WHERE id = ?').get(result.lastInsertRowid);

      io.to(`thread:${interestId}`).emit('chat:message', message);
      ack?.({ ok: true, message });
    });

    socket.on('disconnect', () => {
      // No-op: rooms are cleaned up automatically by socket.io.
    });
  });
}

module.exports = { registerChatHandlers };
