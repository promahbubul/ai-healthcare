/**
 * Video visits happen on Google Meet. The doctor makes the meeting in their own
 * Google account and hosts it; they let in only the patient's booking email.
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
  CALL_NOT_OPEN: 'Waiting for the doctor to start the call. You will get a notification.',
};

/** Opens a new meeting in the doctor's Google account (Meet app or browser). */
export const NEW_MEET_URL = 'https://meet.google.com/new';

export { parseMeetLink } from './meet-link';

/** Open a Meet link (the Meet app if installed, else the browser). */
export const openUrl = (url: string) => Linking.openURL(url);

/** Patient side: demo meetings are made up, so the caller explains instead of opening. */
export const isDemoMeeting = () => USE_MOCK_API;
