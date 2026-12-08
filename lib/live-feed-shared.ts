// Constants and types shared by the live comment UI and the Firebase feed.
// Kept separate so the UI can load the Firebase code lazily.
export const COMMENT_MAX = 60;
export const COMMENT_INTERVAL_MS = 3000;
export const REACTION_INTERVAL_MS = 500;
export const REACTION_TYPES = ['heart', 'clap', 'like', 'laugh'] as const;
export type ReactionType = (typeof REACTION_TYPES)[number];
export const REACTION_EMOJI: Record<ReactionType, string> = { heart: '❤️', clap: '👏', like: '👍', laugh: '😂' };
export const REACTION_LABEL: Record<ReactionType, string> = { heart: 'ハート', clap: '拍手', like: 'いいね', laugh: '笑い' };

export type LiveComment = { id: string; text: string; createdAt: number; mine: boolean };
export type ReactionEvent = { id: string; type: ReactionType; createdAt: number; fresh: boolean };
