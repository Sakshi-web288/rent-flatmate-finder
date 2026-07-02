const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { computeCompatibility } = require('../services/llmService');

const router = express.Router();

// ---- Tenant profile ----

router.put('/tenant-profile', requireAuth, requireRole('tenant'), (req, res) => {
  const { preferred_location, budget_min, budget_max, move_in_date, notes } = req.body;
  if (!preferred_location || budget_min == null || budget_max == null) {
    return res.status(400).json({ error: 'preferred_location, budget_min, budget_max are required' });
  }
  if (Number(budget_min) > Number(budget_max)) {
    return res.status(400).json({ error: 'budget_min cannot exceed budget_max' });
  }

  const existing = db.prepare('SELECT id FROM tenant_profiles WHERE user_id = ?').get(req.user.id);
  if (existing) {
    db.prepare(
      `UPDATE tenant_profiles SET preferred_location=?, budget_min=?, budget_max=?, move_in_date=?, notes=?, updated_at=datetime('now') WHERE user_id=?`
    ).run(preferred_location, budget_min, budget_max, move_in_date || null, notes || null, req.user.id);
  } else {
    db.prepare(
      `INSERT INTO tenant_profiles (user_id, preferred_location, budget_min, budget_max, move_in_date, notes) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(req.user.id, preferred_location, budget_min, budget_max, move_in_date || null, notes || null);
  }

  const profile = db.prepare('SELECT * FROM tenant_profiles WHERE user_id = ?').get(req.user.id);
  res.json(profile);
});

router.get('/tenant-profile/me', requireAuth, requireRole('tenant'), (req, res) => {
  const profile = db.prepare('SELECT * FROM tenant_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'No profile yet' });
  res.json(profile);
});

// ---- Listings (owner creates/manages) ----

router.post('/listings', requireAuth, requireRole('owner'), (req, res) => {
  const { location, rent, available_from, room_type, furnishing_status, description, photo_urls } = req.body;
  if (!location || !rent || !available_from || !room_type || !furnishing_status) {
    return res.status(400).json({ error: 'location, rent, available_from, room_type, furnishing_status are required' });
  }

  const result = db
    .prepare(
      `INSERT INTO listings (owner_id, location, rent, available_from, room_type, furnishing_status, description, photo_urls)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      location,
      rent,
      available_from,
      room_type,
      furnishing_status,
      description || null,
      JSON.stringify(photo_urls || [])
    );

  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(listing);
});

router.get('/listings/mine', requireAuth, requireRole('owner'), (req, res) => {
  const rows = db.prepare('SELECT * FROM listings WHERE owner_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json(rows);
});

router.patch('/listings/:id/fill', requireAuth, requireRole('owner'), (req, res) => {
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found' });
  if (listing.owner_id !== req.user.id) return res.status(403).json({ error: 'Not your listing' });

  db.prepare('UPDATE listings SET is_filled = 1 WHERE id = ?').run(listing.id);
  res.json({ ...listing, is_filled: 1 });
});

// ---- Browse + AI compatibility ranking (tenant) ----

router.get('/listings', requireAuth, requireRole('tenant'), async (req, res) => {
  const { location, min_rent, max_rent } = req.query;

  const profile = db.prepare('SELECT * FROM tenant_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) {
    return res.status(400).json({ error: 'Create your tenant profile first so we can rank listings for you' });
  }

  let query = 'SELECT * FROM listings WHERE is_filled = 0';
  const params = [];
  if (location) {
    query += ' AND location LIKE ?';
    params.push(`%${location}%`);
  }
  if (min_rent) {
    query += ' AND rent >= ?';
    params.push(Number(min_rent));
  }
  if (max_rent) {
    query += ' AND rent <= ?';
    params.push(Number(max_rent));
  }

  const listings = db.prepare(query).all(...params);

  // For each listing, use a cached score if we have one; otherwise compute
  // once via the LLM (or fallback) and persist it, per the "not recomputed
  // on every request" requirement.
  const ranked = [];
  for (const listing of listings) {
    let scoreRow = db
      .prepare('SELECT * FROM compatibility_scores WHERE tenant_id = ? AND listing_id = ?')
      .get(req.user.id, listing.id);

    if (!scoreRow) {
      const result = await computeCompatibility(profile, listing);
      db.prepare(
        `INSERT INTO compatibility_scores (tenant_id, listing_id, score, explanation, source) VALUES (?, ?, ?, ?, ?)`
      ).run(req.user.id, listing.id, result.score, result.explanation, result.source);
      scoreRow = { score: result.score, explanation: result.explanation, source: result.source };
    }

    ranked.push({
      ...listing,
      photo_urls: JSON.parse(listing.photo_urls || '[]'),
      compatibility: {
        score: scoreRow.score,
        explanation: scoreRow.explanation,
        source: scoreRow.source,
      },
    });
  }

  ranked.sort((a, b) => b.compatibility.score - a.compatibility.score);
  res.json(ranked);
});

module.exports = router;
