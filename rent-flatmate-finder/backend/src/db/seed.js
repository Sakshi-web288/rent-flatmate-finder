require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./index');

const email = 'admin@rentflat.local';
const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);

if (!existing) {
  const hash = bcrypt.hashSync('Admin@12345', 10);
  db.prepare(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
  ).run('Platform Admin', email, hash, 'admin');
  console.log(`Seeded admin user -> email: ${email} password: Admin@12345`);
} else {
  console.log('Admin user already exists, skipping seed.');
}
