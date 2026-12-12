import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '..', 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'promptvision.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH, { enableForeignKeyConstraints: true });

export function initDatabase() {
  const migrationPath = path.join(__dirname, 'migrations', '001_init.sql');
  const sql = fs.readFileSync(migrationPath, 'utf-8');
  db.exec(sql);

  const now = Date.now();

  // Seed Roles
  const insertRole = db.prepare(`INSERT OR IGNORE INTO roles (id, name, description, created_at) VALUES (?, ?, ?, ?)`);
  insertRole.run('user', 'Creator', 'Standard platform user with access to Studio, Batch, Comparison, and Library', now);
  insertRole.run('admin', 'Administrator', 'Full operational access to analytics, user management, model settings, and audit logs', now);

  // Seed Permissions
  const insertPerm = db.prepare(`INSERT OR IGNORE INTO permissions (id, code, description) VALUES (?, ?, ?)`);
  const perms = [
    ['perm-analyze', 'image:analyze', 'Analyze uploaded images with configured AI models'],
    ['perm-batch', 'batch:process', 'Submit and manage multi-image batch jobs'],
    ['perm-compare', 'image:compare', 'Compare reference vs recreated images'],
    ['perm-admin-users', 'admin:users', 'Manage user accounts, credits, and suspensions'],
    ['perm-admin-models', 'admin:models', 'Configure AI providers, models, and platform settings'],
    ['perm-admin-logs', 'admin:logs', 'Inspect system events and audit logs'],
  ];
  for (const [id, code, desc] of perms) {
    insertPerm.run(id, code, desc);
  }

  const insertRolePerm = db.prepare(`INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)`);
  ['perm-analyze', 'perm-batch', 'perm-compare'].forEach((p) => insertRolePerm.run('user', p));
  perms.forEach(([p]) => insertRolePerm.run('admin', p));

  // Seed AI Providers & Models
  const insertProvider = db.prepare(
    `INSERT OR IGNORE INTO ai_providers (id, name, slug, env_key_name, is_enabled, is_primary, priority_order, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertProvider.run('prov-gemini', 'Google Gemini Vision & Reasoning', 'gemini', 'GEMINI_API_KEY', 1, 1, 1, now);
  insertProvider.run('prov-adapters', 'Prompt Syntax Adapters (MJ / FLUX / SDXL / DALL-E)', 'adapters', 'GEMINI_API_KEY', 1, 0, 2, now);

  const insertModel = db.prepare(
    `INSERT OR IGNORE INTO ai_models (id, provider_id, model_code, display_name, capability, is_enabled, is_primary, is_fallback, max_tokens, rate_limit_rpm, avg_latency_ms, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertModel.run('mod-gemini-4-hydrogen', 'prov-gemini', 'gemini-4-hydrogen', 'Gemini 4 Hydrogen (Vision & Synthesis)', 'vision_analysis', 1, 1, 0, 8192, 60, 0, now);
  insertModel.run('mod-gemini-3.5-flash-lite', 'prov-gemini', 'gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite (Fast Fallback)', 'vision_analysis', 1, 0, 1, 4096, 120, 0, now);
  insertModel.run('mod-midjourney', 'prov-adapters', 'midjourney-v6.1', 'Midjourney v6.1 Parameter Formatter', 'prompt_syntax', 1, 0, 0, 2048, 300, 0, now);
  insertModel.run('mod-flux', 'prov-adapters', 'flux-1', 'FLUX.1 Natural Language Formatter', 'prompt_syntax', 1, 0, 0, 2048, 300, 0, now);
  insertModel.run('mod-sdxl', 'prov-adapters', 'sdxl-3.5', 'Stable Diffusion 3.5 / SDXL Formatter', 'prompt_syntax', 1, 0, 0, 2048, 300, 0, now);
  insertModel.run('mod-dalle', 'prov-adapters', 'dalle-3', 'DALL-E 3 Narrative Formatter', 'prompt_syntax', 1, 0, 0, 2048, 300, 0, now);

  // Seed default platform settings
  const insertSetting = db.prepare(`INSERT OR IGNORE INTO platform_settings (key, value, updated_at) VALUES (?, ?, ?)`);
  const defaultSettings: Array<[string, string]> = [
    ['credit_cost_per_analysis', '1'],
    ['credit_cost_per_comparison', '1'],
    ['max_upload_size_mb', '25'],
    ['batch_max_items', '25'],
    ['default_retention_policy', 'user_controlled'],
    ['feature_batch_enabled', 'true'],
    ['feature_comparison_enabled', 'true'],
  ];
  for (const [k, v] of defaultSettings) {
    insertSetting.run(k, v, now);
  }
}

export function logSystemEvent(
  level: 'info' | 'warn' | 'error' | 'security',
  source: string,
  message: string,
  metadata?: Record<string, unknown>
) {
  try {
    const id = `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    db.prepare(
      `INSERT INTO system_events (id, level, source, message, metadata_json, created_at) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, level, source, message, metadata ? JSON.stringify(metadata) : null, Date.now());
  } catch {
    // Do not crash request flow on telemetry insert error
  }
}

export function logAdminAudit(
  adminUserId: string,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown>
) {
  const id = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(
    `INSERT INTO admin_audit_logs (id, admin_user_id, action, target_type, target_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, adminUserId, action, targetType, targetId, JSON.stringify(details), Date.now());
}
