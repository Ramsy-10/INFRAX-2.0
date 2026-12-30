import { auth } from './firebase';

export interface StoredPdfRecord {
  id: string;
  title: string;
  description: string;
  scope: 'competition' | 'general';
  competitionId: string;
  fileName: string;
  filename: string;
  fileSize: number;
  sizeBytes: number;
  mimeType: 'application/pdf';
  chunkCount: number;
  uploadedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface UploadPdfDocumentParams {
  id?: string;
  title: string;
  description?: string;
  scope?: 'competition' | 'general';
  competitionId?: string;
  file: File;
  existingChunkCount?: number;
}

export interface UpdatePdfMetadataParams {
  id: string;
  title: string;
  description?: string;
  scope?: 'competition' | 'general';
  competitionId?: string;
  existing?: unknown;
}

function emitSiteDataRefresh(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('infrax-site-data-updated'));
  }
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator authentication required. Please sign in again.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

function mapStoredRecord(raw: Record<string, unknown>): StoredPdfRecord {
  const size =
    typeof raw.fileSize === 'number'
      ? raw.fileSize
      : typeof raw.sizeBytes === 'number'
        ? raw.sizeBytes
        : Number(raw.file_size ?? 0) || 0;
  const fname = String(raw.fileName ?? raw.filename ?? 'document.pdf');
  const scope = raw.scope === 'general' ? 'general' : 'competition';
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    scope,
    competitionId: scope === 'general' ? '' : String(raw.competitionId ?? raw.competition_id ?? ''),
    fileName: fname,
    filename: fname,
    fileSize: size,
    sizeBytes: size,
    mimeType: 'application/pdf',
    chunkCount: Math.max(1, Number(raw.chunkCount ?? raw.chunk_count ?? 1) || 1),
    uploadedBy: String(raw.uploadedBy ?? raw.uploaded_by ?? ''),
    createdAt: String(raw.createdAt ?? raw.created_at ?? ''),
    updatedAt: String(raw.updatedAt ?? raw.updated_at ?? raw.createdAt ?? ''),
  };
}

export async function uploadAndStorePdf(
  docId: string,
  title: string,
  file: File,
  meta?: {
    description?: string;
    scope?: 'competition' | 'general';
    competitionId?: string;
    chunkCount?: number;
  }
): Promise<StoredPdfRecord> {
  const cleanId = docId.trim();
  const cleanTitle = title.trim();
  if (!cleanId || !cleanTitle) {
    throw new Error('Document ID and title are required.');
  }
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Only PDF guideline documents are supported.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('PDF file size must not exceed 10 MB.');
  }

  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (e) => reject(e);
    reader.readAsDataURL(file);
  });

  const scope = meta?.scope === 'general' ? 'general' : 'competition';
  const competitionId = scope === 'general' ? '' : (meta?.competitionId ?? '').trim();

  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/documents', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: cleanId,
      title: cleanTitle,
      description: (meta?.description ?? '').trim(),
      scope,
      competitionId,
      fileName: file.name,
      filename: file.name,
      chunkCount: Math.max(1, meta?.chunkCount ?? 1),
      dataBase64: base64Data,
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Unable to store PDF guideline document.');
  }

  emitSiteDataRefresh();

  if (data.document) {
    return mapStoredRecord(data.document as Record<string, unknown>);
  }
  const list = ((data.documents ?? []) as Record<string, unknown>[]).map(mapStoredRecord);
  const found = list.find((d) => d.id === cleanId);
  if (found) return found;

  return {
    id: cleanId,
    title: cleanTitle,
    description: (meta?.description ?? '').trim(),
    scope,
    competitionId,
    fileName: file.name,
    filename: file.name,
    fileSize: file.size,
    sizeBytes: file.size,
    mimeType: 'application/pdf',
    chunkCount: Math.max(1, meta?.chunkCount ?? 1),
    uploadedBy: auth.currentUser?.uid ?? '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function uploadPdfDocument(
  idOrParams: UploadPdfDocumentParams | File | string,
  titleOrFile?: string | File,
  maybeFile?: File
): Promise<string> {
  let docId = '';
  let title = '';
  let file: File | undefined;
  let description = '';
  let scope: 'competition' | 'general' = 'competition';
  let competitionId = '';
  let chunkCount = 1;

  if (idOrParams instanceof File) {
    file = idOrParams;
    title = typeof titleOrFile === 'string' && titleOrFile.trim() ? titleOrFile.trim() : file.name;
    docId = `doc_${Date.now().toString(36)}`;
  } else if (idOrParams && typeof idOrParams === 'object') {
    const scopeVal = idOrParams.scope === 'general' ? 'general' : 'competition';
    scope = scopeVal;
    competitionId = scopeVal === 'general' ? '' : (idOrParams.competitionId || '').trim();
    docId = (idOrParams.id || '').trim() || `doc_${Date.now().toString(36)}`;
    title = (idOrParams.title || '').trim() || idOrParams.file.name;
    description = (idOrParams.description || '').trim();
    chunkCount = Math.max(1, idOrParams.existingChunkCount ?? 1);
    file = idOrParams.file;
  } else if (typeof idOrParams === 'string' && titleOrFile instanceof File) {
    docId = idOrParams.trim() || `doc_${Date.now().toString(36)}`;
    file = titleOrFile;
    title = file.name;
  } else if (
    typeof idOrParams === 'string' &&
    typeof titleOrFile === 'string' &&
    maybeFile instanceof File
  ) {
    docId = idOrParams.trim() || `doc_${Date.now().toString(36)}`;
    title = titleOrFile.trim() || maybeFile.name;
    file = maybeFile;
  }

  if (!file) {
    throw new Error('Please select a PDF file to upload.');
  }

  const rec = await uploadAndStorePdf(docId, title, file, {
    description,
    scope,
    competitionId,
    chunkCount,
  });
  return rec.id;
}

export async function fetchAllStoredPdfs(): Promise<StoredPdfRecord[]> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/documents', {
    headers,
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({ documents: [] }));
  return Array.isArray(data.documents)
    ? (data.documents as Record<string, unknown>[]).map(mapStoredRecord)
    : [];
}

export async function deleteStoredPdf(
  docIdOrRec: string | { id: string },
  _title = ''
): Promise<void> {
  const docId = typeof docIdOrRec === 'string' ? docIdOrRec : docIdOrRec.id;
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/documents/${encodeURIComponent(docId)}`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.error || 'Unable to delete document.');
  }
  emitSiteDataRefresh();
}

export const deletePdfDocument = deleteStoredPdf;

export async function updatePdfMetadata(
  docIdOrParams: UpdatePdfMetadataParams | string,
  maybeTitle?: string
): Promise<StoredPdfRecord> {
  const params: UpdatePdfMetadataParams =
    typeof docIdOrParams === 'string'
      ? { id: docIdOrParams, title: maybeTitle ?? '' }
      : docIdOrParams;

  const cleanId = params.id.trim();
  const cleanTitle = params.title.trim();
  if (!cleanId || !cleanTitle) {
    throw new Error('Document ID and title are required.');
  }

  const headers = await getAdminAuthHeaders();
  const scope = params.scope === 'general' ? 'general' : 'competition';
  const res = await fetch(`/api/admin/documents/${encodeURIComponent(cleanId)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      title: cleanTitle,
      description: (params.description ?? '').trim(),
      scope,
      competitionId: scope === 'general' ? '' : (params.competitionId ?? '').trim(),
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok || !data.document) {
    throw new Error(data?.error || 'Unable to update PDF metadata.');
  }

  emitSiteDataRefresh();
  return mapStoredRecord(data.document as Record<string, unknown>);
}

export async function downloadStoredPdf(
  docIdOrRec: string | { id: string; title?: string },
  title?: string
): Promise<void> {
  const docId = typeof docIdOrRec === 'string' ? docIdOrRec : docIdOrRec.id;
  const docTitle = typeof docIdOrRec === 'object' ? docIdOrRec.title : title;
  const url = `/api/documents/${encodeURIComponent(docId)}/download`;
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.download = `${docTitle ? docTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_') : docId}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
