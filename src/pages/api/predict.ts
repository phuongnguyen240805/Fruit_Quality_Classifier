import formidable from 'formidable';
import { promises as fs } from 'fs';
import type { NextApiRequest, NextApiResponse } from 'next';
import os from 'os';
import path from 'path';

import { apiError, HttpError, ownerFilter, requireUser } from '@/lib/auth';
import { positiveId } from '@/lib/domain';
import { callFlaskPredict } from '@/lib/flaskClient';
import { removeImage, storeImage } from '@/lib/images';
import prisma from '@/lib/prisma';
import { recommendations } from '@/lib/recommendations';
import { scanDecision } from '@/lib/scanDecision';

export const config = { api: { bodyParser: false } };
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  let temporary: string | undefined;
  let batchId: number | undefined;
  let scanId: number | undefined;
  const stored: string[] = [];
  let saved = false;
  try {
    const user = await requireUser(req, res);
    if (req.method !== 'POST') return res.status(405).end();
    temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'fruit-'));
    const form = formidable({
      uploadDir: temporary,
      maxFileSize: 10 * 1024 * 1024,
      maxTotalFileSize: 10 * 1024 * 1024,
      maxFiles: 1,
      maxFields: 12,
      maxFieldsSize: 16 * 1024,
    });
    const { fields, files } = await new Promise<{
      fields: formidable.Fields;
      files: formidable.Files;
    }>((resolve, reject) => {
      form.parse(req, (error, parsedFields, parsedFiles) =>
        error
          ? reject(error)
          : resolve({ fields: parsedFields, files: parsedFiles })
      );
    });
    const file = Array.isArray(files.file) ? files.file[0] : files.file;
    if (!file) throw new HttpError(400, 'Vui lòng chọn một ảnh');
    const single = (key: string) => {
      const value = fields[key];
      return Array.isArray(value) ? value[0] : value;
    };
    let selectedBatch: number;
    try {
      selectedBatch = positiveId(single('batch_id'));
    } catch {
      throw new HttpError(400, 'Vui lòng chọn lô hàng trước khi quét');
    }
    const reservation = await prisma.$transaction(async (tx) => {
      const locked = await tx.batch.updateMany({
        where: { id: selectedBatch, status: 'OPEN', ...ownerFilter(user) },
        data: { activeScans: { increment: 1 } },
      });
      if (!locked.count)
        throw new HttpError(409, 'Lô không tồn tại hoặc đã hoàn tất');
      const batch = await tx.batch.findUniqueOrThrow({
        where: { id: selectedBatch },
      });
      const scan = await tx.scanHistory.create({
        data: {
          ownerId: batch.ownerId,
          batchId: batch.id,
          fruitType: 'unknown',
          qualityStatus: 'unknown',
          fruitConfidence: 0,
          qualityConfidence: 0,
          processStatus: 'PROCESSING',
        },
      });
      return { batch, scan };
    });
    batchId = reservation.batch.id;
    scanId = reservation.scan.id;
    let result;
    try {
      result = await callFlaskPredict(
        await fs.readFile(file.filepath),
        file.originalFilename || 'image',
        file.mimetype || 'application/octet-stream',
        reservation.batch.fruitType
      );
    } catch (error) {
      throw new HttpError(
        502,
        error instanceof Error ? error.message : 'AI không sẵn sàng'
      );
    }
    const original = await storeImage(result.original_image);
    stored.push(original);
    const heatmap = await storeImage(result.heatmap_image);
    stored.push(heatmap);
    const decision = scanDecision(result, reservation.batch.fruitType);
    const advice = await recommendations({
      fruitType: result.best_fruit,
      qualityStatus: result.quality_status,
      fruitConfidence: result.best_fruit_confidence,
      qualityConfidence: result.quality_confidence,
      reviewRequired: decision.reviewRequired,
    });
    const record = await prisma.scanHistory.update({
      where: { id: scanId },
      data: {
        processStatus: 'COMPLETED',
        fruitType: result.best_fruit,
        qualityStatus: result.quality_status,
        fruitConfidence: result.best_fruit_confidence,
        qualityConfidence: result.quality_confidence,
        originalImage: original,
        heatmapImage: heatmap,
        advice,
        fruitModelVersion: result.model_versions.fruit,
        qualityModelVersion: result.model_versions.quality,
        reviewRequired: decision.reviewRequired,
      },
    });
    saved = true;
    return res.json({
      success: true,
      scanId: record.id,
      fruitType: record.fruitType,
      qualityStatus: record.qualityStatus,
      fruitConfidence: record.fruitConfidence,
      qualityConfidence: record.qualityConfidence,
      fruitPredictions: result.fruit_predictions,
      qualityPredictions: result.quality_predictions,
      originalImage: original,
      heatmapImage: heatmap,
      createdAt: record.createdAt.toISOString(),
      advice,
      reviewRequired: decision.reviewRequired,
      reviewReasons: decision.reviewReasons,
      modelVersions: result.model_versions,
    });
  } catch (error) {
    if (scanId && !saved)
      await prisma.scanHistory
        .update({ where: { id: scanId }, data: { processStatus: 'FAILED' } })
        .catch(console.error);
    const uploadError = error as { httpCode?: number };
    if (uploadError.httpCode)
      return res.status(uploadError.httpCode === 413 ? 413 : 400).json({
        success: false,
        error: 'Ảnh tải lên không hợp lệ hoặc vượt giới hạn 10 MB',
      });
    return apiError(res, error);
  } finally {
    if (batchId)
      await prisma.batch
        .update({
          where: { id: batchId },
          data: { activeScans: { decrement: 1 } },
        })
        .catch(console.error);
    if (!saved)
      await Promise.all(
        stored.map((url) => removeImage(url).catch(console.error))
      );
    // This directory is generated by mkdtemp; it is never supplied by a request.
    if (
      temporary &&
      path.dirname(path.resolve(temporary)) === path.resolve(os.tmpdir()) &&
      path.basename(temporary).startsWith('fruit-')
    ) {
      await fs
        .rm(temporary, { recursive: true, force: true })
        .catch(console.error);
    }
  }
}
