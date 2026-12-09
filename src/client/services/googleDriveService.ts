import type { GoogleDrivePhotoItem } from '../../shared/types';
import { processBlobForAnalysis, type ProcessedImagePayload } from '../lib/imageUtils';

export class GoogleDriveAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'GoogleDriveAuthError';
    this.status = status;
  }
}

interface DriveListApiResponse {
  nextPageToken?: string;
  files?: {
    id?: string;
    name?: string;
    mimeType?: string;
    thumbnailLink?: string;
    webViewLink?: string;
    createdTime?: string;
    imageMediaMetadata?: {
      width?: number;
      height?: number;
    };
  }[];
  error?: {
    message?: string;
  };
}

export async function listGoogleDrivePhotos(params: {
  accessToken: string;
  query?: string;
  sourceSpace?: 'all' | 'photos' | 'drive';
  pageToken?: string;
}): Promise<{ files: GoogleDrivePhotoItem[]; nextPageToken?: string }> {
  const qParts = ["trashed = false", "mimeType contains 'image/'"];
  const trimmed = params.query?.trim();
  if (trimmed) {
    const escaped = trimmed.replace(/['\\]/g, '');
    if (escaped) {
      qParts.push(`name contains '${escaped}'`);
    }
  }

  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.searchParams.set('q', qParts.join(' and '));
  url.searchParams.set('pageSize', '24');
  url.searchParams.set('orderBy', 'modifiedTime desc');
  url.searchParams.set(
    'fields',
    'nextPageToken,files(id,name,mimeType,thumbnailLink,webViewLink,createdTime,imageMediaMetadata(width,height))',
  );
  if (params.sourceSpace === 'photos') {
    url.searchParams.set('spaces', 'photos');
  } else if (params.sourceSpace === 'drive') {
    url.searchParams.set('spaces', 'drive');
  } else {
    url.searchParams.set('spaces', 'drive,photos');
  }
  if (params.pageToken) {
    url.searchParams.set('pageToken', params.pageToken);
  }

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
    },
  });

  const data = (await res.json().catch(() => ({}))) as DriveListApiResponse;

  if (res.status === 401 || res.status === 403) {
    throw new GoogleDriveAuthError(
      data.error?.message || 'Google Drive access permission expired. Reconnect Google Drive to continue.',
      res.status,
    );
  }

  if (!res.ok) {
    throw new Error(data.error?.message || 'Unable to list photos from Google Drive right now.');
  }

  const files: GoogleDrivePhotoItem[] = (Array.isArray(data.files) ? data.files : [])
    .filter((f): f is NonNullable<typeof f> & { id: string; name: string } =>
      Boolean(f.id && f.name),
    )
    .map((f) => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType || 'image/jpeg',
      thumbnailLink: f.thumbnailLink,
      webViewLink: f.webViewLink,
      width: f.imageMediaMetadata?.width,
      height: f.imageMediaMetadata?.height,
      createdTime: f.createdTime,
    }));

  return {
    files,
    nextPageToken: data.nextPageToken,
  };
}

export async function fetchGoogleDrivePreviewUrl(
  accessToken: string,
  photo: GoogleDrivePhotoItem,
): Promise<string | null> {
  // Fetch authenticated thumbnail/image blob directly so Drive previews render cleanly
  const targetUrl =
    photo.thumbnailLink ||
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(photo.id)}?alt=media`;

  const res = await fetch(targetUrl, {
    headers: photo.thumbnailLink
      ? undefined
      : { Authorization: `Bearer ${accessToken}` },
  });

  if (res.ok) {
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  // Fallback to authenticated alt=media download if thumbnailLink failed
  const mediaRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(photo.id)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!mediaRes.ok) return null;
  const blob = await mediaRes.blob();
  return URL.createObjectURL(blob);
}

export async function importGoogleDrivePhotoForStudio(
  accessToken: string,
  photo: GoogleDrivePhotoItem,
): Promise<ProcessedImagePayload> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(photo.id)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (res.status === 401 || res.status === 403) {
    throw new GoogleDriveAuthError(
      'Google Drive permission expired. Reconnect Google Drive to import photos.',
      res.status,
    );
  }

  if (!res.ok) {
    throw new Error(`Could not download "${photo.name}" from Google Drive.`);
  }

  const blob = await res.blob();
  return processBlobForAnalysis(blob, photo.name);
}
