import { auth } from './firebase';

const MAX_INPUT_LOGO_BYTES = 5 * 1024 * 1024; // 5 MB raw upload allowance
const MAX_SVG_BYTES = 512 * 1024; // 512 KB for SVG markup
const MAX_ENCODED_DATA_URL_LENGTH = 700_000;
const MAX_LOGO_DIMENSION = 384; // Crisp 2x-ready crest size

export interface OptimizedLogoPayload {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml';
  dataBase64: string;
  previewDataUrl: string;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function isAcceptedLogoFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  if (
    mime === 'image/png' ||
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/webp' ||
    mime === 'image/svg+xml'
  ) {
    return true;
  }
  return /\.(png|jpe?g|webp|svg)$/i.test(file.name);
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode the selected image file.'));
    };
    img.src = objectUrl;
  });
}

export async function optimizeSchoolLogoFile(file: File): Promise<OptimizedLogoPayload> {
  if (!isAcceptedLogoFile(file)) {
    throw new Error('Please upload a PNG, JPG, WebP, or SVG image file.');
  }

  if (file.size === 0) {
    throw new Error('The selected image file is empty.');
  }

  if (file.size > MAX_INPUT_LOGO_BYTES) {
    throw new Error('Logo image must be 5 MB or smaller before optimization.');
  }

  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  if (isSvg) {
    if (file.size > MAX_SVG_BYTES) {
      throw new Error('SVG logo must be 512 KB or smaller.');
    }
    const text = (await file.text()).trim();
    const lowered = text.toLowerCase();
    if (
      !/<svg[\s>]/i.test(text) ||
      lowered.includes('<script') ||
      lowered.includes('javascript:') ||
      lowered.includes('<foreignobject') ||
      /\son[a-z]+\s*=/.test(lowered)
    ) {
      throw new Error('The selected file is not a valid or safe SVG graphic.');
    }
    const encoded = new TextEncoder().encode(text);
    const dataBase64 = uint8ArrayToBase64(encoded);
    const previewDataUrl = `data:image/svg+xml;base64,${dataBase64}`;
    if (previewDataUrl.length > MAX_ENCODED_DATA_URL_LENGTH) {
      throw new Error('SVG logo exceeds the maximum cloud storage limit. Please simplify it.');
    }
    return {
      mimeType: 'image/svg+xml',
      dataBase64,
      previewDataUrl,
    };
  }

  const img = await loadImageFromFile(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('Selected image has invalid dimensions.');
  }

  const scale = Math.min(1, MAX_LOGO_DIMENSION / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image optimization.');
  }

  ctx.clearRect(0, 0, targetWidth, targetHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let dataUrl = '';
  let outputMime: 'image/webp' | 'image/png' | 'image/jpeg' = 'image/webp';

  for (const quality of [0.88, 0.76, 0.62, 0.48]) {
    const candidate = canvas.toDataURL('image/webp', quality);
    if (candidate.startsWith('data:image/webp;base64,') && candidate.length <= MAX_ENCODED_DATA_URL_LENGTH) {
      dataUrl = candidate;
      outputMime = 'image/webp';
      break;
    }
  }

  if (!dataUrl) {
    const pngCandidate = canvas.toDataURL('image/png');
    if (pngCandidate.startsWith('data:image/png;base64,') && pngCandidate.length <= MAX_ENCODED_DATA_URL_LENGTH) {
      dataUrl = pngCandidate;
      outputMime = 'image/png';
    }
  }

  if (!dataUrl) {
    const jpegCandidate = canvas.toDataURL('image/jpeg', 0.75);
    if (jpegCandidate.length <= MAX_ENCODED_DATA_URL_LENGTH) {
      dataUrl = jpegCandidate;
      outputMime = 'image/jpeg';
    }
  }

  const base64 = dataUrl.split(',')[1] || '';
  if (!base64) {
    throw new Error('Logo image is too large to save to Cloud storage. Please use a smaller image.');
  }

  return {
    mimeType: outputMime,
    dataBase64: base64,
    previewDataUrl: dataUrl,
  };
}

export async function uploadSchoolLogo(schoolId: string, file: File): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator authentication is required to upload a school logo.');
  }

  const optimized = await optimizeSchoolLogoFile(file);
  const token = await user.getIdToken();
  const res = await fetch(`/api/admin/schools/${encodeURIComponent(schoolId)}/logo`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      mimeType: optimized.mimeType,
      dataBase64: optimized.dataBase64,
    }),
  });

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    logoUrl?: string;
    error?: string;
  } | null;

  if (!res.ok || !data?.ok || !data.logoUrl) {
    throw new Error(data?.error || `Failed to upload school logo (${res.status}).`);
  }

  return data.logoUrl;
}

export async function deleteSchoolLogoAsset(schoolId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator authentication is required to remove a school logo.');
  }

  const token = await user.getIdToken();
  const res = await fetch(`/api/admin/schools/${encodeURIComponent(schoolId)}/logo`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok && res.status !== 404) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || `Failed to remove school logo (${res.status}).`);
  }
}
