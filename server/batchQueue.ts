import crypto from 'crypto';
import fs from 'fs';
import { db, logSystemEvent } from './db.ts';
import { resolvePrivateImagePath } from './storage.ts';
import { analyzeImageWithGemini, ProviderNotConfiguredError } from './geminiService.ts';
import type { AnalysisOptions } from '../src/types/index.ts';

const activeJobs = new Set<string>();

export async function processBatchJobInBackground(batchJobId: string, options: AnalysisOptions) {
  if (activeJobs.has(batchJobId)) return;
  activeJobs.add(batchJobId);

  try {
    db.prepare(`UPDATE batch_jobs SET status = 'processing' WHERE id = ?`).run(batchJobId);

    const jobRow = db.prepare(`SELECT * FROM batch_jobs WHERE id = ?`).get(batchJobId) as any;
    if (!jobRow) return;

    const items = db
      .prepare(`SELECT * FROM batch_items WHERE batch_job_id = ? AND status = 'pending' ORDER BY created_at ASC`)
      .all(batchJobId) as any[];

    for (const item of items) {
      // Check if job was cancelled
      const freshJob = db.prepare(`SELECT status FROM batch_jobs WHERE id = ?`).get(batchJobId) as any;
      if (!freshJob || freshJob.status === 'cancelled') {
        db.prepare(`UPDATE batch_items SET status = 'cancelled', updated_at = ? WHERE batch_job_id = ? AND status = 'pending'`).run(
          Date.now(),
          batchJobId
        );
        break;
      }

      // Check user credit balance
      const creditRow = db.prepare(`SELECT balance FROM credit_accounts WHERE user_id = ?`).get(jobRow.user_id) as any;
      if (!creditRow || creditRow.balance < 1) {
        db.prepare(
          `UPDATE batch_items SET status = 'failed', progress = 0, error_message = ?, updated_at = ? WHERE id = ?`
        ).run('Insufficient credits remaining.', Date.now(), item.id);
        continue;
      }

      db.prepare(`UPDATE batch_items SET status = 'processing', progress = 25, updated_at = ? WHERE id = ?`).run(
        Date.now(),
        item.id
      );

      try {
        const imgRow = db.prepare(`SELECT * FROM uploaded_images WHERE id = ?`).get(item.image_id) as any;
        if (!imgRow) throw new Error('Stored image record not found');

        const fullPath = resolvePrivateImagePath(imgRow.storage_path);
        const buf = fs.readFileSync(fullPath);
        const base64Data = buf.toString('base64');

        db.prepare(`UPDATE batch_items SET progress = 55, updated_at = ? WHERE id = ?`).run(Date.now(), item.id);

        const { analysis, modelUsed, durationMs } = await analyzeImageWithGemini({
          base64Data,
          mimeType: imgRow.mime_type,
          imageName: imgRow.original_filename,
          dimensions: {
            width: imgRow.width || 1024,
            height: imgRow.height || 1024,
            aspectRatio: imgRow.aspect_ratio || '1:1',
          },
          options: { ...options, targetModel: jobRow.target_model },
        });

        const now = Date.now();
        const analysisJobId = `job-${now}-${crypto.randomBytes(4).toString('hex')}`;
        const resultId = `res-${now}-${crypto.randomBytes(4).toString('hex')}`;
        const promptId = `prm-${now}-${crypto.randomBytes(4).toString('hex')}`;
        const evalId = `evl-${now}-${crypto.randomBytes(4).toString('hex')}`;

        db.prepare(
          `INSERT INTO image_analysis_jobs (id, user_id, image_id, provider_id, model_code, status, progress, options_json, duration_ms, created_at, completed_at)
           VALUES (?, ?, ?, 'prov-gemini', ?, 'completed', 100, ?, ?, ?, ?)`
        ).run(analysisJobId, jobRow.user_id, imgRow.id, modelUsed, JSON.stringify(options), durationMs, now, now);

        db.prepare(
          `INSERT INTO image_analysis_results (id, job_id, user_id, image_id, category, dimensions_json, ocr_confidence, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          resultId,
          analysisJobId,
          jobRow.user_id,
          imgRow.id,
          analysis.subject?.category || 'Uncategorized',
          JSON.stringify(analysis),
          analysis.ocr?.confidenceScore || 0,
          now
        );

        db.prepare(
          `INSERT INTO generated_prompts (id, result_id, user_id, target_model, prompts_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(promptId, resultId, jobRow.user_id, jobRow.target_model, JSON.stringify(analysis.prompts), now);

        db.prepare(
          `INSERT INTO prompt_evaluations (id, result_id, overall_score, evaluation_json, methodology_note, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(
          evalId,
          resultId,
          analysis.quality.overallScore,
          JSON.stringify(analysis.quality),
          'Deterministic attribute completeness rubric verified on generated prompts.',
          now
        );

        // Deduct 1 credit
        const newBal = Math.max(0, creditRow.balance - 1);
        db.prepare(
          `UPDATE credit_accounts SET balance = ?, lifetime_used = lifetime_used + 1, updated_at = ? WHERE user_id = ?`
        ).run(newBal, now, jobRow.user_id);

        db.prepare(
          `INSERT INTO credit_transactions (id, user_id, delta, balance_after, reason, reference_id, created_at)
           VALUES (?, ?, -1, ?, ?, ?, ?)`
        ).run(`ctx-${now}-${crypto.randomBytes(3).toString('hex')}`, jobRow.user_id, newBal, `Batch image analysis: ${imgRow.original_filename}`, resultId, now);

        db.prepare(
          `UPDATE batch_items SET status = 'completed', progress = 100, result_id = ?, error_message = NULL, updated_at = ? WHERE id = ?`
        ).run(resultId, now, item.id);
      } catch (err: any) {
        const msg =
          err instanceof ProviderNotConfiguredError
            ? err.message
            : err?.message || 'Batch item processing failed';

        db.prepare(
          `UPDATE batch_items SET status = 'failed', progress = 0, error_message = ?, updated_at = ? WHERE id = ?`
        ).run(msg, Date.now(), item.id);

        logSystemEvent('error', 'batchQueue', `Batch item ${item.id} failed: ${msg}`);

        // If API key is completely missing, fail remaining pending items immediately instead of looping
        if (err instanceof ProviderNotConfiguredError) {
          db.prepare(
            `UPDATE batch_items SET status = 'failed', progress = 0, error_message = ?, updated_at = ? WHERE batch_job_id = ? AND status = 'pending'`
          ).run(msg, Date.now(), batchJobId);
          break;
        }
      }
    }

    // Recompute batch job totals
    const counts = db
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_cnt,
           SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_cnt,
           COUNT(*) as total_cnt
         FROM batch_items WHERE batch_job_id = ?`
      )
      .get(batchJobId) as any;

    const completedCnt = Number(counts?.completed_cnt || 0);
    const failedCnt = Number(counts?.failed_cnt || 0);
    const totalCnt = Number(counts?.total_cnt || 0);

    const currentJob = db.prepare(`SELECT status FROM batch_jobs WHERE id = ?`).get(batchJobId) as any;
    let finalStatus = 'completed';
    if (currentJob?.status === 'cancelled') {
      finalStatus = 'cancelled';
    } else if (failedCnt > 0 && completedCnt === 0) {
      finalStatus = 'failed';
    } else if (failedCnt > 0 && completedCnt > 0) {
      finalStatus = 'partial';
    }

    db.prepare(
      `UPDATE batch_jobs SET status = ?, total_items = ?, completed_items = ?, failed_items = ?, completed_at = ? WHERE id = ?`
    ).run(finalStatus, totalCnt, completedCnt, failedCnt, Date.now(), batchJobId);
  } finally {
    activeJobs.delete(batchJobId);
  }
}
