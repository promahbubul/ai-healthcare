/**
 * Video visits happen on Google Meet. Only the two invited Google accounts
 * (doctor and patient) can join without knocking, so the email matters.
 */
import { Linking } from 'react-native';

import { USE_MOCK_API } from './api/client';
import type { VideoBlock } from './api/types';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const normalizeEmail = (e: string) => e.trim().toLowerCase();

/** null when it looks like a usable email */
export function videoEmailError(value: string): string | null {
  const v = normalizeEmail(value);
  if (!v) return 'Add the Google account email you will join with';
  if (!EMAIL.test(v) || v.length > 254) return 'This does not look like an email address';
  return null;
}

/** Gmail is always a Google account; other emails only if someone made a Google account with them. */
export const isGmail = (e: string) => /@(gmail|googlemail)\.com$/i.test(normalizeEmail(e));

export const BLOCK_TEXT: Record<VideoBlock, string> = {
  NOT_ONLINE: 'This is an in-person visit.',
  NOT_CONFIRMED: 'The appointment is not confirmed yet.',
  VISIT_ENDED: 'This visit is over.',
  TOO_EARLY: 'The call opens 15 minutes before the visit.',
  CALL_NOT_OPEN: 'Waiting for the doctor to open the call. You will get a notification.',
};

/**
 * Open the Meet link (the Meet app if installed, else the browser).
 * Demo mode has no real meetings: returns false so the caller can explain.
 */
export async function openMeet(url: string): Promise<boolean> {
  if (USE_MOCK_API) return false;
  await Linking.openURL(url);
  return true;
}
