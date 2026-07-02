const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  notifyOwnerHighMatchInterest,
  notifyOwnerNewInterest,
  notifyTenantInterestDecision,
} = require('../services/emailService');

const router = express.Router();
const HIGH_MATCH_THRESHOLD = Number(process.env.HIGH_MATCH_THRESHOLD || 80);

// Tenant sends interest in a listing
router.post('/interests', requireAuth, requireRole('tenant'), async (req, res) => {
  const { listing_id } = req.body;
  if (!listing_id) return res.status(400).json({ error: 'listing_id is required' });

  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(listing_id);
  if (!listing) return res.status(404).json({ error: 'Listing not found' });
  if (listing.is_filled) return res.status(400).json({ error: 'Listing already filled' });

  const existing = db.prepare('SELECT * FROM interests WHERE tenant_id = ? AND listing_id = ?').get(req.user.id, listing_id);
  if (existing) return res.status(409).json({ error: 'Interest already sent for this listing' });

  const result = db
    .prepare('INSERT INTO interests (tenant_id, listing_id) VALUES (?, ?)')
    .run(req.user.id, listing_id);

  const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(listing.owner_id);
  const scoreRow = db
    .prepare('SELECT * FROM compatibility_scores WHERE tenant_id = ? AND listing_id = ?')
    .get(req.user.id, listing_id);
  const score = scoreRow ? scoreRow.score : null;

  // Notification flow: high-match interests get an "urgent" email variant.
  if (score !== null && score > HIGH_MATCH_THRESHOLD) {
    await notifyOwnerHighMatchInterest({
      ownerEmail: owner.email,
      tenantName: req.user.name,
      listingLocation: listing.location,
      score,
    });
  } else {
    await notifyOwnerNewInterest({
      ownerEmail: owner.email,
      tenantName: req.user.name,
      listingLocation: listing.location,
      score,
    });
  }

  const interest = db.prepare('SELECT * FROM interests WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(interest);
});

// Tenant: list my sent interests
router.get('/interests/mine', requireAuth, requireRole('tenant'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT i.*, l.location, l.rent, l.room_type FROM interests i
       JOIN listings l ON l.id = i.listing_id
       WHERE i.tenant_id = ? ORDER BY i.created_at DESC`
    )
    .all(req.user.id);
  res.json(rows);
});

// Owner: list interests received on their listings
router.get('/interests/received', requireAuth, requireRole('owner'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT i.*, l.location, l.rent, u.name AS tenant_name, u.email AS tenant_email,
              cs.score, cs.explanation
       FROM interests i
       JOIN listings l ON l.id = i.listing_id
       JOIN users u ON u.id = i.tenant_id
       LEFT JOIN compatibility_scores cs ON cs.tenant_id = i.tenant_id AND cs.listing_id = i.listing_id
       WHERE l.owner_id = ? ORDER BY i.created_at DESC`
    )
    .all(req.user.id);
  res.json(rows);
});

// Owner accepts/declines an interest
router.patch('/interests/:id', requireAuth, requireRole('owner'), async (req, res) => {
  const { decision } = req.body; // 'accepted' | 'declined'
  if (!['accepted', 'declined'].includes(decision)) {
    return res.status(400).json({ error: "decision must be 'accepted' or 'declined'" });
  }

  const interest = db
    .prepare(
      `SELECT i.*, l.owner_id, l.location FROM interests i JOIN listings l ON l.id = i.listing_id WHERE i.id = ?`
    )
    .get(req.params.id);
  if (!interest) return res.status(404).json({ error: 'Interest not found' });
  if (interest.owner_id !== req.user.id) return res.status(403).json({ error: 'Not your listing' });

  db.prepare(`UPDATE interests SET status = ?, responded_at = datetime('now') WHERE id = ?`).run(decision, interest.id);

  const tenant = db.prepare('SELECT * FROM users WHERE id = ?').get(interest.tenant_id);
  await notifyTenantInterestDecision({
    tenantEmail: tenant.email,
    listingLocation: interest.location,
    decision,
  });

  const updated = db.prepare('SELECT * FROM interests WHERE id = ?').get(interest.id);
  res.json(updated);
});

module.exports = router;
