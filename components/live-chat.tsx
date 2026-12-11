'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PictureInPicture2, SendHorizontal, X } from 'lucide-react';
import {
  COMMENT_INTERVAL_MS,
  COMMENT_MAX,
  REACTION_EMOJI,
  REACTION_INTERVAL_MS,
  REACTION_LABEL,
  REACTION_TYPES,
  type LiveComment,
  type ReactionType,
} from '@/lib/live-feed-shared';

// The Firebase code is loaded only when the panel is shown.
const feed = () => import('@/lib/live-feed');

type Float = { id: string; emoji: string; left: number; drift: number };

export function LiveChat({ room, revision, isHost, ended, popout = false, onPopout, caption, wall = false, hidden = false, footer, open = true }: { room: string; revision: number; isHost: boolean; ended: boolean; open?: boolean; popout?: boolean; onPopout?: () => void; caption?: string; wall?: boolean; hidden?: boolean; footer?: ReactNode }) {
  const [comments, setComments] = useState<LiveComment[]>([]);
  const [floats, setFloats] = useState<Float[]>([]);
  const [totals, setTotals] = useState<Record<ReactionType, number>>({ heart: 0, clap: 0, like: 0, laugh: 0 });
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const CLOSED_TOAST = 'いまは回答の受付時間外です。受付が始まると送信できます。';
  function showToast(text: string, at: number) {
    setToast({ id: at, text });
    window.setTimeout(() => setToast((current) => (current && current.id === at ? null : current)), 2600);
  }
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const lastComment = useRef(0);
  const lastReaction = useRef(0);

  useEffect(() => {
    if (!room || !revision) return;
    let stopped = false;
    const releases: (() => void)[] = [];
    const keep = (release: () => void) => { if (stopped) release(); else releases.push(release); };
    feed().then(({ watchComments }) => watchComments(room, revision, (list) => { if (!stopped) setComments(list); })).then(keep).catch(() => { if (!stopped) setNotice('コメントを読み込めませんでした。'); });
    feed().then(({ watchReactions }) => watchReactions(
      room,
      revision,
      (event) => {
        if (stopped || !event.fresh) return;
        const float: Float = { id: event.id, emoji: REACTION_EMOJI[event.type], left: 12 + Math.random() * 70, drift: Math.round(Math.random() * 40 - 20) };
        setFloats((items) => [...items.slice(-24), float]);
        setTimeout(() => setFloats((items) => items.filter((item) => item.id !== float.id)), 2600);
      },
      isHost ? (next) => { if (!stopped) setTotals(next); } : undefined,
    )).then(keep).catch(() => {});
    return () => { stopped = true; releases.forEach((release) => release()); };
  }, [room, revision, isHost]);

  useEffect(() => {
    const list = listRef.current;
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
  }, [comments]);

  function onScroll() {
    const list = listRef.current;
    if (list) stickToBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  }

  async function submit(event: { preventDefault(): void }) {
    event.preventDefault();
    const now = Date.now();
    if (!open) { showToast(CLOSED_TOAST, now); return; }
    if (sending || !draft.trim()) return;
    if (now - lastComment.current < COMMENT_INTERVAL_MS) { setNotice('続けて送るには、少し待ってください。'); return; }
    setSending(true); setNotice('');
    try {
      await (await feed()).sendComment(room, revision, draft);
      lastComment.current = Date.now();
      setDraft('');
      stickToBottom.current = true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '送信できませんでした。');
    } finally {
      setSending(false);
    }
  }

  // event.timeStamp is used for the interval so no clock is read during render.
  async function tapReaction(type: ReactionType, at: number) {
    if (!open) { showToast(CLOSED_TOAST, at); return; }
    if (at - lastReaction.current < REACTION_INTERVAL_MS) return;
    lastReaction.current = at;
    try { await (await feed()).sendReaction(room, revision, type); } catch { /* a dropped reaction is not worth a message */ }
  }

  async function hide(id: string) {
    try { await (await feed()).hideComment(room, revision, id); } catch { setNotice('非表示にできませんでした。接続を確認してください。'); }
  }

  return (
    <section className={`live-chat ${isHost ? 'is-host' : 'is-guest'} ${popout ? 'is-popout' : ''} ${wall ? 'is-wall' : ''}`} aria-label="コメント">
      <div className="live-chat-head">
        <strong>コメント</strong>
        <span className="live-badge"><span />LIVE</span>
        {isHost && (
          <span className="live-totals" aria-label="リアクションの数">
            {REACTION_TYPES.map((type) => (
              <span key={type} title={REACTION_LABEL[type]}>{REACTION_EMOJI[type]}<b>{totals[type]}</b></span>
            ))}
          </span>
        )}
        {isHost && onPopout && !popout && (
          <button type="button" className="live-popout-button" onClick={onPopout} aria-label="コメント欄を小窓で表示" title="コメント欄を小窓で表示（スライドショーの上に浮かべられます）">
            <PictureInPicture2 size={16} />
          </button>
        )}
      </div>
      {popout && caption && <p className="live-popout-caption">{caption}</p>}
      <div className="live-chat-body">
        <div className="live-chat-list" ref={listRef} onScroll={onScroll} role="log" aria-live="polite">
          {hidden ? (
            <p className="live-chat-empty">コメントは非表示にしています。<br />参加者は書き込みを続けられます。</p>
          ) : comments.length === 0 ? (
            <p className="live-chat-empty">{ended ? 'コメントはありません。' : 'まだコメントはありません。'}<br />{!ended && (isHost ? '参加者のスマホから書き込めます。' : '最初のコメントをどうぞ。')}</p>
          ) : (
            comments.map((comment) => (
              <div key={comment.id} className={`live-comment ${comment.mine ? 'is-mine' : ''}`}>
                <p>{comment.mine && <span className="live-comment-me">あなた</span>}{comment.text}</p>
                {isHost && (
                  <button type="button" className="live-comment-hide" onClick={() => hide(comment.id)} aria-label="このコメントを非表示にする" title="このコメントを非表示にする">
                    <X size={15} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
        <div className="live-float-layer" aria-hidden="true">
          {floats.map((float) => (
            <span key={float.id} className="live-float" style={{ left: `${float.left}%`, ['--drift' as string]: `${float.drift}px` }}>{float.emoji}</span>
          ))}
        </div>
      </div>
      {!isHost && !ended && (
        <div className="live-chat-compose">
          <div className="live-reactions" aria-label="リアクション">
            {REACTION_TYPES.map((type) => (
              <button key={type} type="button" onClick={(event) => tapReaction(type, event.timeStamp)} aria-label={REACTION_LABEL[type]} title={REACTION_LABEL[type]}>{REACTION_EMOJI[type]}</button>
            ))}
          </div>
          <form className="live-chat-form" onSubmit={submit}>
            <input
              value={draft}
              maxLength={COMMENT_MAX}
              placeholder="コメントを書き込む…"
              aria-label="コメント"
              onChange={(e) => setDraft(e.target.value)}
              enterKeyHint="send"
            />
            <button type="submit" disabled={open && (sending || !draft.trim())} className={open ? '' : 'is-closed'} aria-label="送信"><SendHorizontal size={19} /></button>
          </form>
          <p className={`live-chat-note ${open ? '' : 'is-closed'}`}>{open ? (notice || `匿名で表示されます（${COMMENT_MAX}文字まで）`) : '受付が始まると、コメントを送信できます。'}</p>
          {toast && <p key={toast.id} className="live-chat-toast" role="alert">{toast.text}</p>}
        </div>
      )}
      {!isHost && ended && <p className="live-chat-note">コメントの受付は終了しました。</p>}
      {footer}
      {isHost && !popout && <p className="live-chat-note">{notice || (open ? '× で、そのコメントを全員の画面から消せます。' : '「回答を開始」を押すと、参加者がコメントを書き込めるようになります。')}</p>}
      {isHost && popout && notice && <p className="live-chat-note">{notice}</p>}
    </section>
  );
}
