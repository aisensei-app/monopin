'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCheck, LoaderCircle, Volume2, VolumeX } from 'lucide-react';
import { PinBoard } from '@/components/pin-board';
import { Wordmark } from '@/components/wordmark';
import type { Point } from '@/lib/pinboard';
import { useEventRoom } from '@/hooks/use-event-room';
import { roomFromLocation, cloudMode } from '@/lib/room-service';
import { QUESTION } from '@/lib/reactions';
import { trackEvent } from '@/components/analytics';
import { parseMoodLayout, type MoodPoint } from '@/components/mood-configurator';
import type { QuestionTemplate } from '@/lib/firebase-room-service';
import { playPinSound } from '@/lib/pin-sound';
import { LiveChat } from '@/components/live-chat';

export default function JoinPage() {
  const [room,setRoom] = useState<string | null>(null);
  const { data, error, mutate } = useEventRoom(room || '');
  const [pending, setPending] = useState<Point | null>(null);
  const [notice, setNotice] = useState('');
  const [muted, setMuted] = useState(false);
  const busy = useRef(false);
  const lastVote = useRef(0);
  useEffect(() => {const code=roomFromLocation();setRoom(code);if(code)trackEvent('join_room');}, []);
  useEffect(() => { setNotice(''); }, [data?.revision]);
  async function vote(point: Point) {
    const now = Date.now();
    if (busy.current || now - lastVote.current < 500 || !data || !room) return;

    lastVote.current = now;
    busy.current = true;
    setPending(point); setNotice('');
    try { await mutate({ action: 'vote', ...point, revision: data.revision }); if (data.soundEnabled && !muted) playPinSound(); trackEvent('place_pin'); }
    catch (err) { setNotice(err instanceof Error && err.message !== 'Failed to fetch' ? err.message : '送信できませんでした。もう一度お試しください。'); }
    finally { busy.current = false; setPending(null); }
  }
  const selected = data?.selected ?? null;
  const isComments = data?.template === 'comments';
  const moodPoints:MoodPoint[]|undefined = data?.template === 'mood' && data.layout ? parseMoodLayout(data.layout) : undefined;
  if (room === null) return <main className="student-shell"><div className="board-loading" role="status"><LoaderCircle className="spinning" size={24} />読み込んでいます…</div></main>;
  if (!room) return <main className="student-shell"><section className="student-card"><h1>参加用URLからお入りください</h1><p>主催者から届いたQRコードか、チャットに貼られた参加URLを開いてください。</p></section></main>;
  if (!data) return <main className="student-shell"><div className="board-loading" role="status">{error || <><LoaderCircle className="spinning" size={24} />読み込んでいます…</>}</div></main>;
  return (
    <main className="student-shell">
      <header className="student-header"><Wordmark href={typeof window === 'undefined' ? '#' : window.location.href} /><div className="student-header-actions"><span className={`connection ${data?.ended ? '' : data?.open === false ? 'is-closed' : 'is-open'}`}><span />{data?.ended ? '終了' : data?.open === false ? '回答受付終了' : '回答受付中'}</span>{data?.soundEnabled && <button type="button" className="sound-mute-button" aria-label={muted?'効果音を出す':'効果音を消す'} aria-pressed={muted} onClick={()=>setMuted(value=>!value)}>{muted?<VolumeX size={18}/>:<Volume2 size={18}/>}</button>}</div></header>
      <section className="student-card" aria-labelledby="question">
        <div className="question-index"><span>01</span> {data?.title || 'ピンで回答'}</div>
        <h1 id="question">{data?.question || QUESTION}</h1>
        {isComments ? <p className="student-instruction">コメント欄に書き込もう！</p> : <>
        <p className="student-instruction">{data?.template === 'choice' ? '気になるカードにピンを置こう！' : '画面をタップして、ピンしよう！'}</p>
        <PinBoard own={selected} pending={pending} onPlace={vote} disabled={pending !== null || !data || !room || !data.open || !!error} moodPoints={moodPoints} template={(data?.template as QuestionTemplate) || 'mood'} layout={data?.layout || ''} />
        <div className={`answer-status ${selected !== null ? 'is-sent' : ''}`} role="status" aria-live="polite">
          {pending !== null ? <><LoaderCircle className="spinning" size={22} />ピンを置いています…</> : error || notice ? <span>{notice || error}</span> : !data ? <><LoaderCircle className="spinning" size={22} />質問に接続しています…</> : data?.ended ? 'ご参加ありがとうございました。' : data?.open === false ? 'この質問の受付は終了しました。' : selected !== null ? <><CheckCheck size={24} />ピンを置きました</> : data?.template === 'choice' ? 'カードにピンを置いてください' : 'ボードの好きな場所をタップしてください'}
        </div>
        <p className="answer-hint">{data?.template === 'choice' ? (selected !== null ? '別の場所をタップすると、ピンが移動します。' : 'カードの中の好きな位置をタップして、ピンを置いてください。') : selected !== null ? '別の場所をタップすると、ピンが移動します。' : '境界の上でも、端でも、好きな場所に置けます。'}</p>
        </>}
        {isComments && cloudMode && <LiveChat key={data.revision} room={room} revision={data.revision} isHost={false} ended={data.ended === true} open={data.open === true} wall />}
      </section>
      {cloudMode && !isComments && <LiveChat key={data.revision} room={room} revision={data.revision} isHost={false} ended={data.ended === true} open={data.open === true} />}
      <footer className="student-footer">名前の入力は不要です。{isComments ? '先生の画面に、みんなのコメントが表示されます。' : '先生の画面には、みんなのピンが表示されます。'}</footer>
    </main>
  );
}
