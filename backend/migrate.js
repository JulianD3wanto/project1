require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool } = require('./db');

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      display_name VARCHAR(100) NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'manager', 'operator', 'viewer')),
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      last_login TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS "session" (
      "sid" varchar NOT NULL COLLATE "default",
      "sess" json NOT NULL,
      "expire" timestamp(6) NOT NULL,
      CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
    );
    CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");
  `);

  const users = [
    ['admin', 'admin123', 'System Administrator', 'admin'],
    ['manager', 'manager123', 'Julian Dewanto', 'manager'],
    ['operator', 'operator123', 'Mining Control Operator', 'operator'],
    ['viewer', 'viewer123', 'Executive Viewer', 'viewer']
  ];
  for (const [username, password, displayName, role] of users) {
    const hash = await bcrypt.hash(password, 12);
    await pool.query(`
      INSERT INTO users (username, password_hash, display_name, role)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (username) DO UPDATE SET display_name = EXCLUDED.display_name, role = EXCLUDED.role
    `, [username, hash, displayName, role]);
  }
  console.log('Migration complete. Users seeded:', users.map((user) => user[0]).join(', '));
}

migrate().catch((error) => { console.error('Migration failed:', error.message); process.exitCode = 1; }).finally(() => pool.end());
