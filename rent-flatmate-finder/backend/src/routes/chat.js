const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function assertParticipant(interest, userId) {
  return interest.tenant_id === userId || interest.owner_id === userId;
}

// List chat-eligible threads (accepted interests) for the logged-in user
router.get('/chat/threads', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT i.id AS interest_id, i.status, l.location, l.rent,
              u_tenant.id AS tenant_id, u_tenant.name AS tenant_name,
              l.owner_id, u_owner.name AS owner_name
       FROM interests i
       JOIN listings l ON l.id = i.listing_id
       JOIN users u_tenant ON u_tenant.id = i.tenant_id
       JOIN users u_owner ON u_owner.id = l.owner_id
       WHERE i.status = 'accepted' AND (i.tenant_id = ? OR l.owner_id = ?)
       ORDER BY i.responded_at DESC`
    )
    .all(req.user.id, req.user.id);
  res.json(rows);
});

// Fetch message history for a thread (interest id)
router.get('/chat/threads/:interestId/messages', requireAuth, (req, res) => {
  const interest = db
    .prepare(
      `SELECT i.*, l.owner_id FROM interests i JOIN listings l ON l.id = i.listing_id WHERE i.id = ?`
    )
    .get(req.params.interestId);

  if (!interest) return res.status(404).json({ error: 'Thread not found' });
  if (interest.status !== 'accepted') return res.status(403).json({ error: 'Chat is only available after interest is accepted' });
  if (!assertParticipant(interest, req.user.id)) return res.status(403).json({ error: 'Not part of this conversation' });

  const messages = db
    .prepare('SELECT * FROM messages WHERE interest_id = ? ORDER BY created_at ASC')
    .all(req.params.interestId);
  res.json(messages);
});

module.exports = router;
