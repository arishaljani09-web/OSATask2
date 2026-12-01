const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = 3000;
const SECRET = 'toka_fitness_secret_key_2026';

// Connect to SQLite database (creates toka_fitness.db automatically)
const db = new DatabaseSync(path.join(__dirname, 'toka_fitness.db'));
console.log('Connected to SQLite database: toka_fitness.db');

// Create the required tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS user_plans (
    plan_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan_type TEXT NOT NULL,
    title TEXT NOT NULL,
    details TEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

// Built-in password hashing
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, key] = storedHash.split(':');
  const hashBuffer = crypto.scryptSync(password, salt, 64);
  const keyBuffer = Buffer.from(key, 'hex');
  return crypto.timingSafeEqual(hashBuffer, keyBuffer);
}

// Built-in session token generator & verifier
function createToken(payload) {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 2 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  if (sig !== expectedSig) return null;
  const payload = JSON.parse(Buffer.from(data, 'base64url').toString());
  if (Date.now() > payload.exp) return null;
  return payload;
}

// Helper to read JSON request bodies
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

// Helper to send JSON responses
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

const mimeTypes = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = http.createServer(async (req, res) => {
  const urlPath = req.url.split('?')[0];

  // 1. REGISTER ROUTE
  if (req.method === 'POST' && urlPath === '/api/signup') {
    try {
      const { name, email, password } = await readJsonBody(req);

      if (!name || !email || !password || password.length < 8) {
        return sendJson(res, 400, {
          error: 'All fields are required and password must be at least 8 characters.',
        });
      }

      const passwordHash = hashPassword(password);
      const insert = db.prepare(
        'INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)'
      );
      insert.run(name.trim(), email.trim().toLowerCase(), passwordHash);

      return sendJson(res, 201, {
        message: 'Registration successful! Your details are saved. Please log in now.',
      });
    } catch (err) {
      if (err.message && err.message.includes('UNIQUE constraint failed')) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }
      return sendJson(res, 500, { error: 'Database error while registering.' });
    }
  }

  // 2. LOGIN ROUTE
  if (req.method === 'POST' && urlPath === '/api/login') {
    try {
      const { email, password } = await readJsonBody(req);

      if (!email || !password) {
        return sendJson(res, 400, { error: 'Email and password are required.' });
      }

      const select = db.prepare('SELECT * FROM users WHERE email = ?');
      const user = select.get(email.trim().toLowerCase());

      if (!user || !verifyPassword(password, user.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }

      const token = createToken({ id: user.id, name: user.full_name, email: user.email });

      return sendJson(res, 200, {
        message: 'Login successful! Redirecting to dashboard...',
        token,
        user: { name: user.full_name, email: user.email },
      });
    } catch (err) {
      return sendJson(res, 500, { error: 'Database error during login.' });
    }
  }

  // 3. VERIFY DASHBOARD ACCESS ROUTE
  if (req.method === 'GET' && urlPath === '/api/verify') {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return sendJson(res, 401, { error: 'Access denied. No token provided.' });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return sendJson(res, 403, { error: 'Invalid or expired session.' });
    }

    return sendJson(res, 200, { valid: true, user: decoded });
  }

  // 4. SAVE CUSTOM PLAN ROUTE (Moved inside createServer)
  if (req.method === 'POST' && urlPath === '/api/plans') {
    try {
      const token = (req.headers['authorization'] || '').split(' ')[1];
      const user = verifyToken(token);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });

      const { planType, title, details } = await readJsonBody(req);
      if (!planType || !title || !details) {
        return sendJson(res, 400, { error: 'Plan type, title, and details are required.' });
      }

      const stmt = db.prepare(
        'INSERT INTO user_plans (user_id, plan_type, title, details) VALUES (?, ?, ?, ?)'
      );
      stmt.run(user.id, planType, title.trim(), details.trim());
      return sendJson(res, 201, { message: 'Custom plan saved successfully!' });
    } catch (err) {
      return sendJson(res, 500, { error: 'Database error while saving plan.' });
    }
  }

  // 5. SERVE STATIC HTML / CSS / JS FILES
  if (req.method === 'GET') {
    const safePath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const filePath = path.join(__dirname, safePath);

    if (!filePath.startsWith(__dirname)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        return res.end('404 Not Found');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      res.end(content);
    });
    return;
  }

  res.writeHead(405);
  res.end('Method Not Allowed');
});

server.listen(PORT, () => {
  console.log(`ToKa Fitness running at http://localhost:${PORT}`);
});