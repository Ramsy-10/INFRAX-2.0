import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  computeLiveVotingStatus,
  DEFAULT_VOTING_THEME,
  normalizeVotingTheme,
  sanitizeVotingHex,
  type AdminFilmSubmission,
  type AdminVotingOverview,
  type EligibilityMode,
  type EligibleSchoolOption,
  type InvitedSchoolRecord,
  type PublicFilmSubmission,
  type PublicVotingState,
  type VotingThemeConfig,
  type VotingWindowStatus,
} from './votingApi';

const FIRESTORE_MEDIA_PREFIX = 'firestore-media://';
const VALID_RULE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

const mediaCache = new Map<string, string>();
const inflightMediaLookups = new Map<string, Promise<string | null>>();

function normalizeSchoolKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isValidRuleDocId(id: string | null | undefined): id is string {
  return typeof id === 'string' && VALID_RULE_ID_RE.test(id.trim());
}

export function sanitizeRuleMediaUrl(rawUrl: string | null | undefined): string {
  const val = (rawUrl ?? '').trim();
  if (!val || val.length > 512) return '';
  if (
    /^https?:\/\/[^\s]+$/i.test(val) ||
    /^\/api\/[a-zA-Z0-9_\-./?=&]+$/.test(val) ||
    /^\/assets\/[a-zA-Z0-9_\-./?=&]+$/.test(val) ||
    /^firestore-media:\/\/[a-zA-Z0-9_-]+$/.test(val)
  ) {
    return val;
  }
  return '';
}

function getRequiredAdminUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid || !VALID_RULE_ID_RE.test(uid)) {
    throw new Error('Administrator authentication is required to sync voting data.');
  }
  return uid;
}

function normalizeEligibilityMode(raw: unknown): EligibilityMode {
  return raw === 'invited_school' ||
    raw === 'both' ||
    raw === 'approved_list' ||
    raw === 'invitation_code'
    ? raw
    : 'invited_school';
}

function parseIsoOrNull(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return Number.isNaN(Date.parse(trimmed)) ? null : trimmed;
}

export function clearVotingMediaCache(assetId?: string): void {
  if (assetId) {
    mediaCache.delete(assetId);
    inflightMediaLookups.delete(assetId);
  } else {
    mediaCache.clear();
    inflightMediaLookups.clear();
  }
}

export function extractFirestoreMediaId(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith(FIRESTORE_MEDIA_PREFIX)) return null;
  const id = trimmed.slice(FIRESTORE_MEDIA_PREFIX.length).trim();
  return VALID_RULE_ID_RE.test(id) ? id : null;
}

export async function resolveVotingMediaUrl(
  rawUrl: string | null | undefined
): Promise<string | null> {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const assetId = extractFirestoreMediaId(trimmed);
  if (!assetId) {
    return trimmed;
  }

  const cached = mediaCache.get(assetId);
  if (cached) {
    return cached;
  }

  const existingPromise = inflightMediaLookups.get(assetId);
  if (existingPromise) {
    return existingPromise;
  }

  const lookupPromise = (async () => {
    try {
      const snap = await getDoc(doc(db, 'voting_media', assetId));
      if (!snap.exists()) return null;
      const dataUrl = snap.data()?.dataUrl;
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        mediaCache.set(assetId, dataUrl);
        return dataUrl;
      }
      return null;
    } catch {
      return null;
    } finally {
      inflightMediaLookups.delete(assetId);
    }
  })();

  inflightMediaLookups.set(assetId, lookupPromise);
  return lookupPromise;
}

export async function resolveMediaUrlsOnSubmissions<
  T extends { thumbnailUrl?: string | null; schoolLogoUrl?: string | null },
>(items: T[]): Promise<T[]> {
  return Promise.all(
    items.map(async (item) => {
      const [thumb, logo] = await Promise.all([
        item.thumbnailUrl ? resolveVotingMediaUrl(item.thumbnailUrl) : Promise.resolve(null),
        item.schoolLogoUrl ? resolveVotingMediaUrl(item.schoolLogoUrl) : Promise.resolve(null),
      ]);
      return {
        ...item,
        thumbnailUrl: thumb ?? item.thumbnailUrl ?? null,
        schoolLogoUrl: logo ?? item.schoolLogoUrl ?? null,
      };
    })
  );
}

export async function resolveMediaUrlsOnSchools<T extends { logoUrl?: string | null }>(
  items: T[]
): Promise<T[]> {
  return Promise.all(
    items.map(async (item) => {
      const logo = item.logoUrl ? await resolveVotingMediaUrl(item.logoUrl) : null;
      return {
        ...item,
        logoUrl: logo ?? item.logoUrl ?? null,
      };
    })
  );
}

async function encodeCompactImageDataUrl(
  file: File,
  maxDimension: number
): Promise<{
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/svg+xml';
  dataUrl: string;
}> {
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Image must be smaller than 2 MB.');
  }

  const normalizedMime = file.type.toLowerCase();
  const isSvg = normalizedMime === 'image/svg+xml' || /\.svg$/i.test(file.name);
  if (isSvg) {
    const svgText = await file.text();
    const lowered = svgText.toLowerCase();
    if (
      lowered.includes('<script') ||
      lowered.includes('javascript:') ||
      lowered.includes('<foreignobject') ||
      /\son[a-z]+\s*=/.test(lowered) ||
      !/<svg[\s>]/i.test(svgText)
    ) {
      throw new Error('Invalid or unsupported SVG content detected.');
    }
    const bytes = new TextEncoder().encode(svgText);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const dataUrl = `data:image/svg+xml;base64,${btoa(binary)}`;
    if (dataUrl.length > 700_000) {
      throw new Error('SVG file is too large after encoding. Please use a smaller file.');
    }
    return { mimeType: 'image/svg+xml', dataUrl };
  }

  const isSupportedRaster =
    normalizedMime === 'image/jpeg' ||
    normalizedMime === 'image/jpg' ||
    normalizedMime === 'image/png' ||
    normalizedMime === 'image/webp' ||
    /\.(png|jpe?g|webp)$/i.test(file.name);

  if (!isSupportedRaster) {
    throw new Error('Unsupported image format. Upload a PNG, JPEG, WebP, or SVG image.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to read image file.'));
      el.src = bitmapUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error('Invalid image dimensions.');
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser image processing is unavailable.');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Preserve alpha cleanly with PNG/WebP when source is PNG/WebP, JPEG otherwise
    const candidateMime: 'image/webp' | 'image/jpeg' =
      file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';

    for (const quality of [0.86, 0.74, 0.6, 0.45]) {
      const encoded = canvas.toDataURL(candidateMime, quality);
      if (encoded.startsWith(`data:${candidateMime};base64,`) && encoded.length <= 700_000) {
        return { mimeType: candidateMime, dataUrl: encoded };
      }
    }

    const fallbackJpeg = canvas.toDataURL('image/jpeg', 0.65);
    if (fallbackJpeg.length <= 700_000) {
      return { mimeType: 'image/jpeg', dataUrl: fallbackJpeg };
    }

    throw new Error('Image is too complex to store under the 700 KB cloud limit. Please resize it.');
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

async function persistVotingMediaAsset(
  assetId: string,
  kind: 'thumbnail' | 'school_logo',
  ownerId: string,
  file: File,
  maxDim: number
): Promise<string> {
  const uid = getRequiredAdminUid();
  if (!isValidRuleDocId(ownerId)) {
    throw new Error('Invalid asset owner identifier.');
  }
  if (!isValidRuleDocId(assetId)) {
    throw new Error('Invalid media asset identifier.');
  }

  const { mimeType, dataUrl } = await encodeCompactImageDataUrl(file, maxDim);
  const mediaRef = doc(db, 'voting_media', assetId);
  const mediaPath = `voting_media/${assetId}`;

  try {
    const existing = await getDoc(mediaRef);
    if (existing.exists()) {
      await updateDoc(mediaRef, {
        kind,
        ownerId,
        mimeType,
        dataUrl,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    } else {
      await setDoc(mediaRef, {
        id: assetId,
        kind,
        ownerId,
        mimeType,
        dataUrl,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    }
    mediaCache.set(assetId, dataUrl);
    inflightMediaLookups.delete(assetId);
    return `${FIRESTORE_MEDIA_PREFIX}${assetId}`;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, mediaPath);
  }
}

export async function uploadVotingMediaToFirestore(
  kind: 'thumbnail' | 'school_logo',
  ownerId: string,
  file: File
): Promise<string> {
  const assetId = `${kind === 'thumbnail' ? 'thumb' : 'logo'}_${ownerId}`.slice(0, 128);
  const maxDim = kind === 'thumbnail' ? 1280 : 512;
  return persistVotingMediaAsset(assetId, kind, ownerId, file, maxDim);
}

export async function uploadSchoolDirectoryLogoToFirestore(
  schoolId: string,
  file: File
): Promise<string> {
  const assetId = `school_${schoolId}`.slice(0, 128);
  return persistVotingMediaAsset(assetId, 'school_logo', schoolId, file, 512);
}

export async function deleteVotingMediaById(assetId: string): Promise<void> {
  getRequiredAdminUid();
  const cleanId = assetId.trim().slice(0, 128);
  if (!isValidRuleDocId(cleanId)) return;
  clearVotingMediaCache(cleanId);
  try {
    await deleteDoc(doc(db, 'voting_media', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `voting_media/${cleanId}`);
  }
}

export async function saveVotingConfigToFirestore(settings: {
  isOpen: boolean;
  manualPaused: boolean;
  opensAt: string | null;
  closesAt: string | null;
  eligibilityMode: EligibilityMode;
  theme?: Partial<VotingThemeConfig>;
}): Promise<void> {
  const uid = getRequiredAdminUid();
  const normalizedTheme = normalizeVotingTheme(settings.theme);

  const payload = {
    isOpen: Boolean(settings.isOpen),
    manualPaused: Boolean(settings.manualPaused),
    opensAt: (settings.opensAt ?? '').trim().slice(0, 64),
    closesAt: (settings.closesAt ?? '').trim().slice(0, 64),
    eligibilityMode: normalizeEligibilityMode(settings.eligibilityMode),
    themeLabel: normalizedTheme.label.slice(0, 100) || DEFAULT_VOTING_THEME.label,
    themeTitle: normalizedTheme.title.slice(0, 140) || DEFAULT_VOTING_THEME.title,
    themeAccentColor: sanitizeVotingHex(
      normalizedTheme.accentColor,
      DEFAULT_VOTING_THEME.accentColor
    ),
    themeSurfaceColor: sanitizeVotingHex(
      normalizedTheme.surfaceColor,
      DEFAULT_VOTING_THEME.surfaceColor
    ),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };

  try {
    await setDoc(doc(db, 'voting_config', 'settings'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'voting_config/settings');
  }
}

export async function upsertVotingFilmToFirestore(
  submission: Pick<
    AdminFilmSubmission,
    | 'id'
    | 'schoolName'
    | 'schoolLogoUrl'
    | 'title'
    | 'description'
    | 'thumbnailUrl'
    | 'videoUrl'
    | 'enabled'
    | 'displayOrder'
    | 'judgesScore'
  >
): Promise<void> {
  const uid = getRequiredAdminUid();
  if (!isValidRuleDocId(submission.id)) {
    throw new Error('Invalid submission ID for Firestore sync.');
  }

  const filmRef = doc(db, 'voting_films', submission.id);
  const scoreRef = doc(db, 'voting_film_scores', submission.id);
  const clampedScore = Number(
    Math.max(0, Math.min(100, Number(submission.judgesScore || 0))).toFixed(2)
  );
  const clampedOrder = Math.max(0, Math.min(1000, Math.round(submission.displayOrder || 0)));

  const commonFilmFields = {
    schoolName: (submission.schoolName || 'Participating School').trim().slice(0, 140),
    schoolLogoUrl: sanitizeRuleMediaUrl(submission.schoolLogoUrl),
    title: (submission.title || 'Untitled Film').trim().slice(0, 140),
    description: (submission.description ?? '').trim().slice(0, 500),
    thumbnailUrl: sanitizeRuleMediaUrl(submission.thumbnailUrl),
    videoUrl: sanitizeRuleMediaUrl(submission.videoUrl),
    enabled: Boolean(submission.enabled),
    displayOrder: clampedOrder,
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };

  try {
    const [filmSnap, scoreSnap] = await Promise.all([getDoc(filmRef), getDoc(scoreRef)]);
    const batch = writeBatch(db);

    if (filmSnap.exists()) {
      batch.update(filmRef, commonFilmFields);
    } else {
      batch.set(filmRef, {
        id: submission.id,
        ...commonFilmFields,
        createdAt: serverTimestamp(),
      });
    }

    if (scoreSnap.exists()) {
      batch.update(scoreRef, {
        judgesScore: clampedScore,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    } else {
      batch.set(scoreRef, {
        filmId: submission.id,
        judgesScore: clampedScore,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `voting_films/${submission.id}`);
  }
}

export async function deleteVotingFilmFromFirestore(filmId: string): Promise<void> {
  getRequiredAdminUid();
  if (!isValidRuleDocId(filmId)) return;

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'voting_film_scores', filmId));
    batch.delete(doc(db, 'voting_films', filmId));
    await batch.commit();
    const thumbId = `thumb_${filmId}`.slice(0, 128);
    clearVotingMediaCache(thumbId);
    await deleteDoc(doc(db, 'voting_media', thumbId)).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `voting_films/${filmId}`);
  }
}

export async function upsertVotingSchoolToFirestore(
  school: Pick<InvitedSchoolRecord, 'id' | 'schoolName' | 'logoUrl' | 'isEligible'>
): Promise<void> {
  const uid = getRequiredAdminUid();
  if (!isValidRuleDocId(school.id)) {
    throw new Error('Invalid school ID for Firestore sync.');
  }

  const cleanName = school.schoolName.trim().slice(0, 140);
  const normalizedName = normalizeSchoolKey(cleanName) || school.id;
  const schoolRef = doc(db, 'voting_schools', school.id);

  const commonFields = {
    schoolName: cleanName,
    normalizedName: normalizedName.slice(0, 140),
    logoUrl: sanitizeRuleMediaUrl(school.logoUrl),
    isEligible: Boolean(school.isEligible),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };

  try {
    const existing = await getDoc(schoolRef);
    if (existing.exists()) {
      await updateDoc(schoolRef, commonFields);
    } else {
      await setDoc(schoolRef, {
        id: school.id,
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `voting_schools/${school.id}`);
  }
}

export async function deleteVotingSchoolFromFirestore(schoolId: string): Promise<void> {
  getRequiredAdminUid();
  if (!isValidRuleDocId(schoolId)) return;

  try {
    await deleteDoc(doc(db, 'voting_schools', schoolId));
    const logoId = `logo_${schoolId}`.slice(0, 128);
    clearVotingMediaCache(logoId);
    await deleteDoc(doc(db, 'voting_media', logoId)).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `voting_schools/${schoolId}`);
  }
}

export async function syncAllVotingDataToFirestore(
  overview: AdminVotingOverview
): Promise<{ filmsSynced: number; schoolsSynced: number }> {
  const uid = getRequiredAdminUid();

  await saveVotingConfigToFirestore({
    isOpen: overview.settings.isOpen,
    manualPaused: overview.settings.manualPaused,
    opensAt: overview.settings.opensAt,
    closesAt: overview.settings.closesAt,
    eligibilityMode: overview.settings.eligibilityMode,
    theme: overview.settings.theme,
  });

  // Read existing doc IDs so updates preserve createdAt
  const [existingFilmSnap, existingScoreSnap, existingSchoolSnap] = await Promise.all([
    getDocs(query(collection(db, 'voting_films'), limit(250))),
    getDocs(query(collection(db, 'voting_film_scores'), limit(250))),
    getDocs(query(collection(db, 'voting_schools'), limit(300))),
  ]);

  const existingFilmIds = new Set(existingFilmSnap.docs.map((d) => d.id));
  const existingScoreIds = new Set(existingScoreSnap.docs.map((d) => d.id));
  const existingSchoolIds = new Set(existingSchoolSnap.docs.map((d) => d.id));

  const batch = writeBatch(db);
  let filmsSynced = 0;
  let schoolsSynced = 0;

  for (const sub of overview.submissions) {
    if (!isValidRuleDocId(sub.id)) continue;
    const filmRef = doc(db, 'voting_films', sub.id);
    const scoreRef = doc(db, 'voting_film_scores', sub.id);

    const commonFilmFields = {
      schoolName: (sub.schoolName || 'Participating School').trim().slice(0, 140),
      schoolLogoUrl: sanitizeRuleMediaUrl(sub.schoolLogoUrl),
      title: (sub.title || 'Untitled Film').trim().slice(0, 140),
      description: (sub.description ?? '').trim().slice(0, 500),
      thumbnailUrl: sanitizeRuleMediaUrl(sub.thumbnailUrl),
      videoUrl: sanitizeRuleMediaUrl(sub.videoUrl),
      enabled: Boolean(sub.enabled),
      displayOrder: Math.max(0, Math.min(1000, Math.round(sub.displayOrder || 0))),
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    };

    if (existingFilmIds.has(sub.id)) {
      batch.update(filmRef, commonFilmFields);
    } else {
      batch.set(filmRef, {
        id: sub.id,
        ...commonFilmFields,
        createdAt: serverTimestamp(),
      });
    }

    const clampedScore = Number(
      Math.max(0, Math.min(100, Number(sub.judgesScore || 0))).toFixed(2)
    );
    if (existingScoreIds.has(sub.id)) {
      batch.update(scoreRef, {
        judgesScore: clampedScore,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    } else {
      batch.set(scoreRef, {
        filmId: sub.id,
        judgesScore: clampedScore,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    }
    filmsSynced++;
  }

  for (const sch of overview.schools) {
    if (!isValidRuleDocId(sch.id)) continue;
    const schoolRef = doc(db, 'voting_schools', sch.id);
    const cleanName = sch.schoolName.trim().slice(0, 140);
    const normalizedName = (normalizeSchoolKey(cleanName) || sch.id).slice(0, 140);
    const commonSchoolFields = {
      schoolName: cleanName,
      normalizedName,
      logoUrl: sanitizeRuleMediaUrl(sch.logoUrl),
      isEligible: Boolean(sch.isEligible),
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    };

    if (existingSchoolIds.has(sch.id)) {
      batch.update(schoolRef, commonSchoolFields);
    } else {
      batch.set(schoolRef, {
        id: sch.id,
        ...commonSchoolFields,
        createdAt: serverTimestamp(),
      });
    }
    schoolsSynced++;
  }

  try {
    await batch.commit();
    return { filmsSynced, schoolsSynced };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'voting_films & voting_schools');
  }
}

export async function fetchVotingStateFromFirestore(): Promise<PublicVotingState | null> {
  try {
    const [configSnap, filmsSnap, schoolsSnap] = await Promise.all([
      getDoc(doc(db, 'voting_config', 'settings')),
      getDocs(
        query(collection(db, 'voting_films'), where('enabled', '==', true), limit(200))
      ),
      getDocs(
        query(collection(db, 'voting_schools'), where('isEligible', '==', true), limit(300))
      ),
    ]);

    if (!configSnap.exists() && filmsSnap.empty && schoolsSnap.empty) {
      return null;
    }

    const cfg = configSnap.exists()
      ? (configSnap.data() as {
          isOpen?: boolean;
          manualPaused?: boolean;
          opensAt?: string;
          closesAt?: string;
          eligibilityMode?: unknown;
          themeLabel?: string;
          themeTitle?: string;
          themeAccentColor?: string;
          themeSurfaceColor?: string;
        })
      : {};

    const opensAt = parseIsoOrNull(cfg.opensAt);
    const closesAt = parseIsoOrNull(cfg.closesAt);
    const manualPaused = Boolean(cfg.manualPaused);
    const isOpenFlag = Boolean(cfg.isOpen);

    const votingStatus: VotingWindowStatus = computeLiveVotingStatus({
      votingStatus: manualPaused
        ? 'disabled'
        : opensAt || closesAt || isOpenFlag
          ? 'open'
          : 'disabled',
      opensAt,
      closesAt,
      manualPaused,
    });

    const theme = normalizeVotingTheme({
      label: cfg.themeLabel,
      title: cfg.themeTitle,
      accentColor: cfg.themeAccentColor,
      surfaceColor: cfg.themeSurfaceColor,
    });

    const rawSchools: EligibleSchoolOption[] = [];
    schoolsSnap.forEach((d) => {
      const data = d.data() as {
        schoolName?: string;
        logoUrl?: string;
      };
      if (!data.schoolName) return;
      rawSchools.push({
        id: d.id,
        schoolName: data.schoolName,
        logoUrl: data.logoUrl || null,
      });
    });
    rawSchools.sort((a, b) => a.schoolName.localeCompare(b.schoolName));

    const eligibleSchools = await resolveMediaUrlsOnSchools(rawSchools);
    const schoolLogoByName = new Map<string, string>();
    for (const s of eligibleSchools) {
      if (s.logoUrl) {
        schoolLogoByName.set(normalizeSchoolKey(s.schoolName), s.logoUrl);
      }
    }

    const rawSubmissions: PublicFilmSubmission[] = [];
    filmsSnap.forEach((d) => {
      const data = d.data() as {
        schoolName?: string;
        schoolLogoUrl?: string;
        title?: string;
        description?: string;
        thumbnailUrl?: string;
        videoUrl?: string;
        displayOrder?: number;
      };
      if (!data.schoolName || !data.title) return;
      rawSubmissions.push({
        id: d.id,
        schoolName: data.schoolName,
        schoolLogoUrl: data.schoolLogoUrl || null,
        title: data.title,
        description: data.description ?? '',
        thumbnailUrl: data.thumbnailUrl || null,
        videoUrl: data.videoUrl || null,
        displayOrder: Number(data.displayOrder ?? 0),
      });
    });
    rawSubmissions.sort((a, b) => a.displayOrder - b.displayOrder || a.title.localeCompare(b.title));

    const resolvedSubmissions = await resolveMediaUrlsOnSubmissions(rawSubmissions);
    const submissions = resolvedSubmissions.map((s) => ({
      ...s,
      schoolLogoUrl:
        schoolLogoByName.get(normalizeSchoolKey(s.schoolName)) || s.schoolLogoUrl || null,
    }));

    return {
      votingStatus,
      isOpen: votingStatus === 'open',
      opensAt,
      closesAt,
      eligibilityMode: normalizeEligibilityMode(cfg.eligibilityMode),
      publicResultsVisible: false,
      publicResults: null,
      theme,
      eligibleSchools,
      submissions,
      session: {
        verified: false,
        maskedEmail: null,
        schoolName: null,
        hasVoted: false,
        votedFilmTitle: null,
        votedSchoolName: null,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'voting_config/settings');
  }
}
