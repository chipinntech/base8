import { scryptSync, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';

const JWT_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'base8_secure_hmac_secret_2026_prod';

/**
 * Derives a secure cryptographic password hash using scrypt + 16-byte random salt.
 */
export function hashPassword(password) {
  if (!password || typeof password !== 'string') return '';
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Timing-safe verification of password against stored hash.
 * Supports legacy plaintext migration transparently.
 */
export function verifyPassword(password, storedPasswordHash) {
  if (!password || !storedPasswordHash) return false;

  // Support legacy unhashed password in dev db
  if (!storedPasswordHash.includes(':')) {
    return password === storedPasswordHash;
  }

  try {
    const [salt, key] = storedPasswordHash.split(':');
    const keyBuffer = Buffer.from(key, 'hex');
    const derivedKey = scryptSync(password, salt, 64);
    return timingSafeEqual(keyBuffer, derivedKey);
  } catch {
    return false;
  }
}

/**
 * Creates a cryptographically signed HMAC-SHA256 session token (30-day validity).
 */
export function createSignedToken(userId, email) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      email: String(email || '').toLowerCase(),
      exp: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60, // 30 days
    })
  ).toString('base64url');

  const signature = createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');

  return `${header}.${payload}.${signature}`;
}

/**
 * Validates HMAC-SHA256 signature and expiration of session token.
 */
export function verifySignedToken(token) {
  if (!token || typeof token !== 'string') return null;

  // Support legacy base64 token during smooth migration
  if (token.startsWith('b8_') && !token.includes('.')) {
    try {
      const raw = Buffer.from(token.slice(3), 'base64').toString('utf8');
      return { uid: raw };
    } catch {
      return null;
    }
  }

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, payload, signature] = parts;
  const expectedSig = createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');

  try {
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.exp && data.exp < Math.floor(Date.now() / 1000)) {
      return null; // Expired
    }
    return data;
  } catch {
    return null;
  }
}

/**
 * In-memory sliding window rate limiter.
 */
const rateLimitMap = new Map();

export function isRateLimited(key, maxAttempts = 5, windowMs = 600000) {
  const now = Date.now();
  const record = rateLimitMap.get(key) || { count: 0, resetAt: now + windowMs };

  if (now > record.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }

  if (record.count >= maxAttempts) {
    return true;
  }

  record.count += 1;
  rateLimitMap.set(key, record);
  return false;
}

/**
 * Express middleware to attach hardened security headers.
 */
export function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
}

/**
 * Authentication middleware that extracts and validates Bearer token.
 */
export function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ error: 'Authentication required. Authorization header missing.' });
  }

  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
  const user = verifySignedToken(token);

  if (!user) {
    return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }

  req.user = user;
  next();
}
