import { useState } from 'react';

import { DemoMeetDialog } from '@/components/video/video-email';
import { errorMessage } from '@/lib/api/client';
import type { VideoJoin } from '@/lib/api/types';
import { isDemoMeeting, openUrl } from '@/lib/video';

/**
 * Get the Meet link and open it. `dialog` must be rendered: in demo mode it
 * explains what would open instead of opening a made-up meeting.
 */
export function useVideoJoin(onError: (message: string) => void) {
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState<VideoJoin | null>(null);

  const join = async (getLink: () => Promise<VideoJoin>) => {
    setBusy(true);
    try {
      const r = await getLink();
      if (isDemoMeeting()) setDemo(r);
      else await openUrl(r.joinUrl);
      return true;
    } catch (e) {
      onError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const dialog = <DemoMeetDialog url={demo?.joinUrl ?? null} email={demo?.email ?? null} onDismiss={() => setDemo(null)} />;
  return { join, busy, dialog };
}
