const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

router.get('/admin/users', (req, res) => {
  const rows = db.prepare('SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC').all();
  res.json(rows);
});

router.delete('/admin/users/:id', (req, res) => {
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.status(204).end();
});

router.get('/admin/listings', (req, res) => {
  const rows = db.prepare('SELECT * FROM listings ORDER BY created_at DESC').all();
  res.json(rows);
});

router.delete('/admin/listings/:id', (req, res) => {
  db.prepare('DELETE FROM listings WHERE id = ?').run(req.params.id);
  res.status(204).end();
});

router.get('/admin/activity', (req, res) => {
  const stats = {
    total_users: db.prepare('SELECT COUNT(*) c FROM users').get().c,
    total_tenants: db.prepare("SELECT COUNT(*) c FROM users WHERE role='tenant'").get().c,
    total_owners: db.prepare("SELECT COUNT(*) c FROM users WHERE role='owner'").get().c,
    total_listings: db.prepare('SELECT COUNT(*) c FROM listings').get().c,
    open_listings: db.prepare('SELECT COUNT(*) c FROM listings WHERE is_filled = 0').get().c,
    total_interests: db.prepare('SELECT COUNT(*) c FROM interests').get().c,
    accepted_interests: db.prepare("SELECT COUNT(*) c FROM interests WHERE status='accepted'").get().c,
    total_messages: db.prepare('SELECT COUNT(*) c FROM messages').get().c,
    avg_compatibility_score: db.prepare('SELECT AVG(score) a FROM compatibility_scores').get().a,
    llm_scored: db.prepare("SELECT COUNT(*) c FROM compatibility_scores WHERE source='llm'").get().c,
    rule_based_scored: db.prepare("SELECT COUNT(*) c FROM compatibility_scores WHERE source='rule_based'").get().c,
  };
  res.json(stats);
});

module.exports = router;
