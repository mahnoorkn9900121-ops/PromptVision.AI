import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { db, logSystemEvent } from './db.ts';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: 'user' | 'admin';
  status: string;
  emailVerified: boolean;
  displayName: string;
  avatarUrl: string;
  plan: 'free' | 'starter' | 'pro' | 'business';
  creditsRemaining: number;
  totalCredits: number;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  sessionTokenHash?: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: string, userAgent?: string): { token: string; expiresAt: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = Date.now();
  const expiresAt = now + 7 * 24 * 60 * 60 * 1000; // 7 days
  const id = `ses-${now}-${crypto.randomBytes(4).toString('hex')}`;

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, user_agent, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, userId, tokenHash, userAgent || null, expiresAt, now);

  return { token, expiresAt };
}

export function getUserBySessionToken(rawToken: string): AuthenticatedUser | null {
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT
        u.id, u.email, u.role_id, u.status, u.email_verified,
        p.display_name, p.avatar_url,
        s.expires_at,
        sub.plan_code, sub.monthly_credit_quota,
        ca.balance
       FROM sessions s
       JOIN users u ON s.user_id = u.id
       LEFT JOIN user_profiles p ON u.id = p.user_id
       LEFT JOIN subscriptions sub ON u.id = sub.user_id
       LEFT JOIN credit_accounts ca ON u.id = ca.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as any;

  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    return null;
  }
  if (row.status === 'deleted') return null;

  return {
    id: row.id,
    email: row.email,
    role: row.role_id === 'admin' ? 'admin' : 'user',
    status: row.status,
    emailVerified: Boolean(row.email_verified),
    displayName: row.display_name || row.email.split('@')[0],
    avatarUrl: row.avatar_url || '',
    plan: row.plan_code || 'free',
    creditsRemaining: row.balance ?? 0,
    totalCredits: row.monthly_credit_quota ?? 15,
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const user = getUserBySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or invalid', code: 'INVALID_SESSION' });
    return;
  }

  if (user.status === 'suspended') {
    res.status(403).json({ error: 'Account has been suspended by an administrator', code: 'ACCOUNT_SUSPENDED' });
    return;
  }

  req.user = user;
  req.sessionTokenHash = hashToken(token);
  next();
}

export function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const user = getUserBySessionToken(token);
    if (user && user.status !== 'suspended') {
      req.user = user;
      req.sessionTokenHash = hashToken(token);
    }
  }
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
    return;
  }
  if (req.user.role !== 'admin') {
    logSystemEvent('security', 'auth', `Unauthorized admin route access attempt by ${req.user.email}`, {
      path: req.path,
      userId: req.user.id,
    });
    res.status(403).json({ error: 'Administrator privileges required', code: 'FORBIDDEN' });
    return;
  }
  next();
}

export function hasAdminUser(): boolean {
  const row = db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE role_id = 'admin' AND status = 'active'`).get() as any;
  return Number(row?.cnt || 0) > 0;
}
