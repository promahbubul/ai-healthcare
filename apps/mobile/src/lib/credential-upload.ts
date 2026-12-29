/**
 * Application papers (BMDC certificate, NID front and back, specialist degree):
 * pick (camera or file), then upload in the backend's three steps:
 * start (server gives signed upload instructions) → POST the file straight to
 * storage → complete (server checks the file's real type and size).
 */
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { ApiError, USE_MOCK_API } from './api/client';
import { practiceApi } from './api/practice';
import { receiveFile } from './api/practice-mock';
import type { CredentialMime, DocumentKind, UploadedDocument } from './api/practice-types';

export const MAX_CERT_MB = 10;
const MAX_BYTES = MAX_CERT_MB * 1024 * 1024;
const ACCEPTED: CredentialMime[] = ['application/pdf', 'image/jpeg', 'image/png'];

export type PickedFile = {
  uri: string;
  name: string;
  mimeType: CredentialMime;
  sizeBytes: number;
  /** web only: the browser File to send */
  file?: File;
};

export class PickError extends Error {}

function mimeFrom(name: string, declared?: string | null): CredentialMime | null {
  const m = declared?.toLowerCase();
  if (m === 'image/jpg') return 'image/jpeg';
  if (m && (ACCEPTED as string[]).includes(m)) return m as CredentialMime;
  const ext = name.toLowerCase().split('.').pop();
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  return null;
}

async function sizeOf(uri: string, known?: number | null, file?: File) {
  if (known && known > 0) return known;
  if (file) return file.size;
  try {
    return (await (await fetch(uri)).blob()).size;
  } catch {
    return 0;
  }
}

async function toPicked(a: { uri: string; name: string; mimeType?: string | null; size?: number | null; file?: File }): Promise<PickedFile> {
  const mimeType = mimeFrom(a.name, a.mimeType);
  if (!mimeType) throw new PickError('Use a PDF, JPG or PNG file.');
  const sizeBytes = await sizeOf(a.uri, a.size, a.file);
  if (!sizeBytes) throw new PickError('Could not read this file. Try another one.');
  if (sizeBytes > MAX_BYTES) throw new PickError(`This file is larger than ${MAX_CERT_MB} MB. Use a smaller photo or PDF.`);
  return { uri: a.uri, name: a.name, mimeType, sizeBytes, file: a.file };
}

/** PDF or image from the phone's files. null = cancelled. */
export async function pickCertificateFile(): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ACCEPTED, copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets[0]) return null;
  const a = res.assets[0];
  return toPicked({ uri: a.uri, name: a.name, mimeType: a.mimeType, size: a.size, file: a.file });
}

/** Photo with the camera (phones only). null = cancelled. */
export async function takeCertificatePhoto(): Promise<PickedFile | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new PickError('Allow camera access in Settings to take a photo, or choose a file instead.');
  // quality < 1 makes the camera save a JPEG, never HEIC
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (res.canceled || !res.assets[0]) return null;
  const a = res.assets[0];
  return toPicked({ uri: a.uri, name: a.fileName ?? `certificate-${Date.now()}.jpg`, mimeType: a.mimeType ?? 'image/jpeg', size: a.fileSize, file: a.file });
}

export const canUseCamera = Platform.OS !== 'web';

/** the server's signed upload instructions (POST the file with these fields) */
export type UploadInstructions = { url: string; method: string; fields: Record<string, string>; fileField: string };

/** Send a picked file straight to storage, as the server's instructions say. */
export async function sendToStorage(upload: UploadInstructions, f: PickedFile, maxMb = MAX_CERT_MB) {
  const form = new FormData();
  for (const [k, v] of Object.entries(upload.fields)) form.append(k, v);
  if (Platform.OS === 'web') {
    const blob = f.file ?? (await (await fetch(f.uri)).blob());
    form.append(upload.fileField, blob, f.name);
  } else {
    // React Native reads the file from its uri
    form.append(upload.fileField, { uri: f.uri, name: f.name, type: f.mimeType } as unknown as Blob);
  }
  let res: Response;
  try {
    res = await fetch(upload.url, { method: upload.method, body: form });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not upload. Check your internet connection and try again.');
  }
  if (!res.ok) throw new ApiError(res.status, 'UPLOAD_FAILED', res.status === 413 ? `The file is larger than ${maxMb} MB.` : 'The upload failed. Please try again.');
}

/** Upload a paper for the application under review (it must be PENDING). */
export async function uploadDocument(kind: DocumentKind, f: PickedFile): Promise<UploadedDocument> {
  const { upload } = await practiceApi.startDocumentUpload(kind, { mimeType: f.mimeType, sizeBytes: f.sizeBytes });

  if (USE_MOCK_API) await receiveFile(f.sizeBytes, kind);
  else await sendToStorage(upload, f);

  return practiceApi.completeDocumentUpload(kind);
}

export const uploadCertificate = (f: PickedFile) => uploadDocument('BMDC_CERTIFICATE', f);

export const formatBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
