import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  COMPETITIONS,
  EVENT_CONFIG,
  SHORT_FILM_VOTING_DEADLINE,
  SHORT_FILM_VOTING_FORM_URL,
  TIMELINE_MILESTONES,
} from '../config/infraxConfig';
import {
  DEFAULT_FRAMEFORWARD_CONFIG,
  fetchFrameforwardConfig,
} from '../lib/frameforwardFirestore';
import {
  fetchPublicRoadmapMilestones,
  ROADMAP_UPDATED_EVENT,
} from '../lib/roadmapApi';
import {
  buildWorkshops,
  INITIAL_BRANDED_COMPETITIONS,
  type BrandedCompetitionRecord,
  type WorkshopRecord,
} from '../config/competitionBrands';
import {
  fetchPublicShowcase,
  mergeShowcaseCompetitions,
  mergeShowcaseWorkshops,
} from '../lib/showcaseApi';
import type {
  Competition,
  CompetitionStatus,
  DocumentRecord,
  FrameforwardConfig,
  RegistrationProvider,
  RoadmapMilestone,
  SiteContentData,
} from '../types/infrax';

interface SiteDataContextValue {
  siteContent: SiteContentData;
  frameforwardConfig: FrameforwardConfig;
  frameforwardLoaded: boolean;
  competitions: Competition[];
  documents: DocumentRecord[];
  generalDocuments: DocumentRecord[];
  roadmapMilestones: RoadmapMilestone[];
  roadmapLoading: boolean;
  roadmapError: string | null;
  refreshRoadmap: () => Promise<void>;
  rawShowcaseCompetitions: BrandedCompetitionRecord[];
  rawShowcaseWorkshops: WorkshopRecord[];
  showcaseCompetitions: BrandedCompetitionRecord[];
  showcaseWorkshops: WorkshopRecord[];
  showcaseUpdatedAt: string | null;
  isLoadedFromCloud: boolean;
}

const DEFAULT_SITE_CONTENT: SiteContentData = {
  eventDate: EVENT_CONFIG.eventDate,
  eventDateDisplay: EVENT_CONFIG.eventDateDisplay,
  venue: EVENT_CONFIG.venue,
  announcement: '',
  registrationDeadlineText: '',
  sponsorInfo: '',
  contactEmail: null,
  contactPhone: null,
  shortFilmVotingFormUrl: SHORT_FILM_VOTING_FORM_URL,
  shortFilmVotingDeadline: SHORT_FILM_VOTING_DEADLINE,
  timelineMilestones: TIMELINE_MILESTONES,
};

const DEFAULT_COMPETITIONS: Competition[] = COMPETITIONS.map((comp) => ({
  ...comp,
  status: 'Open',
  registrationProvider: comp.registrationFormUrl ? 'Tally' : 'InfraX Portal',
  guidelinesDocId: null,
}));

const SiteDataContext = createContext<SiteDataContextValue>({
  siteContent: DEFAULT_SITE_CONTENT,
  frameforwardConfig: DEFAULT_FRAMEFORWARD_CONFIG,
  frameforwardLoaded: false,
  competitions: DEFAULT_COMPETITIONS,
  documents: [],
  generalDocuments: [],
  roadmapMilestones: [],
  roadmapLoading: true,
  roadmapError: null,
  refreshRoadmap: async () => {},
  rawShowcaseCompetitions: INITIAL_BRANDED_COMPETITIONS,
  rawShowcaseWorkshops: buildWorkshops(DEFAULT_FRAMEFORWARD_CONFIG),
  showcaseCompetitions: INITIAL_BRANDED_COMPETITIONS,
  showcaseWorkshops: buildWorkshops(DEFAULT_FRAMEFORWARD_CONFIG),
  showcaseUpdatedAt: null,
  isLoadedFromCloud: false,
});

export const SITE_DATA_UPDATED_EVENT = 'infrax-site-data-updated';

export function emitSiteDataUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SITE_DATA_UPDATED_EVENT));
  }
}

function normalizeDocumentRecord(raw: Record<string, unknown>): DocumentRecord {
  const fileSize =
    typeof raw.fileSize === 'number'
      ? raw.fileSize
      : typeof raw.sizeBytes === 'number'
        ? raw.sizeBytes
        : Number(raw.file_size ?? 0) || 0;
  const scope = raw.scope === 'general' ? 'general' : 'competition';
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    scope,
    competitionId: scope === 'general' ? '' : String(raw.competitionId ?? raw.competition_id ?? ''),
    fileName: String(raw.fileName ?? raw.filename ?? 'document.pdf'),
    fileSize,
    mimeType: 'application/pdf',
    chunkCount: Math.max(1, Number(raw.chunkCount ?? raw.chunk_count ?? 1) || 1),
  };
}

export function SiteDataProvider({ children }: { children: ReactNode }) {
  const [cloudSiteContent, setCloudSiteContent] = useState<Partial<SiteContentData> | null>(null);
  const [frameforwardConfig, setFrameforwardConfig] = useState<FrameforwardConfig>(
    DEFAULT_FRAMEFORWARD_CONFIG
  );
  const [frameforwardLoaded, setFrameforwardLoaded] = useState(false);
  const [cloudCompetitions, setCloudCompetitions] = useState<Record<string, Partial<Competition>>>({});
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [roadmapMilestones, setRoadmapMilestones] = useState<RoadmapMilestone[]>([]);
  const [roadmapLoading, setRoadmapLoading] = useState(true);
  const [roadmapError, setRoadmapError] = useState<string | null>(null);
  const [storedShowcaseComps, setStoredShowcaseComps] = useState<
    BrandedCompetitionRecord[] | null
  >(null);
  const [storedShowcaseWorkshops, setStoredShowcaseWorkshops] = useState<
    WorkshopRecord[] | null
  >(null);
  const [showcaseUpdatedAt, setShowcaseUpdatedAt] = useState<string | null>(null);
  const [isLoadedFromCloud, setIsLoadedFromCloud] = useState(false);

  const refreshRoadmap = useCallback(async () => {
    try {
      const list = await fetchPublicRoadmapMilestones();
      setRoadmapMilestones(list);
      setRoadmapError(null);
    } catch (err) {
      setRoadmapError(
        err instanceof Error ? err.message : 'Unable to load event roadmap.'
      );
    } finally {
      setRoadmapLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshRoadmap();

    const handleUpdated = () => {
      void refreshRoadmap();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshRoadmap();
      }
    };

    window.addEventListener(ROADMAP_UPDATED_EVENT, handleUpdated);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener(ROADMAP_UPDATED_EVENT, handleUpdated);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refreshRoadmap]);

  useEffect(() => {
    let mounted = true;

    async function loadSiteData() {
      try {
        const [siteRes, compRes, docRes, ffCfg, showcaseRes] = await Promise.all([
          fetch('/api/site-content', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
          fetch('/api/competitions', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
          fetch('/api/documents', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
          fetchFrameforwardConfig().catch(() => DEFAULT_FRAMEFORWARD_CONFIG),
          fetchPublicShowcase().catch(() => null),
        ]);

        if (!mounted) return;

        if (siteRes?.content) {
          const data = siteRes.content;
          setCloudSiteContent({
            eventDate: data.eventDate || null,
            eventDateDisplay: data.eventDateDisplay || DEFAULT_SITE_CONTENT.eventDateDisplay,
            venue: data.venue || DEFAULT_SITE_CONTENT.venue,
            announcement: data.announcement || '',
            registrationDeadlineText: data.registrationDeadlineText || '',
            sponsorInfo: data.sponsorInfo || '',
            contactEmail: data.contactEmail || null,
            contactPhone: data.contactPhone || null,
            shortFilmVotingFormUrl: data.shortFilmVotingFormUrl || null,
            shortFilmVotingDeadline: data.shortFilmVotingDeadline || null,
            timelineMilestones: Array.isArray(data.timelineMilestones) && data.timelineMilestones.length > 0
              ? data.timelineMilestones
              : DEFAULT_SITE_CONTENT.timelineMilestones,
          });
        }

        if (compRes?.competitions && Array.isArray(compRes.competitions)) {
          const nextMap: Record<string, Partial<Competition>> = {};
          compRes.competitions.forEach((comp: Competition) => {
            nextMap[comp.id] = comp;
          });
          setCloudCompetitions(nextMap);
        }

        if (docRes?.documents && Array.isArray(docRes.documents)) {
          setDocuments(
            (docRes.documents as Record<string, unknown>[]).map(normalizeDocumentRecord)
          );
        }

        if (ffCfg) {
          setFrameforwardConfig(ffCfg);
        }
        if (showcaseRes) {
          setStoredShowcaseComps(showcaseRes.competitions);
          setStoredShowcaseWorkshops(showcaseRes.workshops);
          setShowcaseUpdatedAt(showcaseRes.updatedAt);
        }
        setFrameforwardLoaded(true);
        setIsLoadedFromCloud(true);
      } catch {
        if (mounted) {
          setIsLoadedFromCloud(true);
          setFrameforwardLoaded(true);
        }
      }
    }

    void loadSiteData();
    const handleSiteUpdated = () => {
      void loadSiteData();
    };
    window.addEventListener(SITE_DATA_UPDATED_EVENT, handleSiteUpdated);
    return () => {
      mounted = false;
      window.removeEventListener(SITE_DATA_UPDATED_EVENT, handleSiteUpdated);
    };
  }, []);

  const value = useMemo<SiteDataContextValue>(() => {
    const siteContent: SiteContentData = {
      ...DEFAULT_SITE_CONTENT,
      ...(cloudSiteContent ?? {}),
    };

    const competitions: Competition[] = DEFAULT_COMPETITIONS.map((baseComp) => {
      const override = cloudCompetitions[baseComp.id];
      const merged: Competition = override
        ? {
            ...baseComp,
            ...override,
            eligibleGrades: override.eligibleGrades ?? baseComp.eligibleGrades,
            teamSize: override.teamSize ?? baseComp.teamSize,
            schoolLimit: override.schoolLimit ?? baseComp.schoolLimit,
            maxDuration: override.maxDuration ?? baseComp.maxDuration,
            theme: override.theme || baseComp.theme,
            competitionDates: override.competitionDates || baseComp.competitionDates,
            submissionDeadline: override.submissionDeadline || baseComp.submissionDeadline,
            softwareRequirements:
              override.softwareRequirements || baseComp.softwareRequirements,
            awards: override.awards || baseComp.awards,
            submissionMethod: override.submissionMethod || baseComp.submissionMethod,
            eligibilityNote: override.eligibilityNote || baseComp.eligibilityNote,
          }
        : baseComp;

      const assignedDoc =
        documents.find((d) => d.id === merged.guidelinesDocId) ||
        null;

      const resolvedStatus: CompetitionStatus = merged.status ?? 'Open';
      const resolvedProvider: RegistrationProvider =
        merged.registrationProvider ?? (merged.registrationFormUrl ? 'Tally' : 'InfraX Portal');

      const registrationOpen =
        resolvedStatus === 'Open' &&
        (resolvedProvider === 'InfraX Portal' || Boolean(merged.registrationFormUrl));

      return {
        ...merged,
        status: resolvedStatus,
        registrationProvider: resolvedProvider,
        guidelinesDocId: assignedDoc ? assignedDoc.id : merged.guidelinesDocId ?? null,
        registrationOpen,
      };
    });

    const generalDocuments = documents.filter((d) => d.scope === 'general' || !d.scope);
    const rawShowcaseCompetitions = mergeShowcaseCompetitions(
      storedShowcaseComps,
      competitions,
      documents
    );
    const rawShowcaseWorkshops = mergeShowcaseWorkshops(
      storedShowcaseWorkshops,
      frameforwardConfig
    );
    const showcaseCompetitions = rawShowcaseCompetitions.filter((c) => c.visible);
    const showcaseWorkshops = rawShowcaseWorkshops.filter((w) => w.visible);

    return {
      siteContent,
      frameforwardConfig,
      frameforwardLoaded,
      competitions,
      documents,
      generalDocuments,
      roadmapMilestones,
      roadmapLoading,
      roadmapError,
      refreshRoadmap,
      rawShowcaseCompetitions,
      rawShowcaseWorkshops,
      showcaseCompetitions,
      showcaseWorkshops,
      showcaseUpdatedAt,
      isLoadedFromCloud,
    };
  }, [
    cloudSiteContent,
    frameforwardConfig,
    frameforwardLoaded,
    cloudCompetitions,
    documents,
    roadmapMilestones,
    roadmapLoading,
    roadmapError,
    refreshRoadmap,
    storedShowcaseComps,
    storedShowcaseWorkshops,
    showcaseUpdatedAt,
    isLoadedFromCloud,
  ]);

  return <SiteDataContext.Provider value={value}>{children}</SiteDataContext.Provider>;
}

export function useSiteData() {
  return useContext(SiteDataContext);
}
