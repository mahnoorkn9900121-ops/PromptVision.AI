import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { db, initDatabase, logSystemEvent, logAdminAudit } from './server/db.ts';
import {
  AuthenticatedRequest,
  hashPassword,
  verifyPassword,
  createSession,
  requireAuth,
  requireAdmin,
  hasAdminUser,
} from './server/auth.ts';
import {
  validateAndDecodeImage,
  fetchSafeExternalImage,
  storePrivateImage,
  resolvePrivateImagePath,
} from './server/storage.ts';
import { createRateLimiter } from './server/rateLimiter.ts';
import {
  analyzeImageWithGemini,
  refinePromptWithGemini,
  compareImagesWithGemini,
  ProviderNotConfiguredError,
  UpstreamProviderError,
} from './server/geminiService.ts';
import { processBatchJobInBackground } from './server/batchQueue.ts';

dotenv.config();
initDatabase();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '35mb' }));
app.use(express.urlencoded({ limit: '35mb', extended: true }));

// Rate Limiters
const authLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25, keyPrefix: 'auth' });
const aiLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: 'ai' });

// API Usage Middleware
app.use('/api', (req: AuthenticatedRequest, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    try {
      const duration = Date.now() - start;
      db.prepare(
        `INSERT INTO api_usage (id, user_id, endpoint, method, model_code, status_code, duration_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `api-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        req.user?.id || null,
        req.path,
        req.method,
        null,
        res.statusCode,
        duration,
        Date.now()
      );
    } catch {
      // do not block response
    }
  });
  next();
});

function getProviderConnectionStatus() {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const hasGemini = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  const hasStripe = Boolean(stripeKey);
  const smtpHost = process.env.SMTP_HOST?.trim();
  const hasSmtp = Boolean(smtpHost);

  return {
    gemini: {
      configured: hasGemini,
      status: hasGemini ? 'connected' : 'unconfigured',
      envVar: 'GEMINI_API_KEY',
      message: hasGemini
        ? 'Gemini Vision engine is connected and active.'
        : 'GEMINI_API_KEY is not set. Add it in Settings > Secrets to run live image reverse engineering.',
    },
    payments: {
      configured: hasStripe,
      status: hasStripe ? 'connected' : 'unconfigured',
      envVar: 'STRIPE_SECRET_KEY',
      message: hasStripe
        ? 'Stripe checkout configured.'
        : 'Payment provider not configured (STRIPE_SECRET_KEY unset). Plan upgrades require verified payment configuration.',
    },
    email: {
      configured: hasSmtp,
      status: hasSmtp ? 'connected' : 'unconfigured',
      envVar: 'SMTP_HOST',
      message: hasSmtp
        ? 'SMTP email delivery configured.'
        : 'SMTP not configured; verification & password reset tokens operate in local preview mode.',
    },
  };
}

// ==========================================
// 1. HEALTH & PROVIDER STATUS
// ==========================================
app.get('/api/health', (_req: Request, res: Response) => {
  const providers = getProviderConnectionStatus();
  res.json({
    status: 'ok',
    database: 'sqlite_connected',
    providers,
    timestamp: Date.now(),
  });
});

app.get('/api/providers/status', (_req: Request, res: Response) => {
  const models = db.prepare(`SELECT id, model_code, display_name, capability, is_enabled, is_primary, is_fallback, avg_latency_ms FROM ai_models`).all();
  res.json({
    providers: getProviderConnectionStatus(),
    models,
  });
});

// ==========================================
// 2. AUTHENTICATION & ACCOUNT MANAGEMENT
// ==========================================
app.get('/api/auth/admin-bootstrap-status', (_req: Request, res: Response) => {
  res.json({
    hasAdmin: hasAdminUser(),
    passcodeConfigured: Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim()),
  });
});

app.post('/api/auth/signup', authLimiter, (req: Request, res: Response): void => {
  try {
    const { email, password, name } = req.body;
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email address is required.', code: 'VALIDATION_ERROR' });
      return;
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.', code: 'VALIDATION_ERROR' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.', code: 'EMAIL_EXISTS' });
      return;
    }

    const now = Date.now();
    const userId = `usr-${now}-${crypto.randomBytes(4).toString('hex')}`;
    const passwordHash = hashPassword(password);
    const verificationToken = crypto.randomBytes(16).toString('hex');
    const displayName = (name && String(name).trim()) || normalizedEmail.split('@')[0];

    db.prepare(
      `INSERT INTO users (id, email, password_hash, role_id, status, email_verified, verification_token, created_at, updated_at)
       VALUES (?, ?, ?, 'user', 'active', 0, ?, ?, ?)`
    ).run(userId, normalizedEmail, passwordHash, verificationToken, now, now);

    db.prepare(
      `INSERT INTO user_profiles (user_id, display_name, avatar_url, updated_at) VALUES (?, ?, '', ?)`
    ).run(userId, displayName, now);

    db.prepare(
      `INSERT INTO credit_accounts (user_id, balance, lifetime_allocated, lifetime_used, updated_at) VALUES (?, 15, 15, 0, ?)`
    ).run(userId, now);

    db.prepare(
      `INSERT INTO credit_transactions (id, user_id, delta, balance_after, reason, created_at) VALUES (?, ?, 15, 15, 'Initial Free Explorer Allocation', ?)`
    ).run(`ctx-${now}-${crypto.randomBytes(3).toString('hex')}`, userId, now);

    const periodEnd = now + 30 * 24 * 60 * 60 * 1000;
    db.prepare(
      `INSERT INTO subscriptions (id, user_id, plan_code, status, monthly_credit_quota, current_period_start, current_period_end, updated_at)
       VALUES (?, ?, 'free', 'active', 15, ?, ?, ?)`
    ).run(`sub-${now}-${crypto.randomBytes(3).toString('hex')}`, userId, now, periodEnd, now);

    db.prepare(
      `INSERT INTO notifications (id, user_id, title, body, type, is_read, created_at)
       VALUES (?, ?, ?, ?, 'info', 0, ?)`
    ).run(
      `ntf-${now}-${crypto.randomBytes(3).toString('hex')}`,
      userId,
      'Welcome to PromptVision AI',
      'Your account starts with 15 free reverse-engineering credits. Verify your email in Account Settings anytime.',
      now
    );

    const { token } = createSession(userId, req.headers['user-agent']);
    logSystemEvent('info', 'auth', `New user registered: ${normalizedEmail}`);

    res.status(201).json({
      token,
      verificationPreviewCode: !process.env.SMTP_HOST ? verificationToken : undefined,
      user: {
        id: userId,
        email: normalizedEmail,
        role: 'user',
        displayName,
        avatarUrl: '',
        emailVerified: false,
        plan: 'free',
        creditsRemaining: 15,
        totalCredits: 15,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Sign up failed' });
  }
});

app.post('/api/auth/login', authLimiter, (req: Request, res: Response): void => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.', code: 'VALIDATION_ERROR' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const row = db
      .prepare(
        `SELECT u.*, p.display_name, p.avatar_url, sub.plan_code, sub.monthly_credit_quota, ca.balance
         FROM users u
         LEFT JOIN user_profiles p ON u.id = p.user_id
         LEFT JOIN subscriptions sub ON u.id = sub.user_id
         LEFT JOIN credit_accounts ca ON u.id = ca.user_id
         WHERE u.email = ?`
      )
      .get(normalizedEmail) as any;

    if (!row || row.status === 'deleted' || !verifyPassword(String(password), row.password_hash)) {
      logSystemEvent('security', 'auth', `Failed login attempt for ${normalizedEmail}`);
      res.status(401).json({ error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
      return;
    }

    if (row.status === 'suspended') {
      res.status(403).json({ error: 'This account has been suspended.', code: 'ACCOUNT_SUSPENDED' });
      return;
    }

    const { token } = createSession(row.id, req.headers['user-agent']);
    logSystemEvent('info', 'auth', `User logged in: ${normalizedEmail}`);

    res.json({
      token,
      user: {
        id: row.id,
        email: row.email,
        role: row.role_id === 'admin' ? 'admin' : 'user',
        displayName: row.display_name || row.email.split('@')[0],
        avatarUrl: row.avatar_url || '',
        emailVerified: Boolean(row.email_verified),
        plan: row.plan_code || 'free',
        creditsRemaining: row.balance ?? 0,
        totalCredits: row.monthly_credit_quota ?? 15,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Login failed' });
  }
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.sessionTokenHash) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(req.sessionTokenHash);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const stats = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM image_analysis_results WHERE user_id = ?) as images_analyzed,
         (SELECT COUNT(*) FROM generated_prompts WHERE user_id = ?) as prompts_generated,
         (SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0) as unread_notifications`
    )
    .get(user.id, user.id, user.id) as any;

  const profile = db.prepare(`SELECT bio, preferred_language, preferred_model, retention_policy, updated_at FROM user_profiles WHERE user_id = ?`).get(user.id) as any;

  res.json({
    user: {
      ...user,
      imagesAnalyzed: Number(stats?.images_analyzed || 0),
      promptsGenerated: Number(stats?.prompts_generated || 0),
      unreadNotifications: Number(stats?.unread_notifications || 0),
      bio: profile?.bio || '',
      preferredLanguage: profile?.preferred_language || 'English',
      preferredModel: profile?.preferred_model || 'midjourney',
      retentionPolicy: profile?.retention_policy || 'user_controlled',
    },
  });
});

app.post('/api/auth/claim-admin', authLimiter, (req: Request, res: Response): void => {
  try {
    const { email, password, name, passcode } = req.body;
    const envPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
    const adminAlreadyExists = hasAdminUser();

    // If envPasscode is set, verify passcode via timing-safe comparison.
    // Otherwise, only allow claiming if zero admins exist yet (atomic one-time first-run bootstrap).
    if (envPasscode) {
      const provided = Buffer.from(String(passcode || ''));
      const expected = Buffer.from(envPasscode);
      if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
        res.status(403).json({ error: 'Invalid admin bootstrap passcode.', code: 'INVALID_PASSCODE' });
        return;
      }
    } else if (adminAlreadyExists) {
      res.status(403).json({
        error: 'An administrator account is already claimed. Set ADMIN_BOOTSTRAP_PASSCODE or ask an existing administrator to promote your account.',
        code: 'BOOTSTRAP_LOCKED',
      });
      return;
    }

    if (!email || !String(email).includes('@') || !password || String(password).length < 8) {
      res.status(400).json({ error: 'Valid email and password (min 8 chars) are required.', code: 'VALIDATION_ERROR' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const now = Date.now();
    const existing = db.prepare(`SELECT * FROM users WHERE email = ?`).get(normalizedEmail) as any;

    let userId: string;
    let displayName: string;

    if (existing) {
      if (!verifyPassword(String(password), existing.password_hash)) {
        res.status(401).json({ error: 'Invalid password for existing user.', code: 'INVALID_CREDENTIALS' });
        return;
      }
      userId = existing.id;
      db.prepare(`UPDATE users SET role_id = 'admin', updated_at = ? WHERE id = ?`).run(now, userId);
      const prof = db.prepare(`SELECT display_name FROM user_profiles WHERE user_id = ?`).get(userId) as any;
      displayName = prof?.display_name || normalizedEmail.split('@')[0];
    } else {
      userId = `usr-${now}-${crypto.randomBytes(4).toString('hex')}`;
      displayName = (name && String(name).trim()) || normalizedEmail.split('@')[0];
      db.prepare(
        `INSERT INTO users (id, email, password_hash, role_id, status, email_verified, created_at, updated_at)
         VALUES (?, ?, ?, 'admin', 'active', 1, ?, ?)`
      ).run(userId, normalizedEmail, hashPassword(String(password)), now, now);

      db.prepare(`INSERT INTO user_profiles (user_id, display_name, avatar_url, updated_at) VALUES (?, ?, '', ?)`).run(
        userId,
        displayName,
        now
      );
      db.prepare(`INSERT INTO credit_accounts (user_id, balance, lifetime_allocated, lifetime_used, updated_at) VALUES (?, 500, 500, 0, ?)`).run(
        userId,
        now
      );
      db.prepare(
        `INSERT INTO subscriptions (id, user_id, plan_code, status, monthly_credit_quota, current_period_start, current_period_end, updated_at)
         VALUES (?, ?, 'business', 'active', 500, ?, ?, ?)`
      ).run(`sub-${now}`, userId, now, now + 30 * 24 * 60 * 60 * 1000, now);
    }

    logAdminAudit(userId, 'ADMIN_BOOTSTRAP_CLAIMED', 'user', userId, { email: normalizedEmail });
    logSystemEvent('security', 'auth', `Administrator account claimed by ${normalizedEmail}`);

    const { token } = createSession(userId, req.headers['user-agent']);
    const meRow = db.prepare(`SELECT ca.balance, sub.plan_code, sub.monthly_credit_quota FROM users u LEFT JOIN credit_accounts ca ON u.id = ca.user_id LEFT JOIN subscriptions sub ON u.id = sub.user_id WHERE u.id = ?`).get(userId) as any;

    res.json({
      token,
      user: {
        id: userId,
        email: normalizedEmail,
        role: 'admin',
        displayName,
        avatarUrl: '',
        emailVerified: true,
        plan: meRow?.plan_code || 'business',
        creditsRemaining: meRow?.balance ?? 500,
        totalCredits: meRow?.monthly_credit_quota ?? 500,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Admin bootstrap failed' });
  }
});

app.post('/api/auth/verify-email', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const { code } = req.body;
  const userRow = db.prepare(`SELECT verification_token FROM users WHERE id = ?`).get(req.user!.id) as any;
  if (!userRow || !userRow.verification_token || userRow.verification_token !== code) {
    res.status(400).json({ error: 'Invalid verification code.', code: 'INVALID_VERIFICATION_CODE' });
    return;
  }
  db.prepare(`UPDATE users SET email_verified = 1, verification_token = NULL, updated_at = ? WHERE id = ?`).run(Date.now(), req.user!.id);
  res.json({ ok: true, emailVerified: true });
});

app.post('/api/auth/forgot-password', authLimiter, (req: Request, res: Response): void => {
  const { email } = req.body;
  if (!email) {
    res.status(400).json({ error: 'Email is required.' });
    return;
  }
  const normalized = String(email).trim().toLowerCase();
  const user = db.prepare(`SELECT id FROM users WHERE email = ?`).get(normalized) as any;
  if (!user) {
    // Do not leak user existence in production semantics
    res.json({ ok: true, message: 'If an account matches that email, reset instructions were generated.' });
    return;
  }
  const resetToken = crypto.randomBytes(12).toString('hex');
  db.prepare(`UPDATE users SET reset_token = ?, reset_token_expires_at = ?, updated_at = ? WHERE id = ?`).run(
    resetToken,
    Date.now() + 30 * 60 * 1000,
    Date.now(),
    user.id
  );
  res.json({
    ok: true,
    message: 'Password reset code generated.',
    resetPreviewCode: !process.env.SMTP_HOST ? resetToken : undefined,
  });
});

app.post('/api/auth/reset-password', authLimiter, (req: Request, res: Response): void => {
  const { email, resetCode, newPassword } = req.body;
  if (!email || !resetCode || !newPassword || String(newPassword).length < 8) {
    res.status(400).json({ error: 'Valid email, reset code, and new password (min 8 chars) are required.' });
    return;
  }
  const user = db.prepare(`SELECT id, reset_token, reset_token_expires_at FROM users WHERE email = ?`).get(String(email).trim().toLowerCase()) as any;
  if (!user || !user.reset_token || user.reset_token !== resetCode || Number(user.reset_token_expires_at) < Date.now()) {
    res.status(400).json({ error: 'Reset code is invalid or expired.' });
    return;
  }
  db.prepare(`UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires_at = NULL, updated_at = ? WHERE id = ?`).run(
    hashPassword(String(newPassword)),
    Date.now(),
    user.id
  );
  res.json({ ok: true });
});

app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { displayName, bio, preferredLanguage, preferredModel, retentionPolicy } = req.body;
  const now = Date.now();
  db.prepare(
    `UPDATE user_profiles
     SET display_name = COALESCE(?, display_name),
         bio = COALESCE(?, bio),
         preferred_language = COALESCE(?, preferred_language),
         preferred_model = COALESCE(?, preferred_model),
         retention_policy = COALESCE(?, retention_policy),
         updated_at = ?
     WHERE user_id = ?`
  ).run(displayName || null, bio ?? null, preferredLanguage || null, preferredModel || null, retentionPolicy || null, now, req.user!.id);

  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword || String(newPassword).length < 8) {
    res.status(400).json({ error: 'Current password and new password (min 8 chars) required.' });
    return;
  }
  const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(req.user!.id) as any;
  if (!row || !verifyPassword(String(currentPassword), row.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  db.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
    hashPassword(String(newPassword)),
    Date.now(),
    req.user!.id
  );
  res.json({ ok: true });
});

app.delete('/api/auth/account', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  // Clean up private image files from disk
  const imgs = db.prepare(`SELECT storage_path FROM uploaded_images WHERE user_id = ?`).all(userId) as any[];
  for (const img of imgs) {
    try {
      const p = resolvePrivateImagePath(img.storage_path);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore missing files
    }
  }
  db.prepare(`DELETE FROM users WHERE id = ?`).run(userId);
  logSystemEvent('info', 'auth', `User account deleted permanently: ${req.user!.email}`);
  res.json({ ok: true });
});

// ==========================================
// 3. PRIVATE IMAGE UPLOAD & ACCESS
// ==========================================
app.post('/api/images/upload', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { imageData, imageUrl, filename } = req.body;
    const maxMbSetting = db.prepare(`SELECT value FROM platform_settings WHERE key = 'max_upload_size_mb'`).get() as any;
    const maxBytes = Number(maxMbSetting?.value || 25) * 1024 * 1024;

    let validated;
    if (imageUrl) {
      validated = await fetchSafeExternalImage(String(imageUrl));
    } else if (imageData) {
      validated = validateAndDecodeImage(String(imageData), maxBytes);
    } else {
      res.status(400).json({ error: 'Provide either imageData (base64) or imageUrl.', code: 'MISSING_IMAGE' });
      return;
    }

    const stored = storePrivateImage(req.user!.id, filename || 'reference.jpg', validated);
    res.status(201).json({
      imageId: stored.imageId,
      isDuplicate: stored.isDuplicate,
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
      dimensions: {
        width: validated.width,
        height: validated.height,
        aspectRatio: validated.aspectRatio,
      },
      privateUrl: `/api/images/${stored.imageId}`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Image validation failed', code: 'INVALID_IMAGE' });
  }
});

app.get('/api/images/:id', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  try {
    const row = db.prepare(`SELECT * FROM uploaded_images WHERE id = ?`).get(req.params.id) as any;
    if (!row) {
      res.status(404).json({ error: 'Image not found' });
      return;
    }
    if (row.user_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Access denied to private image' });
      return;
    }
    const filePath = resolvePrivateImagePath(row.storage_path);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Image file missing on disk' });
      return;
    }
    res.setHeader('Content-Type', row.mime_type);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(filePath);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/images/:id', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const row = db.prepare(`SELECT * FROM uploaded_images WHERE id = ?`).get(req.params.id) as any;
  if (!row) {
    res.status(404).json({ error: 'Image not found' });
    return;
  }
  if (row.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  try {
    const filePath = resolvePrivateImagePath(row.storage_path);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore
  }
  db.prepare(`DELETE FROM uploaded_images WHERE id = ?`).run(row.id);
  res.json({ ok: true });
});

// ==========================================
// 4. REAL AI IMAGE ANALYSIS, REFINEMENT & COMPARISON
// ==========================================
app.post('/api/analyze-image', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const userId = req.user!.id;
  const now = Date.now();

  try {
    const { image, imageUrl, imageId: existingImageId, imageName, options } = req.body;
    const costSetting = db.prepare(`SELECT value FROM platform_settings WHERE key = 'credit_cost_per_analysis'`).get() as any;
    const creditCost = Number(costSetting?.value || 1);

    const creditRow = db.prepare(`SELECT balance FROM credit_accounts WHERE user_id = ?`).get(userId) as any;
    if (!creditRow || creditRow.balance < creditCost) {
      res.status(402).json({
        error: `Insufficient credits (${creditRow?.balance ?? 0} remaining). Upgrade your plan or request admin credit allocation.`,
        code: 'INSUFFICIENT_CREDITS',
      });
      return;
    }

    // Resolve and validate image
    let storedImageRecord: any;
    let base64Data = '';
    let mimeType = 'image/jpeg';
    let dimensions = { width: 1024, height: 1024, aspectRatio: '1:1' };

    if (existingImageId) {
      storedImageRecord = db.prepare(`SELECT * FROM uploaded_images WHERE id = ? AND user_id = ?`).get(existingImageId, userId);
      if (!storedImageRecord) {
        res.status(404).json({ error: 'Referenced image not found' });
        return;
      }
      const p = resolvePrivateImagePath(storedImageRecord.storage_path);
      base64Data = fs.readFileSync(p).toString('base64');
      mimeType = storedImageRecord.mime_type;
      dimensions = {
        width: storedImageRecord.width || 1024,
        height: storedImageRecord.height || 1024,
        aspectRatio: storedImageRecord.aspect_ratio || '1:1',
      };
    } else {
      const validated = imageUrl
        ? await fetchSafeExternalImage(String(imageUrl))
        : image
        ? validateAndDecodeImage(String(image))
        : null;

      if (!validated) {
        res.status(400).json({ error: 'A valid image upload or URL is required.', code: 'MISSING_IMAGE' });
        return;
      }
      const stored = storePrivateImage(userId, imageName || 'uploaded_image.jpg', validated);
      storedImageRecord = stored.record;
      base64Data = validated.buffer.toString('base64');
      mimeType = validated.mimeType;
      dimensions = {
        width: validated.width || 1024,
        height: validated.height || 1024,
        aspectRatio: validated.aspectRatio || '1:1',
      };
    }

    const jobId = `job-${now}-${crypto.randomBytes(4).toString('hex')}`;
    db.prepare(
      `INSERT INTO image_analysis_jobs (id, user_id, image_id, provider_id, model_code, status, progress, options_json, created_at)
       VALUES (?, ?, ?, 'prov-gemini', 'gemini-4-hydrogen', 'processing', 25, ?, ?)`
    ).run(jobId, userId, storedImageRecord.id, JSON.stringify(options || {}), now);

    try {
      const { analysis, modelUsed, durationMs } = await analyzeImageWithGemini({
        base64Data,
        mimeType,
        imageName: storedImageRecord.original_filename,
        dimensions,
        options,
      });

      const finishedAt = Date.now();
      const resultId = `res-${finishedAt}-${crypto.randomBytes(4).toString('hex')}`;
      const promptId = `prm-${finishedAt}-${crypto.randomBytes(4).toString('hex')}`;
      const evalId = `evl-${finishedAt}-${crypto.randomBytes(4).toString('hex')}`;

      const fullResult = {
        id: resultId,
        promptId,
        imageId: storedImageRecord.id,
        timestamp: finishedAt,
        imageUrl: `/api/images/${storedImageRecord.id}`,
        modelUsed,
        durationMs,
        ...analysis,
      };

      db.prepare(
        `UPDATE image_analysis_jobs SET status = 'completed', progress = 100, model_code = ?, duration_ms = ?, completed_at = ? WHERE id = ?`
      ).run(modelUsed, durationMs, finishedAt, jobId);

      db.prepare(
        `INSERT INTO image_analysis_results (id, job_id, user_id, image_id, category, dimensions_json, ocr_confidence, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        resultId,
        jobId,
        userId,
        storedImageRecord.id,
        analysis.subject?.category || 'General',
        JSON.stringify(fullResult),
        analysis.ocr?.confidenceScore || 0,
        finishedAt
      );

      db.prepare(
        `INSERT INTO generated_prompts (id, result_id, user_id, target_model, prompts_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(promptId, resultId, userId, options?.targetModel || 'universal', JSON.stringify(analysis.prompts), finishedAt);

      db.prepare(
        `INSERT INTO prompt_versions (id, prompt_id, user_id, version_number, label, prompt_text, created_at)
         VALUES (?, ?, ?, 1, ?, ?, ?)`
      ).run(
        `ver-${finishedAt}-${crypto.randomBytes(3).toString('hex')}`,
        promptId,
        userId,
        'Initial Reverse-Engineered Prompt',
        analysis.prompts.detailedPrompt,
        finishedAt
      );

      if (analysis.prompts.negativePrompt) {
        db.prepare(
          `INSERT INTO negative_prompts (id, prompt_id, model_target, negative_text, created_at) VALUES (?, ?, ?, ?, ?)`
        ).run(`neg-${finishedAt}`, promptId, options?.targetModel || 'universal', analysis.prompts.negativePrompt, finishedAt);
      }

      db.prepare(
        `INSERT INTO prompt_evaluations (id, result_id, overall_score, evaluation_json, methodology_note, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        evalId,
        resultId,
        analysis.quality.overallScore,
        JSON.stringify(analysis.quality),
        'Calculated deterministically from extracted dimension completeness and HEX/token verification.',
        finishedAt
      );

      // Deduct credits atomically after successful analysis
      const newBalance = Math.max(0, creditRow.balance - creditCost);
      db.prepare(
        `UPDATE credit_accounts SET balance = ?, lifetime_used = lifetime_used + ?, updated_at = ? WHERE user_id = ?`
      ).run(newBalance, creditCost, finishedAt, userId);

      db.prepare(
        `INSERT INTO credit_transactions (id, user_id, delta, balance_after, reason, reference_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `ctx-${finishedAt}-${crypto.randomBytes(3).toString('hex')}`,
        userId,
        -creditCost,
        newBalance,
        `Image reverse engineering: ${storedImageRecord.original_filename}`,
        resultId,
        finishedAt
      );

      logSystemEvent('info', 'analysis', `Analyzed image ${storedImageRecord.original_filename} with ${modelUsed} in ${durationMs}ms`);

      res.json({
        ...fullResult,
        creditsRemaining: newBalance,
      });
    } catch (aiErr: any) {
      db.prepare(
        `UPDATE image_analysis_jobs SET status = 'failed', error_message = ?, completed_at = ? WHERE id = ?`
      ).run(aiErr.message || 'Analysis failed', Date.now(), jobId);

      logSystemEvent('error', 'analysis', `Analysis job ${jobId} failed: ${aiErr.message}`);

      if (aiErr instanceof ProviderNotConfiguredError) {
        res.status(503).json({ error: aiErr.message, code: aiErr.code });
        return;
      }
      if (aiErr instanceof UpstreamProviderError) {
        res.status(aiErr.statusCode).json({ error: aiErr.message, code: aiErr.code });
        return;
      }
      res.status(500).json({ error: aiErr.message || 'Image analysis failed', code: 'ANALYSIS_ERROR' });
    }
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Invalid analysis request' });
  }
});

app.post('/api/refine-prompt', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { currentPrompt, instruction, context, promptId } = req.body;
    if (!currentPrompt || !instruction) {
      res.status(400).json({ error: 'currentPrompt and instruction are required.' });
      return;
    }

    const refinedPrompt = await refinePromptWithGemini({ currentPrompt, instruction, context });
    const now = Date.now();

    if (promptId) {
      const existingPrompt = db.prepare(`SELECT id FROM generated_prompts WHERE id = ? AND user_id = ?`).get(promptId, req.user!.id);
      if (existingPrompt) {
        const verRow = db.prepare(`SELECT MAX(version_number) as max_v FROM prompt_versions WHERE prompt_id = ?`).get(promptId) as any;
        const nextVersion = Number(verRow?.max_v || 1) + 1;
        db.prepare(
          `INSERT INTO prompt_versions (id, prompt_id, user_id, version_number, label, prompt_text, refinement_instruction, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `ver-${now}-${crypto.randomBytes(3).toString('hex')}`,
          promptId,
          req.user!.id,
          nextVersion,
          `Refinement v${nextVersion}`,
          refinedPrompt,
          instruction,
          now
        );
      }
    }

    logSystemEvent('info', 'refine', `Prompt refined for user ${req.user!.email}`);
    res.json({ refinedPrompt, timestamp: now });
  } catch (err: any) {
    if (err instanceof ProviderNotConfiguredError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    res.status(502).json({ error: err.message || 'Prompt refinement failed' });
  }
});

app.post('/api/compare-images', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { referenceImage, referenceImageId, recreatedImage, currentPrompt, title } = req.body;
    if (!recreatedImage || (!referenceImage && !referenceImageId)) {
      res.status(400).json({ error: 'Both reference and recreated images are required.' });
      return;
    }

    let refBuf: Buffer;
    let refMime = 'image/jpeg';

    if (referenceImageId) {
      const imgRow = db.prepare(`SELECT * FROM uploaded_images WHERE id = ? AND user_id = ?`).get(referenceImageId, req.user!.id) as any;
      if (!imgRow) {
        res.status(404).json({ error: 'Reference image not found.' });
        return;
      }
      refBuf = fs.readFileSync(resolvePrivateImagePath(imgRow.storage_path));
      refMime = imgRow.mime_type;
    } else {
      const valRef = validateAndDecodeImage(String(referenceImage));
      refBuf = valRef.buffer;
      refMime = valRef.mimeType;
    }

    const valRec = validateAndDecodeImage(String(recreatedImage));
    const storedRec = storePrivateImage(req.user!.id, 'recreated_output.jpg', valRec);

    const diff = await compareImagesWithGemini({
      refBase64: refBuf.toString('base64'),
      refMime,
      recBase64: valRec.buffer.toString('base64'),
      recMime: valRec.mimeType,
      currentPrompt,
    });

    const now = Date.now();
    const cmpId = `cmp-${now}-${crypto.randomBytes(4).toString('hex')}`;

    db.prepare(
      `INSERT INTO image_comparisons (id, user_id, title, reference_image_id, recreated_image_id, reference_image_url, recreated_image_url, overall_similarity, diff_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      cmpId,
      req.user!.id,
      title || 'Recreation Comparison',
      referenceImageId || null,
      storedRec.imageId,
      referenceImageId ? `/api/images/${referenceImageId}` : null,
      `/api/images/${storedRec.imageId}`,
      diff.overallSimilarity,
      JSON.stringify(diff),
      now
    );

    logSystemEvent('info', 'comparison', `Image comparison completed (${diff.overallSimilarity}% similarity)`);
    res.json({ id: cmpId, diff, recreatedImageUrl: `/api/images/${storedRec.imageId}`, timestamp: now });
  } catch (err: any) {
    if (err instanceof ProviderNotConfiguredError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: err.message || 'Image comparison failed' });
  }
});

app.get('/api/comparisons', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  const offset = (page - 1) * limit;

  const rows = db
    .prepare(`SELECT * FROM image_comparisons WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(req.user!.id, limit, offset) as any[];
  const total = (db.prepare(`SELECT COUNT(*) as cnt FROM image_comparisons WHERE user_id = ?`).get(req.user!.id) as any)?.cnt || 0;

  res.json({
    items: rows.map((r) => ({ ...r, diff: JSON.parse(r.diff_json) })),
    pagination: { page, limit, total: Number(total) },
  });
});

// ==========================================
// 5. BATCH PROCESSING STUDIO
// ==========================================
app.post('/api/batch/jobs', requireAuth, aiLimiter, (req: AuthenticatedRequest, res: Response): void => {
  try {
    const { items, targetModel, options } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'At least one image item is required for batch processing.' });
      return;
    }

    const maxItemsRow = db.prepare(`SELECT value FROM platform_settings WHERE key = 'batch_max_items'`).get() as any;
    const maxItems = Number(maxItemsRow?.value || 25);
    if (items.length > maxItems) {
      res.status(400).json({ error: `Batch exceeds maximum allowed size (${maxItems} images).` });
      return;
    }

    const now = Date.now();
    const batchId = `bat-${now}-${crypto.randomBytes(4).toString('hex')}`;
    const storedItemIds: string[] = [];

    db.prepare(
      `INSERT INTO batch_jobs (id, user_id, target_model, status, total_items, completed_items, failed_items, created_at)
       VALUES (?, ?, ?, 'queued', ?, 0, 0, ?)`
    ).run(batchId, req.user!.id, targetModel || 'midjourney', items.length, now);

    for (const rawItem of items) {
      const validated = validateAndDecodeImage(String(rawItem.imageData));
      const stored = storePrivateImage(req.user!.id, rawItem.name || 'batch_item.jpg', validated);
      const itemId = `bi-${now}-${crypto.randomBytes(4).toString('hex')}`;
      db.prepare(
        `INSERT INTO batch_items (id, batch_job_id, image_id, status, progress, created_at, updated_at)
         VALUES (?, ?, ?, 'pending', 0, ?, ?)`
      ).run(itemId, batchId, stored.imageId, now, now);
      storedItemIds.push(itemId);
    }

    // Fire background queue worker without blocking HTTP response
    setImmediate(() => {
      processBatchJobInBackground(batchId, options).catch((err) => {
        logSystemEvent('error', 'batchQueue', `Uncaught batch error for ${batchId}: ${err.message}`);
      });
    });

    res.status(202).json({ batchJobId: batchId, status: 'queued', itemCount: storedItemIds.length });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to enqueue batch job' });
  }
});

app.get('/api/batch/jobs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const jobs = db
    .prepare(`SELECT * FROM batch_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`)
    .all(req.user!.id) as any[];

  const enriched = jobs.map((job) => {
    const items = db
      .prepare(
        `SELECT bi.*, ui.original_filename, ui.size_bytes, ui.width, ui.height, r.dimensions_json
         FROM batch_items bi
         JOIN uploaded_images ui ON bi.image_id = ui.id
         LEFT JOIN image_analysis_results r ON bi.result_id = r.id
         WHERE bi.batch_job_id = ?
         ORDER BY bi.created_at ASC`
      )
      .all(job.id) as any[];

    return {
      ...job,
      items: items.map((it) => ({
        id: it.id,
        imageId: it.image_id,
        name: it.original_filename,
        size: it.size_bytes,
        dimensions: { width: it.width, height: it.height },
        previewUrl: `/api/images/${it.image_id}`,
        status: it.status,
        progress: it.progress,
        error: it.error_message,
        result: it.dimensions_json ? JSON.parse(it.dimensions_json) : undefined,
      })),
    };
  });

  res.json({ jobs: enriched });
});

app.post('/api/batch/jobs/:id/cancel', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const job = db.prepare(`SELECT * FROM batch_jobs WHERE id = ? AND user_id = ?`).get(req.params.id, req.user!.id) as any;
  if (!job) {
    res.status(404).json({ error: 'Batch job not found' });
    return;
  }
  db.prepare(`UPDATE batch_jobs SET status = 'cancelled', completed_at = ? WHERE id = ?`).run(Date.now(), job.id);
  db.prepare(`UPDATE batch_items SET status = 'cancelled', updated_at = ? WHERE batch_job_id = ? AND status = 'pending'`).run(
    Date.now(),
    job.id
  );
  res.json({ ok: true });
});

app.post('/api/batch/items/:itemId/retry', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const item = db
    .prepare(
      `SELECT bi.*, bj.user_id, bj.target_model
       FROM batch_items bi
       JOIN batch_jobs bj ON bi.batch_job_id = bj.id
       WHERE bi.id = ?`
    )
    .get(req.params.itemId) as any;

  if (!item || item.user_id !== req.user!.id) {
    res.status(404).json({ error: 'Batch item not found' });
    return;
  }
  db.prepare(`UPDATE batch_items SET status = 'pending', progress = 0, error_message = NULL, updated_at = ? WHERE id = ?`).run(
    Date.now(),
    item.id
  );
  setImmediate(() => {
    processBatchJobInBackground(item.batch_job_id, req.body?.options || {
      detailLevel: 'high',
      promptLength: 'medium',
      analysisPriority: 'overall',
      language: 'English',
      targetModel: item.target_model,
      promptFormat: 'paragraph',
      creativity: 'low',
      toggles: {
        includeCamera: true,
        includeLighting: true,
        includeNegative: true,
        includeOcr: true,
        preserveComposition: true,
        preserveColorPalette: true,
        includeBackground: true,
        includeSmallObjects: true,
        includeAspectRatio: true,
        includeConfidence: true,
      },
    });
  });
  res.json({ ok: true });
});

// ==========================================
// 6. PROMPT LIBRARY, COLLECTIONS, FAVORITES & HISTORY
// ==========================================
app.get('/api/library', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 24)));
  const offset = (page - 1) * limit;
  const search = String(req.query.search || '').trim().toLowerCase();
  const category = String(req.query.category || 'all');
  const favoritesOnly = req.query.favorites === 'true';

  let rows = db
    .prepare(
      `SELECT sp.*, CASE WHEN f.user_id IS NOT NULL THEN 1 ELSE 0 END as is_favorite
       FROM saved_prompts sp
       LEFT JOIN favorites f ON sp.id = f.saved_prompt_id AND f.user_id = ?
       WHERE sp.user_id = ?
       ORDER BY sp.updated_at DESC`
    )
    .all(req.user!.id, req.user!.id) as any[];

  if (category !== 'all') {
    rows = rows.filter((r) => r.category === category);
  }
  if (favoritesOnly) {
    rows = rows.filter((r) => Boolean(r.is_favorite));
  }
  if (search) {
    rows = rows.filter(
      (r) => r.title.toLowerCase().includes(search) || r.tags_json.toLowerCase().includes(search) || r.category.toLowerCase().includes(search)
    );
  }

  const total = rows.length;
  const paged = rows.slice(offset, offset + limit).map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    title: r.title,
    category: r.category,
    imageId: r.image_id,
    imageUrl: r.image_id ? `/api/images/${r.image_id}` : '',
    prompts: JSON.parse(r.prompts_json),
    favorite: Boolean(r.is_favorite),
    tags: JSON.parse(r.tags_json || '[]'),
    qualityScore: r.quality_score,
    selectedModel: r.selected_model,
    versionCount: r.version_count,
  }));

  res.json({ items: paged, pagination: { page, limit, total } });
});

app.post('/api/library', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const { title, category, imageId, resultId, prompts, tags, qualityScore, selectedModel } = req.body;
  if (!title || !prompts) {
    res.status(400).json({ error: 'Title and prompts are required.' });
    return;
  }
  const now = Date.now();
  const id = `lib-${now}-${crypto.randomBytes(4).toString('hex')}`;
  db.prepare(
    `INSERT INTO saved_prompts (id, user_id, result_id, image_id, title, category, tags_json, prompts_json, quality_score, selected_model, version_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  ).run(
    id,
    req.user!.id,
    resultId || null,
    imageId || null,
    title,
    category || 'General',
    JSON.stringify(Array.isArray(tags) ? tags : []),
    JSON.stringify(prompts),
    Number(qualityScore || 0),
    selectedModel || 'midjourney',
    now,
    now
  );
  res.status(201).json({ id, createdAt: now });
});

app.patch('/api/library/:id', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const existing = db.prepare(`SELECT * FROM saved_prompts WHERE id = ? AND user_id = ?`).get(req.params.id, req.user!.id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Saved prompt not found' });
    return;
  }
  const { title, favorite, tags } = req.body;
  const now = Date.now();

  if (typeof title === 'string' || Array.isArray(tags)) {
    db.prepare(
      `UPDATE saved_prompts SET title = COALESCE(?, title), tags_json = COALESCE(?, tags_json), updated_at = ? WHERE id = ?`
    ).run(title || null, Array.isArray(tags) ? JSON.stringify(tags) : null, now, existing.id);
  }

  if (typeof favorite === 'boolean') {
    if (favorite) {
      db.prepare(`INSERT OR IGNORE INTO favorites (user_id, saved_prompt_id, created_at) VALUES (?, ?, ?)`).run(
        req.user!.id,
        existing.id,
        now
      );
    } else {
      db.prepare(`DELETE FROM favorites WHERE user_id = ? AND saved_prompt_id = ?`).run(req.user!.id, existing.id);
    }
  }
  res.json({ ok: true });
});

app.delete('/api/library/:id', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const resDel = db.prepare(`DELETE FROM saved_prompts WHERE id = ? AND user_id = ?`).run(req.params.id, req.user!.id);
  if (resDel.changes === 0) {
    res.status(404).json({ error: 'Saved prompt not found' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  const offset = (page - 1) * limit;

  const rows = db
    .prepare(
      `SELECT r.*, j.model_code, j.duration_ms, pe.overall_score
       FROM image_analysis_results r
       JOIN image_analysis_jobs j ON r.job_id = j.id
       LEFT JOIN prompt_evaluations pe ON r.id = pe.result_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(req.user!.id, limit, offset) as any[];

  const total = (db.prepare(`SELECT COUNT(*) as cnt FROM image_analysis_results WHERE user_id = ?`).get(req.user!.id) as any)?.cnt || 0;

  res.json({
    items: rows.map((r) => ({
      id: r.id,
      category: r.category,
      modelUsed: r.model_code,
      durationMs: r.duration_ms,
      overallScore: r.overall_score,
      createdAt: r.created_at,
      analysis: JSON.parse(r.dimensions_json),
    })),
    pagination: { page, limit, total: Number(total) },
  });
});

// ==========================================
// 7. CREDITS, SUBSCRIPTIONS, NOTIFICATIONS & FEEDBACK
// ==========================================
app.get('/api/credits', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const account = db.prepare(`SELECT * FROM credit_accounts WHERE user_id = ?`).get(req.user!.id);
  const sub = db.prepare(`SELECT * FROM subscriptions WHERE user_id = ?`).get(req.user!.id);
  const transactions = db
    .prepare(`SELECT * FROM credit_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(req.user!.id);
  const payments = db
    .prepare(`SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`)
    .all(req.user!.id);

  res.json({ account, subscription: sub, transactions, payments });
});

app.post('/api/subscriptions/checkout', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const { planCode } = req.body;
  if (!['free', 'starter', 'pro', 'business'].includes(planCode)) {
    res.status(400).json({ error: 'Invalid plan code.' });
    return;
  }

  const now = Date.now();
  if (planCode === 'free') {
    db.prepare(`UPDATE subscriptions SET plan_code = 'free', status = 'active', monthly_credit_quota = 15, updated_at = ? WHERE user_id = ?`).run(
      now,
      req.user!.id
    );
    res.json({ ok: true, planCode: 'free', message: 'Downgraded to Free Explorer plan.' });
    return;
  }

  // Paid plan: NEVER pretend payment succeeded without verified Stripe configuration
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!stripeKey) {
    db.prepare(
      `INSERT INTO payments (id, user_id, amount_cents, currency, provider, status, created_at)
       VALUES (?, ?, ?, 'USD', 'stripe', 'unconfigured', ?)`
    ).run(`pay-${now}`, req.user!.id, planCode === 'starter' ? 1500 : planCode === 'pro' ? 3500 : 9900, now);

    res.status(503).json({
      error: 'Payment checkout is disabled because STRIPE_SECRET_KEY is not configured. Add STRIPE_SECRET_KEY in environment secrets or request an administrator credit grant.',
      code: 'PAYMENT_PROVIDER_NOT_CONFIGURED',
    });
    return;
  }

  // When STRIPE_SECRET_KEY is configured, a verified Stripe Checkout session URL would be returned here
  res.status(501).json({
    error: 'Stripe session handler requires webhook endpoint verification before activating subscription.',
    code: 'STRIPE_CHECKOUT_REQUIRED',
  });
});

app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const items = db
    .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(req.user!.id);
  res.json({ items });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

app.post('/api/feedback', (req: AuthenticatedRequest, res: Response): void => {
  const { email, category, subject, message } = req.body;
  if (!subject || !message) {
    res.status(400).json({ error: 'Subject and message are required.' });
    return;
  }
  const now = Date.now();
  const id = `fb-${now}-${crypto.randomBytes(3).toString('hex')}`;
  db.prepare(
    `INSERT INTO user_feedback (id, user_id, email, category, subject, message, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`
  ).run(id, req.user?.id || null, email || req.user?.email || null, category || 'support', subject, message, now);

  logSystemEvent('info', 'feedback', `Support inquiry submitted: ${subject}`);
  res.status(201).json({ id, status: 'open', createdAt: now });
});

// ==========================================
// 8. ADMIN CONSOLE ENDPOINTS (Strict RBAC)
// ==========================================
app.get('/api/admin/analytics', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const userCounts = db
    .prepare(
      `SELECT
         COUNT(*) as total_users,
         SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_users,
         SUM(CASE WHEN created_at > ? THEN 1 ELSE 0 END) as new_7d
       FROM users WHERE status != 'deleted'`
    )
    .get(Date.now() - 7 * 24 * 60 * 60 * 1000) as any;

  const jobStats = db
    .prepare(
      `SELECT
         COUNT(*) as total_jobs,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_jobs,
         SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_jobs,
         AVG(CASE WHEN duration_ms > 0 THEN duration_ms ELSE NULL END) as avg_duration_ms
       FROM image_analysis_jobs`
    )
    .get() as any;

  const promptCount = (db.prepare(`SELECT COUNT(*) as cnt FROM generated_prompts`).get() as any)?.cnt || 0;
  const uploadStats = db
    .prepare(`SELECT COUNT(*) as total_uploads, COALESCE(SUM(size_bytes), 0) as total_bytes FROM uploaded_images`)
    .get() as any;
  const creditStats = db
    .prepare(`SELECT COALESCE(SUM(lifetime_used), 0) as total_consumed, COALESCE(SUM(balance), 0) as total_remaining FROM credit_accounts`)
    .get() as any;
  const apiStats = db
    .prepare(
      `SELECT
         COUNT(*) as total_requests,
         SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END) as error_requests
       FROM api_usage`
    )
    .get() as any;

  const categoryBreakdown = db
    .prepare(`SELECT category, COUNT(*) as count FROM image_analysis_results GROUP BY category ORDER BY count DESC LIMIT 8`)
    .all();

  const modelBreakdown = db
    .prepare(`SELECT model_code, COUNT(*) as count FROM image_analysis_jobs GROUP BY model_code ORDER BY count DESC`)
    .all();

  const subDistribution = db
    .prepare(`SELECT plan_code, COUNT(*) as count FROM subscriptions GROUP BY plan_code`)
    .all();

  res.json({
    users: {
      total: Number(userCounts?.total_users || 0),
      active: Number(userCounts?.active_users || 0),
      newLast7Days: Number(userCounts?.new_7d || 0),
    },
    processing: {
      totalUploads: Number(uploadStats?.total_uploads || 0),
      storageBytes: Number(uploadStats?.total_bytes || 0),
      totalJobs: Number(jobStats?.total_jobs || 0),
      completedJobs: Number(jobStats?.completed_jobs || 0),
      failedJobs: Number(jobStats?.failed_jobs || 0),
      avgDurationMs: Math.round(Number(jobStats?.avg_duration_ms || 0)),
      totalPrompts: Number(promptCount),
    },
    credits: {
      consumed: Number(creditStats?.total_consumed || 0),
      remaining: Number(creditStats?.total_remaining || 0),
    },
    api: {
      totalRequests: Number(apiStats?.total_requests || 0),
      errorRequests: Number(apiStats?.error_requests || 0),
    },
    categoryBreakdown,
    modelBreakdown,
    subDistribution,
  });
});

app.get('/api/admin/users', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 25)));
  const offset = (page - 1) * limit;
  const search = String(req.query.search || '').trim().toLowerCase();

  let users = db
    .prepare(
      `SELECT u.id, u.email, u.role_id, u.status, u.email_verified, u.created_at,
              p.display_name, sub.plan_code, ca.balance, ca.lifetime_used
       FROM users u
       LEFT JOIN user_profiles p ON u.id = p.user_id
       LEFT JOIN subscriptions sub ON u.id = sub.user_id
       LEFT JOIN credit_accounts ca ON u.id = ca.user_id
       WHERE u.status != 'deleted'
       ORDER BY u.created_at DESC`
    )
    .all() as any[];

  if (search) {
    users = users.filter(
      (u) => u.email.toLowerCase().includes(search) || (u.display_name || '').toLowerCase().includes(search)
    );
  }

  const total = users.length;
  res.json({
    users: users.slice(offset, offset + limit),
    pagination: { page, limit, total },
  });
});

app.patch('/api/admin/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response): void => {
  const targetId = req.params.id;
  const { status, roleId, creditDelta, reason } = req.body;
  const target = db.prepare(`SELECT * FROM users WHERE id = ?`).get(targetId) as any;
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const now = Date.now();
  if (status && ['active', 'suspended'].includes(status)) {
    db.prepare(`UPDATE users SET status = ?, updated_at = ? WHERE id = ?`).run(status, now, targetId);
    logAdminAudit(req.user!.id, 'USER_STATUS_CHANGED', 'user', targetId, { status });
  }
  if (roleId && ['user', 'admin'].includes(roleId)) {
    db.prepare(`UPDATE users SET role_id = ?, updated_at = ? WHERE id = ?`).run(roleId, now, targetId);
    logAdminAudit(req.user!.id, 'USER_ROLE_CHANGED', 'user', targetId, { roleId });
  }
  if (typeof creditDelta === 'number' && creditDelta !== 0) {
    const ca = db.prepare(`SELECT balance FROM credit_accounts WHERE user_id = ?`).get(targetId) as any;
    const newBal = Math.max(0, Number(ca?.balance || 0) + Math.round(creditDelta));
    db.prepare(`UPDATE credit_accounts SET balance = ?, lifetime_allocated = lifetime_allocated + ?, updated_at = ? WHERE user_id = ?`).run(
      newBal,
      creditDelta > 0 ? Math.round(creditDelta) : 0,
      now,
      targetId
    );
    db.prepare(
      `INSERT INTO credit_transactions (id, user_id, delta, balance_after, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(`ctx-${now}`, targetId, Math.round(creditDelta), newBal, reason || 'Admin credit adjustment', now);
    logAdminAudit(req.user!.id, 'ADMIN_CREDIT_ADJUSTMENT', 'user', targetId, { creditDelta, newBal, reason });
  }

  res.json({ ok: true });
});

app.get('/api/admin/jobs', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const jobs = db
    .prepare(
      `SELECT j.*, u.email as user_email, ui.original_filename, ui.size_bytes
       FROM image_analysis_jobs j
       JOIN users u ON j.user_id = u.id
       JOIN uploaded_images ui ON j.image_id = ui.id
       ORDER BY j.created_at DESC LIMIT 50`
    )
    .all();
  res.json({ jobs });
});

app.get('/api/admin/models', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const models = db.prepare(`SELECT * FROM ai_models ORDER BY is_primary DESC, display_name ASC`).all();
  const providers = db.prepare(`SELECT * FROM ai_providers ORDER BY priority_order ASC`).all();
  res.json({ models, providers, connectionStatus: getProviderConnectionStatus() });
});

app.patch('/api/admin/models/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response): void => {
  const { isEnabled, isPrimary } = req.body;
  const model = db.prepare(`SELECT * FROM ai_models WHERE id = ?`).get(req.params.id) as any;
  if (!model) {
    res.status(404).json({ error: 'Model not found' });
    return;
  }
  const now = Date.now();
  if (typeof isEnabled === 'boolean') {
    db.prepare(`UPDATE ai_models SET is_enabled = ?, updated_at = ? WHERE id = ?`).run(isEnabled ? 1 : 0, now, model.id);
  }
  if (isPrimary === true && model.capability === 'vision_analysis') {
    db.prepare(`UPDATE ai_models SET is_primary = 0 WHERE capability = 'vision_analysis'`).run();
    db.prepare(`UPDATE ai_models SET is_primary = 1, is_enabled = 1, updated_at = ? WHERE id = ?`).run(now, model.id);
  }
  logAdminAudit(req.user!.id, 'MODEL_CONFIG_UPDATED', 'ai_model', model.id, { isEnabled, isPrimary });
  res.json({ ok: true });
});

app.get('/api/admin/logs', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const limit = Math.min(100, Number(req.query.limit || 50));
  const systemEvents = db.prepare(`SELECT * FROM system_events ORDER BY created_at DESC LIMIT ?`).all(limit);
  const auditLogs = db
    .prepare(
      `SELECT a.*, u.email as admin_email
       FROM admin_audit_logs a
       LEFT JOIN users u ON a.admin_user_id = u.id
       ORDER BY a.created_at DESC LIMIT ?`
    )
    .all(limit);
  res.json({ systemEvents, auditLogs });
});

app.get('/api/admin/feedback', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const items = db.prepare(`SELECT * FROM user_feedback ORDER BY created_at DESC LIMIT 50`).all();
  res.json({ items });
});

app.patch('/api/admin/feedback/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const { status } = req.body;
  if (['open', 'reviewed', 'resolved'].includes(status)) {
    db.prepare(`UPDATE user_feedback SET status = ? WHERE id = ?`).run(status, req.params.id);
  }
  res.json({ ok: true });
});

app.get('/api/admin/settings', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const rows = db.prepare(`SELECT * FROM platform_settings`).all() as any[];
  const settings: Record<string, string> = {};
  for (const r of rows) settings[r.key] = r.value;
  res.json({ settings });
});

app.put('/api/admin/settings', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const { settings } = req.body;
  const now = Date.now();
  if (settings && typeof settings === 'object') {
    const stmt = db.prepare(`INSERT OR REPLACE INTO platform_settings (key, value, updated_at) VALUES (?, ?, ?)`);
    for (const [k, v] of Object.entries(settings)) {
      stmt.run(String(k), String(v), now);
    }
    logAdminAudit(req.user!.id, 'PLATFORM_SETTINGS_UPDATED', 'settings', 'global', settings);
  }
  res.json({ ok: true });
});

app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found', code: 'NOT_FOUND' });
});

// ==========================================
// 9. VITE DEV / STATIC PRODUCTION ENTRY
// ==========================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PromptVision AI Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
});
