import { Router, type Request, type Response } from 'express';
import { requireAdminMiddleware } from './adminAuth.ts';
import {
  createRoadmapMilestone,
  deleteRoadmapMilestone,
  listAllRoadmapMilestones,
  listPublicRoadmapMilestones,
  reorderRoadmapMilestones,
  updateRoadmapMilestone,
  type RoadmapCategory,
  type RoadmapStatus,
} from './roadmapDb.ts';

export const roadmapRouter = Router();

// Public read: returns published milestones in configured display order
roadmapRouter.get('/api/roadmap', (_req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    const milestones = listPublicRoadmapMilestones();
    res.json({ milestones });
  } catch (err) {
    console.error('Failed to load public roadmap:', err);
    res.status(500).json({ error: 'Unable to load event roadmap.' });
  }
});

// Admin list: includes unpublished milestones
roadmapRouter.get(
  '/api/admin/roadmap',
  requireAdminMiddleware,
  (_req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const milestones = listAllRoadmapMilestones();
      res.json({ milestones });
    } catch (err) {
      console.error('Failed to load admin roadmap:', err);
      res.status(500).json({ error: 'Unable to load admin roadmap milestones.' });
    }
  }
);

// Admin create milestone
roadmapRouter.post(
  '/api/admin/roadmap',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = req.body as {
        title?: string;
        description?: string;
        date?: string | null;
        time?: string | null;
        isTba?: boolean;
        category?: RoadmapCategory;
        status?: RoadmapStatus;
        isMainEvent?: boolean;
        actionLabel?: string | null;
        actionPath?: string | null;
        published?: boolean;
      };

      const milestone = createRoadmapMilestone({
        title: String(body?.title ?? ''),
        description: String(body?.description ?? ''),
        date: body?.date ?? null,
        time: body?.time ?? null,
        isTba: body?.isTba,
        category: body?.category,
        status: body?.status,
        isMainEvent: body?.isMainEvent,
        actionLabel: body?.actionLabel ?? null,
        actionPath: body?.actionPath ?? null,
        published: body?.published,
      });

      const milestones = listAllRoadmapMilestones();
      res.status(201).json({ milestone, milestones });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create milestone.',
      });
    }
  }
);

// Admin reorder milestones
roadmapRouter.put(
  '/api/admin/roadmap/reorder',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = req.body as { orderedIds?: string[] };
      const milestones = reorderRoadmapMilestones(body?.orderedIds ?? []);
      res.json({ milestones });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to reorder milestones.',
      });
    }
  }
);

// Admin update milestone
roadmapRouter.put(
  '/api/admin/roadmap/:id',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const body = req.body as {
        title?: string;
        description?: string;
        date?: string | null;
        time?: string | null;
        isTba?: boolean;
        category?: RoadmapCategory;
        status?: RoadmapStatus;
        isMainEvent?: boolean;
        actionLabel?: string | null;
        actionPath?: string | null;
        published?: boolean;
      };

      const milestone = updateRoadmapMilestone(id, {
        title: body?.title,
        description: body?.description,
        date: body?.date,
        time: body?.time,
        isTba: body?.isTba,
        category: body?.category,
        status: body?.status,
        isMainEvent: body?.isMainEvent,
        actionLabel: body?.actionLabel,
        actionPath: body?.actionPath,
        published: body?.published,
      });

      const milestones = listAllRoadmapMilestones();
      res.json({ milestone, milestones });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update milestone.';
      const status = msg.includes('not found') ? 404 : 400;
      res.status(status).json({ error: msg });
    }
  }
);

// Admin delete milestone
roadmapRouter.delete(
  '/api/admin/roadmap/:id',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      deleteRoadmapMilestone(id);
      const milestones = listAllRoadmapMilestones();
      res.json({ ok: true, milestones });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete milestone.';
      const status = msg.includes('not found') ? 404 : 400;
      res.status(status).json({ error: msg });
    }
  }
);
