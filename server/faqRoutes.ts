import { Router, type Request, type Response } from 'express';
import { requireAdminMiddleware } from './adminAuth.ts';
import {
  createFaqEntry,
  deleteFaqEntry,
  listAllFaqEntries,
  listPublicFaqEntries,
  updateFaqEntry,
  type FAQCategory,
} from './faqDb.ts';

export const faqRouter = Router();

// Public read: returns published FAQ entries for the chatbot knowledge base
faqRouter.get('/api/faqs', (_req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    const faqs = listPublicFaqEntries();
    res.json({ faqs });
  } catch (err) {
    console.error('Failed to load public FAQs:', err);
    res.status(500).json({ error: 'Unable to load FAQ knowledge base.' });
  }
});

// Admin list: includes unpublished FAQs
faqRouter.get(
  '/api/admin/faqs',
  requireAdminMiddleware,
  (_req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const faqs = listAllFaqEntries();
      res.json({ faqs });
    } catch (err) {
      console.error('Failed to load admin FAQs:', err);
      res.status(500).json({ error: 'Unable to load admin FAQs.' });
    }
  }
);

// Admin create FAQ
faqRouter.post(
  '/api/admin/faqs',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        question?: string;
        answer?: string;
        keywords?: string[] | string;
        category?: FAQCategory;
        websiteLink?: string | null;
        websiteLinkLabel?: string | null;
        published?: boolean;
      };

      const faq = createFaqEntry({
        question: String(body.question ?? ''),
        answer: String(body.answer ?? ''),
        keywords: body.keywords,
        category: body.category,
        websiteLink: body.websiteLink ?? null,
        websiteLinkLabel: body.websiteLinkLabel ?? null,
        published: body.published,
      });

      const faqs = listAllFaqEntries();
      res.status(201).json({ faq, faqs });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create FAQ entry.',
      });
    }
  }
);

// Admin update FAQ
faqRouter.put(
  '/api/admin/faqs/:id',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '');
      const body = (req.body ?? {}) as {
        question?: string;
        answer?: string;
        keywords?: string[] | string;
        category?: FAQCategory;
        websiteLink?: string | null;
        websiteLinkLabel?: string | null;
        published?: boolean;
      };

      const faq = updateFaqEntry(id, {
        question: body.question,
        answer: body.answer,
        keywords: body.keywords,
        category: body.category,
        websiteLink: body.websiteLink,
        websiteLinkLabel: body.websiteLinkLabel,
        published: body.published,
      });

      const faqs = listAllFaqEntries();
      res.json({ faq, faqs });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update FAQ entry.';
      const status = msg.includes('not found') ? 404 : 400;
      res.status(status).json({ error: msg });
    }
  }
);

// Admin delete FAQ
faqRouter.delete(
  '/api/admin/faqs/:id',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '');
      deleteFaqEntry(id);
      const faqs = listAllFaqEntries();
      res.json({ ok: true, faqs });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete FAQ entry.';
      const status = msg.includes('not found') ? 404 : 400;
      res.status(status).json({ error: msg });
    }
  }
);
