import { Router, type Request, type Response } from 'express';
import { requireAdminMiddleware } from './adminAuth.ts';
import {
  deleteSchoolLogo,
  getSchoolLogo,
  isValidSchoolId,
  normalizeSchoolLogoMimeType,
  saveSchoolLogo,
} from './schoolLogoDb.ts';

export const schoolLogoRouter = Router();

const MAX_SCHOOL_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

// Public: serve uploaded school logo from SQLite storage
schoolLogoRouter.get('/api/schools/:id/logo', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!isValidSchoolId(id)) {
      res.status(400).json({ error: 'Invalid school ID.' });
      return;
    }

    const logo = getSchoolLogo(id);
    if (!logo) {
      res.status(404).json({ error: 'School logo not found.' });
      return;
    }

    res.setHeader('Content-Type', logo.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

    if (logo.mimeType === 'image/svg+xml') {
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    }

    if (req.query.v || req.query.t) {
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    } else {
      res.setHeader('Cache-Control', 'no-cache');
    }

    res.send(logo.data);
  } catch (err) {
    console.error('Failed to serve school logo:', err);
    res.status(500).json({ error: 'Unable to load school logo.' });
  }
});

// Admin: upload or replace a school's logo
schoolLogoRouter.post(
  '/api/admin/schools/:id/logo',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      if (!isValidSchoolId(id)) {
        res.status(400).json({ error: 'Invalid school ID.' });
        return;
      }

      const { dataBase64, mimeType } = (req.body ?? {}) as {
        dataBase64?: unknown;
        mimeType?: unknown;
      };

      if (typeof dataBase64 !== 'string' || typeof mimeType !== 'string' || !dataBase64.trim()) {
        res.status(400).json({ error: 'Logo image data and mimeType are required.' });
        return;
      }

      const normalizedMime = normalizeSchoolLogoMimeType(mimeType);
      if (!normalizedMime) {
        res.status(400).json({
          error: 'Unsupported logo format. Please upload PNG, JPG, WebP, or SVG.',
        });
        return;
      }

      const base64Clean = dataBase64.replace(/^data:[^;]+;base64,/i, '').trim();
      const buffer = Buffer.from(base64Clean, 'base64');

      if (buffer.length === 0) {
        res.status(400).json({ error: 'Uploaded logo image is empty.' });
        return;
      }

      if (buffer.length > MAX_SCHOOL_LOGO_BYTES) {
        res.status(400).json({
          error: 'Processed logo exceeds 2 MB limit. Please choose a smaller image.',
        });
        return;
      }

      const logoUrl = saveSchoolLogo(id, normalizedMime, buffer);
      res.json({ ok: true, logoUrl });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to upload school logo.',
      });
    }
  }
);

// Admin: remove an existing school logo
schoolLogoRouter.delete(
  '/api/admin/schools/:id/logo',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      if (!isValidSchoolId(id)) {
        res.status(400).json({ error: 'Invalid school ID.' });
        return;
      }

      deleteSchoolLogo(id);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to delete school logo.',
      });
    }
  }
);
