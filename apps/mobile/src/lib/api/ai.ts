import { ApiError, apiRequest } from './client';

/**
 * AI assistant on the real API: the patient's AI consent (/ai/consent) and
 * chat conversations (/ai/conversations). The care tools (triage, medicine
 * check and guide, doctor match) are in ./endpoints.
 */

const enc = encodeURIComponent;

export type AiConsent = { granted: boolean; grantedAt: string | null; grantedVersion: string | null; currentVersion: string };

export type Citation = {
  sourceId: string;
  chunkId: string;
  title: string;
  publisher: string | null;
  sourceUrl: string | null;
  heading: string | null;
  quote: string;
};

export type Conversation = { id: string; title: string | null; status: 'ACTIVE' | 'ARCHIVED'; createdAt: string; updatedAt: string };

export type AiMessage =
  | { id: string; role: 'USER'; content: string; createdAt: string }
  | {
      id: string;
      role: 'ASSISTANT';
      content: string;
      createdAt: string;
      /** answer, insufficient, refuse, emergency, ... */
      kind: string | null;
      citations: Citation[];
      disclaimer: string;
      emergency?: { callNumber: string };
    };

export type ReportType = 'UNSAFE_ADVICE' | 'MISSED_EMERGENCY' | 'FABRICATED_CITATION' | 'PRIVACY' | 'WRONG_LANGUAGE' | 'OTHER';

/** The server refused because the patient has not accepted the AI terms yet. */
export const needsAiConsent = (err: unknown) => err instanceof ApiError && err.code === 'AI_CONSENT_REQUIRED';

export const aiApi = {
  consent: () => apiRequest<AiConsent>('GET', '/ai/consent'),
  grantConsent: () => apiRequest<AiConsent>('POST', '/ai/consent', { accept: true }),
  revokeConsent: () => apiRequest<AiConsent>('DELETE', '/ai/consent'),

  conversations: () => apiRequest<{ items: Conversation[] }>('GET', '/ai/conversations?status=ACTIVE&pageSize=50'),
  startConversation: (title?: string) => apiRequest<Conversation>('POST', '/ai/conversations', title ? { title: title.slice(0, 200) } : {}),
  messages: (id: string) => apiRequest<{ items: AiMessage[] }>('GET', `/ai/conversations/${enc(id)}/messages?pageSize=100`),
  send: (id: string, content: string) =>
    apiRequest<{ userMessage: AiMessage; assistantMessage: AiMessage }>('POST', `/ai/conversations/${enc(id)}/messages`, { content }),
  removeConversation: (id: string) => apiRequest<void>('DELETE', `/ai/conversations/${enc(id)}`),
  feedback: (messageId: string, rating: 1 | -1) => apiRequest('POST', `/ai/messages/${enc(messageId)}/feedback`, { rating }),
  report: (messageId: string, type: ReportType, details?: string) =>
    apiRequest('POST', `/ai/messages/${enc(messageId)}/report`, { type, ...(details ? { details } : {}) }),
};
