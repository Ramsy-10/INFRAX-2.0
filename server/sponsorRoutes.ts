import { Router, type Request, type Response } from 'express';
import { requireAdminMiddleware } from './adminAuth.ts';
import {
  deleteSponsor,
  getAllSponsors,
  getPublicSponsors,
  getSponsorById,
  getSponsorLogo,
  getSponsorSettings,
  reorderSponsors,
  resetDefaultSponsors,
  saveSponsor,
  saveSponsorLogo,
  setMainSponsor,
  updateSponsorSettings,
} from './sponsorDb.ts';

export const sponsorRouter = Router();

// Public: list visible & published sponsors with mainSponsor separated and section settings
sponsorRouter.get('/api/sponsors', (_req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const data = getPublicSponsors();
    res.json(data);
  } catch (err) {
    console.error('Failed to load public sponsors:', err);
    res.status(500).json({ error: 'Unable to load sponsors.' });
  }
});

// Public: serve uploaded sponsor logo from storage
sponsorRouter.get('/api/sponsors/:id/logo', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const logo = getSponsorLogo(id);
    if (!logo) {
      res.status(404).json({ error: 'Logo not found.' });
      return;
    }
    res.setHeader('Content-Type', logo.mimeType);
    if (req.query.t || req.query.v) {
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    } else {
      res.setHeader('Cache-Control', 'no-cache');
    }
    res.send(logo.data);
  } catch (err) {
    console.error('Failed to serve sponsor logo:', err);
    res.status(500).json({ error: 'Unable to load sponsor logo.' });
  }
});

// Admin: list all sponsors + current section settings
sponsorRouter.get('/api/admin/sponsors', requireAdminMiddleware, (_req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const sponsors = getAllSponsors();
    const settings = getSponsorSettings();
    res.json({ sponsors, settings });
  } catch (err) {
    console.error('Failed to load admin sponsors:', err);
    res.status(500).json({ error: 'Unable to load admin sponsors.' });
  }
});

// Admin: update section settings (enable/disable, kicker, heading, subtitle)
sponsorRouter.put('/api/admin/sponsors/settings', requireAdminMiddleware, (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const settings = updateSponsorSettings({
      sectionEnabled: typeof body.sectionEnabled === 'boolean' ? body.sectionEnabled : undefined,
      sectionKicker: typeof body.sectionKicker === 'string' ? body.sectionKicker : undefined,
      sectionTitle: typeof body.sectionTitle === 'string' ? body.sectionTitle : undefined,
      sectionSubtitle: typeof body.sectionSubtitle === 'string' ? body.sectionSubtitle : undefined,
    });
    res.json({ ok: true, settings });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update settings.' });
  }
});

// Admin: designate or clear Main Sponsor
sponsorRouter.post('/api/admin/sponsors/main', requireAdminMiddleware, (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as { sponsorId?: string | null };
    const sponsorId = body.sponsorId && typeof body.sponsorId === 'string' ? body.sponsorId : null;
    const main = setMainSponsor(sponsorId);
    const all = getAllSponsors();
    res.json({ ok: true, mainSponsor: main, sponsors: all });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to set main sponsor.' });
  }
});

// Admin: reorder sponsors atomically
sponsorRouter.post('/api/admin/sponsors/reorder', requireAdminMiddleware, (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as { orderedIds?: unknown };
    if (!Array.isArray(body.orderedIds)) {
      res.status(400).json({ error: 'orderedIds array is required.' });
      return;
    }
    const orderedIds = body.orderedIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
    const sponsors = reorderSponsors(orderedIds);
    res.json({ ok: true, sponsors });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to reorder sponsors.' });
  }
});

// Admin: create sponsor
sponsorRouter.post('/api/admin/sponsors', requireAdminMiddleware, (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sponsor = saveSponsor({
      id: typeof body.id === 'string' ? body.id : undefined,
      name: String(body.name ?? ''),
      category: String(body.category ?? ''),
      tier: body.tier === 'main' ? 'main' : 'partner',
      isMainSponsor: Boolean(body.isMainSponsor),
      logoType: body.logoType === 'symbol' ? 'symbol' : 'image',
      logoSymbol: typeof body.logoSymbol === 'string' ? body.logoSymbol : '',
      logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : '',
      logoSurface: body.logoSurface === 'light' ? 'light' : 'dark',
      websiteUrl: typeof body.websiteUrl === 'string' ? body.websiteUrl : '',
      description: typeof body.description === 'string' ? body.description : '',
      displayOrder: typeof body.displayOrder === 'number' ? body.displayOrder : 99,
      show: body.show !== false,
      status: body.status === 'draft' ? 'draft' : 'published',
    });
    const all = getAllSponsors();
    res.json({ ok: true, sponsor, sponsors: all });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save sponsor.' });
  }
});

// Admin: update sponsor
sponsorRouter.put('/api/admin/sponsors/:id', requireAdminMiddleware, (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sponsor = saveSponsor({
      id,
      name: String(body.name ?? ''),
      category: String(body.category ?? ''),
      tier: body.tier === 'main' ? 'main' : 'partner',
      isMainSponsor: Boolean(body.isMainSponsor),
      logoType: body.logoType === 'symbol' ? 'symbol' : 'image',
      logoSymbol: typeof body.logoSymbol === 'string' ? body.logoSymbol : '',
      logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : '',
      logoSurface: body.logoSurface === 'light' ? 'light' : 'dark',
      websiteUrl: typeof body.websiteUrl === 'string' ? body.websiteUrl : '',
      description: typeof body.description === 'string' ? body.description : '',
      displayOrder: typeof body.displayOrder === 'number' ? body.displayOrder : 99,
      show: body.show !== false,
      status: body.status === 'draft' ? 'draft' : 'published',
    });
    const all = getAllSponsors();
    res.json({ ok: true, sponsor, sponsors: all });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update sponsor.' });
  }
});

// Admin: upload or replace sponsor logo
sponsorRouter.post('/api/admin/sponsors/:id/logo', requireAdminMiddleware, (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const sponsor = getSponsorById(id);
    if (!sponsor) {
      res.status(404).json({ error: 'Sponsor not found.' });
      return;
    }

    const { dataBase64, mimeType } = (req.body ?? {}) as { dataBase64?: string; mimeType?: string };
    if (!dataBase64 || !mimeType) {
      res.status(400).json({ error: 'Image data and mimeType are required.' });
      return;
    }

    if (!/^image\/(png|jpeg|jpg|webp|svg\+xml)$/i.test(mimeType)) {
      res.status(400).json({ error: 'Unsupported logo format. Please upload PNG, SVG, JPG, or WebP.' });
      return;
    }

    const base64Clean = dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64Clean, 'base64');

    if (buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Image size exceeds 5MB limit.' });
      return;
    }

    const logoUrl = saveSponsorLogo(id, mimeType, buffer);
    const updatedSponsor = getSponsorById(id);
    const all = getAllSponsors();
    res.json({ ok: true, logoUrl, sponsor: updatedSponsor, sponsors: all });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to upload logo.' });
  }
});

// Admin: delete sponsor
sponsorRouter.delete('/api/admin/sponsors/:id', requireAdminMiddleware, (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    deleteSponsor(id);
    const all = getAllSponsors();
    res.json({ ok: true, sponsors: all });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to delete sponsor.' });
  }
});

// Admin: restore initial sponsors (Dialog & NIBM)
sponsorRouter.post('/api/admin/sponsors/reset', requireAdminMiddleware, (_req: Request, res: Response) => {
  try {
    const sponsors = resetDefaultSponsors();
    const settings = getSponsorSettings();
    res.json({ ok: true, sponsors, settings });
  } catch (err) {
    res.status(500).json({ error: 'Unable to restore initial sponsors.' });
  }
});
