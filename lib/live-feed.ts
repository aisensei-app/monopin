import { ref, push, update, remove, onChildAdded, onChildRemoved, onValue, query, limitToLast, serverTimestamp } from 'firebase/database';
import { services, identity } from './firebase-room-service';
import { containsNgWord } from './ng-words';

import { COMMENT_MAX, type LiveComment, type ReactionEvent, type ReactionType } from './live-feed-shared';

// Firebase push keys are ordered by time, so limitToLast() keeps the newest.
function newKey(path: string) {
  return push(ref(services().db, path)).key!;
}

export async function sendComment(room: string, revision: number, text: string) {
  const value = text.trim();
  if (!value) throw new Error('コメントを入力してください。');
  if (value.length > COMMENT_MAX) throw new Error(`コメントは${COMMENT_MAX}文字以内で入力してください。`);
  if (containsNgWord(value)) throw new Error('この内容は送信できません。表現を変えてください。');
  const user = await identity();
  const { db } = services();
  // The comment and the per-user clock are written together: the database
  // rules require both to carry the same server time, which enforces the
  // interval between comments on the server side.
  await update(ref(db, `rooms/${room}`), {
    [`comments/${revision}/${newKey(`rooms/${room}/comments/${revision}`)}`]: { uid: user.uid, text: value, createdAt: serverTimestamp() },
    [`clocks/comment/${user.uid}`]: serverTimestamp(),
  }).catch(() => {
    throw new Error('送信できませんでした。少し待ってから、もう一度お試しください。');
  });
}

export async function sendReaction(room: string, revision: number, type: ReactionType) {
  const user = await identity();
  const { db } = services();
  await update(ref(db, `rooms/${room}`), {
    [`reactions/${revision}/${newKey(`rooms/${room}/reactions/${revision}`)}`]: { uid: user.uid, type, createdAt: serverTimestamp() },
    [`clocks/reaction/${user.uid}`]: serverTimestamp(),
  });
}

export async function hideComment(room: string, revision: number, id: string) {
  const { db } = services();
  await remove(ref(db, `rooms/${room}/comments/${revision}/${id}`));
}

export async function watchComments(room: string, revision: number, onChange: (comments: LiveComment[]) => void) {
  const user = await identity();
  const { db } = services();
  const list = new Map<string, LiveComment>();
  const emit = () => onChange([...list.values()].filter((c) => !containsNgWord(c.text)).sort((a, b) => a.createdAt - b.createdAt));
  const feed = query(ref(db, `rooms/${room}/comments/${revision}`), limitToLast(100));
  const stopAdded = onChildAdded(feed, (snapshot) => {
    const value = snapshot.val() as { uid: string; text: string; createdAt: number } | null;
    if (!value || typeof value.text !== 'string') return;
    list.set(snapshot.key!, { id: snapshot.key!, text: value.text, createdAt: value.createdAt || 0, mine: value.uid === user.uid });
    emit();
  });
  const stopRemoved = onChildRemoved(feed, (snapshot) => {
    list.delete(snapshot.key!);
    emit();
  });
  emit();
  return () => { stopAdded(); stopRemoved(); };
}

// Reaction events: everyone gets the recent ones to animate. The host also
// gets the running totals for the current question.
export async function watchReactions(
  room: string,
  revision: number,
  onEvent: (event: ReactionEvent) => void,
  onTotals?: (totals: Record<ReactionType, number>) => void,
) {
  await identity();
  const { db } = services();
  let offset = 0;
  const stopOffset = onValue(ref(db, '.info/serverTimeOffset'), (snapshot) => { offset = Number(snapshot.val()) || 0; });
  const startedAt = Date.now();
  const totals: Record<ReactionType, number> = { heart: 0, clap: 0, like: 0, laugh: 0 };
  const path = ref(db, `rooms/${room}/reactions/${revision}`);
  const feed = onTotals ? path : query(path, limitToLast(30));
  const seen = new Set<string>();
  const stop = onChildAdded(feed, (snapshot) => {
    const value = snapshot.val() as { type: ReactionType; createdAt: number } | null;
    if (!value || !(value.type in totals) || seen.has(snapshot.key!)) return;
    seen.add(snapshot.key!);
    const serverNow = Date.now() + offset;
    const fresh = value.createdAt >= startedAt + offset - 1500 && value.createdAt >= serverNow - 4000;
    onEvent({ id: snapshot.key!, type: value.type, createdAt: value.createdAt, fresh });
    if (onTotals) { totals[value.type] += 1; onTotals({ ...totals }); }
  });
  onTotals?.({ ...totals });
  return () => { stop(); stopOffset(); };
}
