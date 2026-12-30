import { Router, type Request, type Response } from 'express';
import { requireAdminMiddleware } from './adminAuth.ts';
import { getContactSettings, updateContactSettings } from './contactDb.ts';

export const contactRouter = Router();

contactRouter.get('/api/contact/config', (_req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const settings = getContactSettings();
    res.json(settings);
  } catch (err) {
    console.error('Failed to load contact config:', err);
    res.status(500).json({ error: 'Unable to load contact settings.' });
  }
});

contactRouter.get('/api/admin/contact', requireAdminMiddleware, (_req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const settings = getContactSettings();
    res.json({ settings });
  } catch (err) {
    console.error('Failed to load admin contact settings:', err);
    res.status(500).json({ error: 'Unable to load contact settings.' });
  }
});

contactRouter.put('/api/admin/contact', requireAdminMiddleware, (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const settings = updateContactSettings(body);
    res.json({ ok: true, settings });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to update contact settings.',
    });
  }
});
