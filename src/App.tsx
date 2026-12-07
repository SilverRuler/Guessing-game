import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Gamepad2,
  Dices,
  Users,
  Clock,
  ShieldAlert,
  Crown,
  Flame,
  AlertTriangle,
  CheckCircle2,
  Skull,
  Send,
  Volume2,
  VolumeX,
  Lock,
  LogOut,
  ShieldCheck,
  Bot,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Eye,
  X,
  Zap,
  Ticket,
} from 'lucide-react';
import {
  ChatMessage,
  FinishedSummary,
  GameStatePayload,
  GameType,
  NumberBucket,
} from './types';
import { sfx } from './sound';

const WINNER_URL = 'https://win.silverruler.cloud';
const GACHA_URL = 'https://gacha2.silverruler.cloud';

const RPS_OPTIONS = [
  { num: 1, emoji: '✌️', name: '가위', label: '✌️ 가위', hint: '보(✋)에 승리' },
  { num: 2, emoji: '✊', name: '바위', label: '✊ 바위', hint: '가위(✌️)에 승리' },
  { num: 3, emoji: '✋', name: '보', label: '✋ 보', hint: '바위(✊)에 승리' },
] as const;

function getRpsLabel(num: number | null | undefined): string {
  const found = RPS_OPTIONS.find((o) => o.num === num);
  return found ? found.label : String(num ?? '');
}

const BLUFF_PRESETS_NUMBER = [
  '나 1 간다ㅋㅋ',
  '이번엔 진짜 2 고름',
  '다들 1 피해서 내가 1 먹음',
  '3이 안전빵 아님?',
  '서든데스 가자🔥',
];

const BLUFF_PRESETS_RPS = [
  '나 가위 낸다ㅋㅋ✌️',
  '바위로 찍어누른다✊',
  '무조건 보자기✋',
  '심리전 들어간다🔥',
  '데스매치 가자⚡',
];

function formatCountdownMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatKstTime(ts: number): string {
  const d = new Date(ts + 9 * 3600 * 1000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}`;
}

const RevealGrid: React.FC<{
  buckets: NumberBucket[];
  title?: string;
  gameType?: GameType;
}> = ({ buckets, title, gameType = 'number' }) => {
  if (gameType === 'solo' || !buckets || buckets.length === 0) return null;

  if (gameType === 'rps') {
    return (
      <div className="space-y-2.5">
        {title && <div className="text-xs font-black text-slate-300">{title}</div>}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          {buckets.map((b) => {
            const opt = RPS_OPTIONS.find((o) => o.num === b.number);
            const isWinner = b.status === 'winner';
            const isDup = b.status === 'duplicate';
            const isLost = b.status === 'unique_lost';

            return (
              <div
                key={b.number}
                className={`p-3 sm:p-4 rounded-2xl border transition-all text-center space-y-2 ${
                  isWinner
                    ? 'bg-gradient-to-br from-amber-500/30 via-yellow-500/20 to-orange-500/25 border-amber-400 shadow-lg shadow-amber-500/25 ring-2 ring-amber-300/60'
                    : isDup
                    ? 'bg-amber-950/50 border-amber-400/70'
                    : isLost
                    ? 'bg-slate-900/90 border-rose-500/40'
                    : 'bg-slate-950/60 border-slate-800/80 opacity-55'
                }`}
              >
                <div className="text-3xl sm:text-4xl leading-none">{opt?.emoji || b.number}</div>
                <div className="text-xs sm:text-sm font-black text-white">{opt?.name || b.label}</div>
                <div className="flex justify-center">
                  {isWinner && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black">
                      <Crown className="w-3 h-3" />
                      승리
                    </span>
                  )}
                  {isDup && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[10px] font-black">
                      🤝 무승부
                    </span>
                  )}
                  {isLost && (
                    <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] font-bold">
                      패배
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap justify-center gap-1 min-h-[22px]">
                  {b.members.length === 0 ? (
                    <span className="text-[10px] text-slate-600">-</span>
                  ) : (
                    b.members.map((m) => (
                      <span
                        key={m}
                        className={`px-2 py-0.5 rounded-md text-[10px] sm:text-xs font-black truncate max-w-full ${
                          isWinner
                            ? 'bg-amber-300 text-slate-950'
                            : isDup
                            ? 'bg-amber-500/25 text-amber-100 border border-amber-400/40'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {m}
                      </span>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {title && <div className="text-xs font-black text-slate-300">{title}</div>}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {buckets.map((b) => {
          const isWinner = b.status === 'winner';
          const isDup = b.status === 'duplicate';
          const isLost = b.status === 'unique_lost';

          return (
            <div
              key={b.number}
              className={`p-2.5 sm:p-3.5 rounded-2xl border transition-all relative overflow-hidden ${
                isWinner
                  ? 'bg-gradient-to-br from-amber-500/30 via-yellow-500/20 to-orange-500/25 border-amber-400 shadow-lg shadow-amber-500/25 ring-2 ring-amber-300/60'
                  : isDup
                  ? 'bg-rose-950/50 border-rose-500/60'
                  : isLost
                  ? 'bg-slate-900/90 border-cyan-500/35'
                  : 'bg-slate-950/60 border-slate-800/80 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <span
                  className={`text-xl sm:text-2xl font-black font-mono leading-none ${
                    isWinner
                      ? 'text-amber-300'
                      : isDup
                      ? 'text-rose-400'
                      : isLost
                      ? 'text-cyan-300'
                      : 'text-slate-600'
                  }`}
                >
                  {b.number}
                </span>
                {isWinner && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black">
                    <Crown className="w-3 h-3" />
                    우승
                  </span>
                )}
                {isDup && (
                  <span className="px-1.5 py-0.5 rounded-md bg-rose-500/25 border border-rose-400/50 text-rose-200 text-[10px] font-black">
                    💥 중복
                  </span>
                )}
                {isLost && (
                  <span className="px-1.5 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-[10px] font-bold">
                    단독
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1 min-h-[22px]">
                {b.members.length === 0 ? (
                  <span className="text-[10px] text-slate-600">-</span>
                ) : (
                  b.members.map((m) => (
                    <span
                      key={m}
                      className={`px-1.5 py-0.5 rounded-md text-[10px] sm:text-xs font-black truncate max-w-full ${
                        isWinner
                          ? 'bg-amber-300 text-slate-950'
                          : isDup
                          ? 'bg-rose-500/20 text-rose-200 border border-rose-400/40 line-through decoration-rose-400'
                          : 'bg-slate-800 text-slate-200'
                      }`}
                    >
                      {m}
                    </span>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default function App() {
  const [connected, setConnected] = useState(false);
  const [game, setGame] = useState<GameStatePayload | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  const [selectedNick, setSelectedNick] = useState<string>('');
  const [draftPick, setDraftPick] = useState<number | null>(null);
  const [errorToast, setErrorToast] = useState<string>('');
  const [muted, setMuted] = useState(false);

  // Chat & History
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [history, setHistory] = useState<FinishedSummary[]>([]);
  const chatListRef = useRef<HTMLDivElement>(null);

  // Admin state
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [adminIdInput, setAdminIdInput] = useState('');
  const [adminPwInput, setAdminPwInput] = useState('');
  const [adminAuthError, setAdminAuthError] = useState('');
  const [adminWaitSec, setAdminWaitSec] = useState<number>(60);

  const wsRef = useRef<WebSocket | null>(null);
  const gameRef = useRef<GameStatePayload | null>(null);
  const lastPhaseRef = useRef<string>('IDLE');
  const lastUrgentSecRef = useRef<number>(-1);
  const celebratedRoundRef = useRef<string | null>(null);

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  const showToast = useCallback((msg: string) => {
    setErrorToast(msg);
    setTimeout(() => {
      setErrorToast((cur) => (cur === msg ? '' : cur));
    }, 4500);
  }, []);

  const fetchHistory = useCallback(async () => {
    try {
      const resp = await fetch(`/api/history?_t=${Date.now()}`, { cache: 'no-store' });
      const data = await resp.json();
      if (data?.ok && Array.isArray(data.history)) {
        setHistory(data.history);
      }
    } catch {}
  }, []);

  // 초기 닉네임 및 관리자 세션 복원
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramMember = params.get('member');
    if (paramMember) {
      setSelectedNick(paramMember);
      try {
        localStorage.setItem('aial_gacha_member', paramMember);
      } catch {}
      window.history.replaceState({}, '', window.location.pathname);
    } else {
      try {
        const saved = localStorage.getItem('aial_gacha_member');
        if (saved) setSelectedNick(saved);
      } catch {}
    }

    fetchHistory();
  }, [fetchHistory]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  // WebSocket 연결 및 자동 재연결
  useEffect(() => {
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        // 저장된 관리자 자격이 있으면 자동 재인증
        try {
          const aid = sessionStorage.getItem('aial_admin_id') || localStorage.getItem('aial_admin_id');
          const apw = sessionStorage.getItem('aial_admin_pw') || localStorage.getItem('aial_admin_pw');
          if (aid && apw) {
            ws.send(JSON.stringify({ type: 'admin_auth', adminId: aid, adminPw: apw }));
          }
        } catch {}
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'init') {
            setGame(msg.state);
            setClockOffset(msg.state.serverNow - Date.now());
            if (Array.isArray(msg.chat)) setChatMessages(msg.chat);
          } else if (msg.type === 'state') {
            setGame(msg.state);
            setClockOffset(msg.state.serverNow - Date.now());
          } else if (msg.type === 'online_count') {
            setGame((prev) =>
              prev ? { ...prev, onlineConnections: msg.onlineConnections } : prev
            );
          } else if (msg.type === 'chat_message' && msg.message) {
            setChatMessages((prev) => [...prev.slice(-79), msg.message]);
          } else if (msg.type === 'pick_confirmed') {
            sfx.lockIn();
            setDraftPick(msg.number);
          } else if (msg.type === 'eliminated_notice') {
            sfx.eliminated();
            showToast(`💀 탈락 처리되었습니다: ${msg.reason}`);
          } else if (msg.type === 'kicked') {
            sfx.eliminated();
            showToast(msg.message || '강제 퇴장되었습니다.');
          } else if (msg.type === 'admin_auth_result') {
            setIsAdmin(Boolean(msg.ok));
          } else if (msg.type === 'error' && msg.message) {
            showToast(msg.message);
          }
        } catch {}
      };

      ws.onclose = () => {
        setConnected(false);
        if (!closed) {
          reconnectTimer = setTimeout(connect, 1800);
        }
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {}
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      try {
        wsRef.current?.close();
      } catch {}
    };
  }, [showToast]);

  // 200ms UI 타이머 틱
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  // 채팅 자동 스크롤
  useEffect(() => {
    if (chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [chatMessages]);

  // 첫 사용자 인터랙션 시 브라우저 오디오 자동재생 잠금 해제 + 언마운트 시 사운드 정리
  useEffect(() => {
    const onInteract = () => sfx.unlock();
    window.addEventListener('pointerdown', onInteract, { passive: true });
    window.addEventListener('keydown', onInteract, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onInteract);
      window.removeEventListener('keydown', onInteract);
      sfx.stopAllTracks();
    };
  }, []);

  // 단계 전환 사운드(5sec_count.mp3 / ggame_bgm.mp3) & 우승 폭죽 & 기록 갱신
  useEffect(() => {
    if (!game) return;
    const prev = lastPhaseRef.current;
    if (prev !== game.phase) {
      lastPhaseRef.current = game.phase;
      setDraftPick(null);
      if (game.phase === 'WARNING') {
        sfx.playFiveSecCountdown();
      } else if (game.phase === 'PICKING') {
        sfx.stopFiveSecCountdown();
        sfx.startBgm();
      } else if (game.phase === 'COLLISION') {
        sfx.stopFiveSecCountdown();
        sfx.startBgm();
        sfx.collision();
      } else if (game.phase === 'FINISHED') {
        sfx.stopAllTracks();
        fetchHistory();
        const summary = game.lastFinishedSummary;
        if (
          summary &&
          summary.outcome === 'WINNER' &&
          celebratedRoundRef.current !== summary.roundId
        ) {
          celebratedRoundRef.current = summary.roundId;
          sfx.win();
          confetti({
            particleCount: 90,
            spread: 70,
            origin: { y: 0.55 },
          });
        }
      } else {
        sfx.stopAllTracks();
      }
    }
  }, [game, fetchHistory]);

  // 핵심 보안/규칙: 마감 후(WARNING / PICKING / COLLISION) 새로고침·화면 이탈 즉시 OUT!
  useEffect(() => {
    const isActivePlayer = () => {
      const g = gameRef.current;
      if (!g || !g.myMember || g.myEliminated) return false;
      return g.phase === 'WARNING' || g.phase === 'PICKING' || g.phase === 'COLLISION';
    };

    const sendBeaconOut = (reason: string) => {
      const g = gameRef.current;
      if (!g?.myMember) return;
      try {
        navigator.sendBeacon(
          '/api/tab-leave',
          new Blob([JSON.stringify({ member: g.myMember, reason })], {
            type: 'application/json',
          })
        );
      } catch {}
    };

    const onVisibilityChange = () => {
      if (document.hidden && isActivePlayer()) {
        sendWs({ type: 'tab_hidden', reason: '화면 이탈 (백그라운드 전환)' });
        sendBeaconOut('화면 이탈 (백그라운드 전환)');
      }
    };

    const onPageHide = () => {
      if (isActivePlayer()) {
        sendBeaconOut('새로고침 / 페이지 이탈');
      }
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isActivePlayer()) {
        e.preventDefault();
        e.returnValue = '게임 진행 중 이탈하거나 새로고침하면 즉시 탈락(OUT)됩니다!';
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [sendWs]);

  // 10초 미만 긴박 틱 효과음
  const approxServerNow = nowTick + clockOffset;
  const phaseRemainMs = game?.phaseEndsAt ? Math.max(0, game.phaseEndsAt - approxServerNow) : 0;
  const phaseRemainSec = Math.ceil(phaseRemainMs / 1000);

  useEffect(() => {
    // WARNING 단계는 5sec_count.mp3가 재생되므로 PICKING 잔여 10초 미만일 때만 틱 효과음 재생
    if (!game || game.phase !== 'PICKING') {
      lastUrgentSecRef.current = -1;
      return;
    }
    if (phaseRemainSec > 0 && phaseRemainSec <= 10 && phaseRemainSec !== lastUrgentSecRef.current) {
      lastUrgentSecRef.current = phaseRemainSec;
      sfx.tick(phaseRemainSec <= 5);
    }
  }, [game, phaseRemainSec]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    sfx.muted = next;
  };

  const handleJoin = () => {
    if (!selectedNick) {
      showToast('먼저 활동 멤버 닉네임을 선택해주세요.');
      return;
    }
    try {
      localStorage.setItem('aial_gacha_member', selectedNick);
    } catch {}
    sendWs({ type: 'join', member: selectedNick });
  };

  const handleConfirmPick = () => {
    if (draftPick === null) return;
    sendWs({ type: 'pick', number: draftPick });
  };

  const handleSendChat = (textToSend?: string) => {
    const txt = (textToSend ?? chatInput).trim();
    if (!txt) return;
    sendWs({ type: 'chat', text: txt, nick: selectedNick });
    if (textToSend === undefined) setChatInput('');
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAuthError('');
    try {
      const resp = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminId: adminIdInput.trim(), adminPw: adminPwInput.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        setAdminAuthError(data.message || '관리자 아이디 또는 비밀번호가 일치하지 않습니다.');
        return;
      }
      sessionStorage.setItem('aial_admin_id', adminIdInput.trim());
      sessionStorage.setItem('aial_admin_pw', adminPwInput.trim());
      localStorage.setItem('aial_admin_id', adminIdInput.trim());
      localStorage.setItem('aial_admin_pw', adminPwInput.trim());
      sendWs({ type: 'admin_auth', adminId: adminIdInput.trim(), adminPw: adminPwInput.trim() });
      setIsAdmin(true);
      setIsAdminModalOpen(false);
      setAdminIdInput('');
      setAdminPwInput('');
    } catch {
      setAdminAuthError('서버 통신 중 오류가 발생했습니다.');
    }
  };

  const handleAdminLogout = () => {
    sessionStorage.removeItem('aial_admin_id');
    sessionStorage.removeItem('aial_admin_pw');
    localStorage.removeItem('aial_admin_id');
    localStorage.removeItem('aial_admin_pw');
    setIsAdmin(false);
    sendWs({ type: 'admin_auth', adminId: '', adminPw: '' });
  };

  const joinedMemberSet = useMemo(
    () => new Set((game?.players || []).map((p) => p.member)),
    [game?.players]
  );

  // 미니게임 모달 & 확인 단축키: Enter = 확인(입장/숫자 확정), Escape = 취소/닫기, 1~9 = 숫자 선택
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const target = e.target as HTMLElement | null;
      const isTyping = Boolean(
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      );

      if (isAdminModalOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsAdminModalOpen(false);
        }
        return;
      }

      if (isTyping || !game) return;

      if (game.phase === 'LOBBY' && !game.myMember && selectedNick && !joinedMemberSet.has(selectedNick)) {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleJoin();
        }
        return;
      }

      if (game.phase === 'PICKING' && game.myMember && !game.myEliminated && game.myPick === null) {
        const isRps = game.gameType === 'rps';
        if (isRps ? e.key >= '1' && e.key <= '3' : e.key >= '1' && e.key <= '9') {
          e.preventDefault();
          setDraftPick(Number(e.key));
          sfx.tick(false);
        } else if (e.key === 'Enter' && draftPick !== null) {
          e.preventDefault();
          handleConfirmPick();
        } else if (e.key === 'Escape' && draftPick !== null) {
          e.preventDefault();
          setDraftPick(null);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const alivePlayers = useMemo(
    () => (game?.players || []).filter((p) => !p.eliminated),
    [game?.players]
  );
  const pickedAliveCount = useMemo(
    () => alivePlayers.filter((p) => p.hasPicked).length,
    [alivePlayers]
  );

  const nextScheduleRemainMs = game?.nextSchedule?.startAt
    ? Math.max(0, game.nextSchedule.startAt - approxServerNow)
    : 0;

  const isModeTest = game?.mode === 'test';
  const modeBadgeText =
    game?.mode === 'regular'
      ? '⏰ 14:00 정규전 · 가챠권 +5장'
      : game?.mode === 'guerrilla'
      ? '🔥 게릴라 실전 · 가챠권 +5장'
      : '🧪 테스트 연습방 (티켓 미지급)';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* 상단 헤더 */}
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80 shadow-lg">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5">
            <a
              href={WINNER_URL}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-xs font-bold transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>식사배틀</span>
            </a>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-fuchsia-600 via-pink-500 to-amber-500 flex items-center justify-center shadow-lg shadow-fuchsia-500/20">
                <Dices className="w-4 h-4 text-white" />
              </div>
              <div>
                <h1 className="text-sm sm:text-base font-black text-white leading-tight flex items-center gap-1.5">
                  <span>AIAL 눈치게임</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 font-black">
                    1~9 최저 단독
                  </span>
                </h1>
                <p className="text-[10px] sm:text-xs text-slate-400">
                  매일 14:00~14:03 입장 · 단독 1명 우승 시 <strong className="text-amber-300">가챠권 +5장</strong>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-mono font-bold ${
                connected
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
                }`}
              />
              <span>{connected ? `접속 ${game?.onlineConnections ?? 1}명` : '재연결 중'}</span>
            </span>

            <a
              href={GACHA_URL}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/45 text-cyan-200 text-xs font-black transition-colors"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden sm:inline">가챠하러 가기</span>
              <span className="sm:hidden">가챠</span>
            </a>

            <button
              type="button"
              onClick={handleToggleMute}
              className="p-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              title={muted ? '효과음 켜기' : '효과음 끄기'}
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={handleAdminLogout}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-rose-500/20 border border-emerald-400/40 text-emerald-200 hover:text-rose-200 text-xs font-bold cursor-pointer"
                title="관리자 로그아웃"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">관리자</span>
                <LogOut className="w-3 h-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsAdminModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-amber-300 text-xs font-bold cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">관리자</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 토스트 에러 알림 */}
      {errorToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-md">
          <div className="px-4 py-3 rounded-2xl bg-rose-950/95 border border-rose-400/70 text-rose-100 text-xs sm:text-sm font-bold shadow-2xl flex items-center justify-between gap-2">
            <span>{errorToast}</span>
            <button type="button" onClick={() => setErrorToast('')} className="text-rose-300 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
        {/* 관리자 제어 패널 */}
        {isAdmin && (
          <section className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-emerald-950/50 via-slate-900 to-purple-950/40 border border-emerald-500/40 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-emerald-300">
                <ShieldCheck className="w-4 h-4" />
                <span>관리자 방 제어 패널 (게릴라 실전 / 테스트 연습)</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-400 font-bold">입장 대기:</span>
                {[30, 60, 180].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setAdminWaitSec(sec)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-black cursor-pointer ${
                      adminWaitSec === sec
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    {sec < 60 ? `${sec}초` : `${sec / 60}분`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => sendWs({ type: 'admin_open_lobby', mode: 'guerrilla', waitSec: adminWaitSec })}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 hover:from-fuchsia-500 hover:to-rose-400 text-white text-xs font-black cursor-pointer shadow-md"
              >
                <Flame className="w-3.5 h-3.5" />
                <span>게릴라 실전 방 열기 (+5장)</span>
              </button>

              <button
                type="button"
                onClick={() => sendWs({ type: 'admin_open_lobby', mode: 'test', waitSec: adminWaitSec })}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-black cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>테스트 방 열기 (티켓X·봇가능)</span>
              </button>

              {game?.phase === 'LOBBY' && (
                <button
                  type="button"
                  onClick={() => sendWs({ type: 'admin_close_lobby_now' })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>지금 즉시 입장마감 & 시작</span>
                </button>
              )}

              {game?.phase === 'LOBBY' && game?.mode === 'test' && (
                <>
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'admin_add_bots', count: 1 })}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/50 text-purple-200 text-xs font-black cursor-pointer"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>봇 +1</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'admin_add_bots', count: 3 })}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/50 text-purple-200 text-xs font-black cursor-pointer"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>봇 +3</span>
                  </button>
                </>
              )}

              {game && game.phase !== 'IDLE' && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirm('진행 중인 라운드를 강제 종료하고 대기 상태로 초기화할까요?')) {
                      sendWs({ type: 'admin_reset' });
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-600/30 border border-slate-700 hover:border-rose-400/50 text-slate-300 hover:text-rose-200 text-xs font-bold cursor-pointer ml-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>강제 초기화</span>
                </button>
              )}
            </div>
          </section>
        )}

        {/* 메인 게임 스테이지 */}
        {!game ? (
          <section className="p-10 rounded-3xl bg-slate-900/90 border border-slate-800 text-center space-y-2">
            <Dices className="w-8 h-8 text-fuchsia-400 animate-spin mx-auto" />
            <p className="text-sm font-bold text-slate-300">눈치게임 서버에 연결하고 있습니다...</p>
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* 좌측 2칸: 게임 메인 영역 */}
            <div className="lg:col-span-2 space-y-4">
              {/* 1) IDLE (대기 상태) */}
              {game.phase === 'IDLE' && (
                <section className="p-5 sm:p-7 rounded-3xl bg-gradient-to-b from-slate-900 via-slate-900/95 to-slate-950 border border-slate-800 shadow-2xl space-y-6">
                  <div className="text-center space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-fuchsia-500/15 border border-fuchsia-400/40 text-fuchsia-200 text-xs font-black">
                      <Clock className="w-3.5 h-3.5" />
                      <span>다음 정규 눈치게임: {game.nextSchedule.label}</span>
                    </div>
                    <div className="text-4xl sm:text-5xl font-black font-mono tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-300 via-amber-200 to-cyan-300">
                      {formatCountdownMs(nextScheduleRemainMs)}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-400">
                      매일 오후 <strong className="text-white">14:00 ~ 14:03</strong> 입장 대기실이 자동으로 열립니다. (관리자 게릴라 오픈 가능)
                    </p>
                  </div>

                  {/* 규칙 4카드 */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1">
                      <div className="font-black text-fuchsia-300">1. 인원별 자동 모드 전환</div>
                      <p className="text-slate-400 leading-relaxed">
                        <strong className="text-emerald-300">1명</strong> 단독 입장 시 즉시 자동 승리 · <strong className="text-amber-300">2명</strong>은 <strong className="text-white">✊✌️✋ 가위바위보</strong> · <strong className="text-cyan-300">3명 이상</strong>은 1~9 눈치게임으로 자동 진행!
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-rose-500/30 space-y-1">
                      <div className="font-black text-rose-300">2. 마감 후 이탈 = 즉시 탈락(OUT)</div>
                      <p className="text-slate-400 leading-relaxed">
                        14:03 마감 이후 5초 카운트다운부터 새로고침·다른 앱 전환·화면 꺼짐·연결 끊김 시 즉시 탈락 처리되니 화면을 꼭 유지하세요.
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-cyan-500/30 space-y-1">
                      <div className="font-black text-cyan-300">3. 30초 내 비밀 선택 · 중복은 패배!</div>
                      <p className="text-slate-400 leading-relaxed">
                        3인 이상은 1~9 중 중복되지 않은 가장 낮은 숫자, 2인은 가위·바위·보로 승부를 가립니다.
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-amber-500/30 space-y-1">
                      <div className="font-black text-amber-300">4. 우승 가챠권 +5장 · 데스매치 3회</div>
                      <p className="text-slate-400 leading-relaxed">
                        단독 우승자에게 가챠권 <strong className="text-amber-200">+5장 즉시 지급</strong>! 비기거나 전원 중복 시 최대 3회 데스매치/서든데스 진행 (3회 모두 비기면 승자 없음).
                      </p>
                    </div>
                  </div>

                  {/* 직전 경기 요약이 있으면 표시 */}
                  {game.lastFinishedSummary && (
                    <div className="pt-4 border-t border-slate-800 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-black text-amber-300">📌 직전 라운드 결과</span>
                        <span className="font-mono text-slate-500">{game.lastFinishedSummary.kstTime}</span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-white">
                        {game.lastFinishedSummary.summaryText}
                      </p>
                      <RevealGrid
                        buckets={game.lastFinishedSummary.buckets}
                        gameType={game.lastFinishedSummary.gameType}
                      />
                    </div>
                  )}
                </section>
              )}

              {/* 2) LOBBY (입장 대기실) */}
              {game.phase === 'LOBBY' && (
                <section className="p-5 sm:p-6 rounded-3xl bg-gradient-to-b from-fuchsia-950/35 via-slate-900 to-slate-950 border border-fuchsia-500/50 shadow-2xl space-y-5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-black border ${
                        isModeTest
                          ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                          : 'bg-fuchsia-500/20 border-fuchsia-400/50 text-fuchsia-200'
                      }`}
                    >
                      {modeBadgeText}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400 font-bold">입장 마감까지</span>
                      <span
                        className={`text-2xl sm:text-3xl font-black font-mono ${
                          phaseRemainSec <= 15 ? 'text-rose-400 animate-pulse' : 'text-amber-300'
                        }`}
                      >
                        {formatCountdownMs(phaseRemainMs)}
                      </span>
                    </div>
                  </div>

                  {/* 강력한 이탈 경고 배너 */}
                  <div className="p-3.5 rounded-2xl bg-rose-950/60 border border-rose-500/60 flex items-start gap-2.5 text-xs text-rose-100">
                    <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5 animate-pulse" />
                    <div className="space-y-0.5 leading-relaxed">
                      <div className="font-black text-rose-200">
                        필독 경고: 입장 마감 직후 새로고침 · 화면 이탈 시 즉시 탈락(OUT)!
                      </div>
                      <p className="text-rose-200/85">
                        마감 카운트다운이 끝나면 신규 입장이 차단되며, 숫자 선택 중 새로고침·다른 앱 전환·화면 꺼짐 시 재입장 불가 & 즉시 탈락됩니다. (동일 IP 다중 탭 참여 차단)
                      </p>
                    </div>
                  </div>

                  {game.myMember ? (
                    <div className="p-4 rounded-2xl bg-emerald-950/50 border border-emerald-400/60 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                        <div>
                          <div className="text-sm font-black text-white">
                            <span className="text-emerald-300">{game.myMember}</span>님 입장 완료!
                          </div>
                          <div className="text-xs text-slate-300">
                            {game.players.length === 1
                              ? '현재 1명 입장 — 이대로 마감되면 게임 없이 즉시 자동 승리!'
                              : game.players.length === 2
                              ? '현재 2명 입장 — 마감 시 ✊✌️✋ 가위바위보 1:1 대결로 진행됩니다!'
                              : `현재 ${game.players.length}명 입장 — 마감 시 1~9 눈치게임으로 진행됩니다!`}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => sendWs({ type: 'leave' })}
                        className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold cursor-pointer shrink-0"
                      >
                        대기실 나가기
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="text-xs font-black text-slate-300">
                        본인 활동 닉네임을 선택하고 입장하세요 (1닉네임 · 1IP당 1명)
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {game.members.map((m) => {
                          const taken = joinedMemberSet.has(m.name);
                          const isSel = selectedNick === m.name;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              disabled={taken}
                              onClick={() => setSelectedNick(m.name)}
                              className={`p-2.5 rounded-xl border text-center transition-all text-xs font-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                taken
                                  ? 'bg-slate-900 border-slate-800 text-slate-500'
                                  : isSel
                                  ? 'bg-fuchsia-500 text-slate-950 border-fuchsia-300 shadow-lg scale-[1.02]'
                                  : 'bg-slate-900/90 border-slate-700 text-slate-200 hover:border-fuchsia-400/60'
                              }`}
                            >
                              <div className="truncate">{m.name}</div>
                              {taken && <div className="text-[10px] text-emerald-400 mt-0.5">입장중</div>}
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        disabled={!selectedNick || joinedMemberSet.has(selectedNick)}
                        onClick={handleJoin}
                        className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-fuchsia-600 via-pink-500 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white font-black text-sm shadow-xl shadow-fuchsia-500/25 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-[0.99]"
                      >
                        {selectedNick ? `🚪 [${selectedNick}] 눈치게임 대기실 입장하기` : '닉네임을 선택해주세요'}
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* 3) WARNING (마감 직후 5초 이탈 경고 카운트다운 + 5sec_count.mp3) */}
              {game.phase === 'WARNING' && (
                <section className="p-6 sm:p-10 rounded-3xl bg-gradient-to-b from-rose-950/85 via-slate-950 to-slate-950 border-2 border-rose-500 shadow-2xl text-center space-y-4 animate-pulse">
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-500/25 border border-rose-400 flex items-center justify-center">
                    <ShieldAlert className="w-9 h-9 text-rose-300" />
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500 text-white text-xs font-black">
                    {game.gameType === 'rps'
                      ? '🚨 입장 마감 · 2명 확정 → ✊✌️✋ 가위바위보 1:1 대결!'
                      : `🚨 입장 마감 완료 · 총 ${game.players.length}명 1~9 눈치게임 확정`}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-white break-keep">
                    지금부터 새로고침 · 화면 이탈 시 즉시 탈락(OUT)!
                  </h2>
                  <p className="text-xs sm:text-sm text-rose-200 break-keep">
                    다른 앱으로 전환하거나 새로고침하면 선택 기회 없이 바로 탈락 처리됩니다.
                  </p>
                  <div className="text-5xl font-black font-mono text-amber-300 pt-1">
                    {Math.max(1, phaseRemainSec)}
                  </div>
                </section>
              )}

              {/* 4) PICKING (30초 숫자 선택 or 2인 가위바위보 / 데스매치) */}
              {game.phase === 'PICKING' && (
                <section className="p-4 sm:p-6 rounded-3xl bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border border-cyan-500/50 shadow-2xl space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-black border ${
                          game.suddenDeathCount > 0
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200 animate-pulse'
                            : game.gameType === 'rps'
                            ? 'bg-fuchsia-500/20 border-fuchsia-400/50 text-fuchsia-200'
                            : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                        }`}
                      >
                        {game.gameType === 'rps'
                          ? game.suddenDeathCount === 0
                            ? '✊✌️✋ 1:1 가위바위보 본선'
                            : `⚡ 가위바위보 데스매치 (${game.suddenDeathCount}/${game.maxSuddenDeath}차전)`
                          : game.suddenDeathCount === 0
                          ? '🎯 본선 라운드'
                          : `⚡ 서든데스 재경기 (${game.suddenDeathCount}/${game.maxSuddenDeath}차전)`}
                      </span>
                      <span className="text-xs font-mono font-bold text-slate-300">
                        제출 {pickedAliveCount} / {alivePlayers.length}명
                      </span>
                    </div>

                    <div
                      className={`px-3.5 py-1.5 rounded-2xl border font-mono font-black text-2xl sm:text-3xl ${
                        phaseRemainSec <= 10
                          ? 'bg-rose-500/25 border-rose-400 text-rose-300 animate-pulse'
                          : 'bg-slate-950 border-slate-700 text-amber-300'
                      }`}
                    >
                      {Math.max(0, phaseRemainSec)}s
                    </div>
                  </div>

                  {/* 상시 이탈 경고 스트립 */}
                  <div className="px-3.5 py-2 rounded-xl bg-rose-950/70 border border-rose-500/50 text-[11px] sm:text-xs font-bold text-rose-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>주의: 결과 공개 전 새로고침·화면 전환·이탈 시 즉시 탈락(OUT)됩니다!</span>
                  </div>

                  {!game.myMember ? (
                    <div className="p-6 rounded-2xl bg-slate-950/80 border border-slate-800 text-center space-y-2">
                      <Eye className="w-7 h-7 text-cyan-400 mx-auto" />
                      <div className="text-sm font-black text-white">실시간 관전 모드</div>
                      <p className="text-xs text-slate-400">
                        입장이 마감되어 관전 중입니다. 참가자 전원이 선택을 마치거나 30초가 끝나면 결과가 공개됩니다!
                      </p>
                    </div>
                  ) : game.myEliminated ? (
                    <div className="p-6 rounded-2xl bg-rose-950/40 border border-rose-500/50 text-center space-y-2">
                      <Skull className="w-8 h-8 text-rose-400 mx-auto" />
                      <div className="text-base font-black text-rose-200">탈락 처리되었습니다 (OUT)</div>
                      <p className="text-xs text-rose-300/90">
                        사유: {game.myEliminatedReason || '중도 이탈'}
                      </p>
                    </div>
                  ) : game.myPick !== null ? (
                    <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-br from-emerald-950/60 via-slate-950 to-cyan-950/40 border border-emerald-400/60 text-center space-y-3">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-black">
                        <Lock className="w-3.5 h-3.5" />
                        <span>
                          {game.gameType === 'rps'
                            ? '비밀 패 제출 완료 (상대 비공개)'
                            : '비밀 숫자 제출 완료 (타인 비공개)'}
                        </span>
                      </div>
                      <div className="text-5xl sm:text-6xl font-black font-mono text-amber-300 drop-shadow">
                        {game.gameType === 'rps' ? getRpsLabel(game.myPick) : game.myPick}
                      </div>
                      <p className="text-xs text-slate-300">
                        {game.gameType === 'rps'
                          ? '상대의 선택을 기다리고 있습니다... '
                          : '다른 참가자들의 선택을 기다리고 있습니다... '}
                        <strong className="text-rose-300">결과 공개까지 화면을 유지하세요!</strong>
                      </p>
                    </div>
                  ) : game.gameType === 'rps' ? (
                    <div className="space-y-3.5">
                      <div className="text-xs sm:text-sm text-slate-300 text-center font-bold">
                        1:1 <strong className="text-fuchsia-300">가위 · 바위 · 보</strong> 중 하나를 선택하세요! (비기면 데스매치 최대 3회)
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                        {RPS_OPTIONS.map((opt) => {
                          const isSelected = draftPick === opt.num;
                          return (
                            <button
                              key={opt.num}
                              type="button"
                              onClick={() => {
                                setDraftPick(opt.num);
                                sfx.tick(false);
                              }}
                              className={`py-5 sm:py-7 px-2 rounded-2xl border-2 transition-all cursor-pointer active:scale-95 flex flex-col items-center justify-center gap-1.5 ${
                                isSelected
                                  ? 'bg-gradient-to-br from-amber-400 via-orange-400 to-fuchsia-500 text-slate-950 border-amber-200 shadow-xl shadow-amber-500/30 scale-[1.03]'
                                  : 'bg-slate-950/90 hover:bg-slate-800/90 border-slate-700 hover:border-fuchsia-400/70 text-white'
                              }`}
                            >
                              <span className="text-4xl sm:text-5xl leading-none">{opt.emoji}</span>
                              <span className="text-base sm:text-lg font-black">{opt.name}</span>
                              <span
                                className={`text-[10px] font-bold ${
                                  isSelected ? 'text-slate-900' : 'text-slate-400'
                                }`}
                              >
                                {opt.hint}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        disabled={draftPick === null}
                        onClick={handleConfirmPick}
                        className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-fuchsia-500 via-pink-500 to-amber-500 hover:from-fuchsia-400 hover:to-amber-400 text-white font-black text-sm sm:text-base shadow-xl shadow-fuchsia-500/25 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-all active:scale-[0.99]"
                      >
                        {draftPick !== null
                          ? `🔒 [${getRpsLabel(draftPick)}] 확정 제출하기 (변경 불가)`
                          : '위에서 가위 · 바위 · 보 중 하나를 선택하세요'}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="text-xs text-slate-300 text-center font-bold">
                        중복되지 않을 <strong className="text-amber-300">가장 낮은 숫자 (1~9)</strong>를 고르세요!
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                          const isSelected = draftPick === num;
                          return (
                            <button
                              key={num}
                              type="button"
                              onClick={() => {
                                setDraftPick(num);
                                sfx.tick(false);
                              }}
                              className={`py-4 sm:py-5 rounded-2xl border-2 font-mono font-black text-2xl sm:text-3xl transition-all cursor-pointer active:scale-95 ${
                                isSelected
                                  ? 'bg-gradient-to-br from-amber-400 via-orange-400 to-fuchsia-500 text-slate-950 border-amber-200 shadow-xl shadow-amber-500/30 scale-[1.03]'
                                  : 'bg-slate-950/90 hover:bg-slate-800/90 border-slate-700 hover:border-cyan-400/70 text-white'
                              }`}
                            >
                              <div>{num}</div>
                              <div
                                className={`text-[10px] font-sans font-bold mt-0.5 ${
                                  isSelected ? 'text-slate-900' : 'text-slate-500'
                                }`}
                              >
                                {num === 1
                                  ? '최강·고위험'
                                  : num <= 3
                                  ? '핵심 눈치권'
                                  : num <= 6
                                  ? '중간 안전권'
                                  : '후순위 보험'}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        disabled={draftPick === null}
                        onClick={handleConfirmPick}
                        className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-500 to-fuchsia-600 hover:from-cyan-400 hover:to-fuchsia-500 text-white font-black text-sm sm:text-base shadow-xl shadow-cyan-500/25 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-all active:scale-[0.99]"
                      >
                        {draftPick !== null
                          ? `🔒 숫자 [${draftPick}] 확정 제출하기 (변경 불가)`
                          : '위 숫자 패드에서 1~9 중 하나를 선택하세요'}
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* 5) COLLISION (전원 중복 충돌 / 가위바위보 무승부 -> 서든데스/데스매치 전환) */}
              {game.phase === 'COLLISION' && game.lastReveal && (
                <section className="p-5 sm:p-6 rounded-3xl bg-gradient-to-b from-rose-950/70 via-slate-900 to-slate-950 border-2 border-amber-400/80 shadow-2xl space-y-4">
                  <div className="text-center space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500 text-white text-xs font-black animate-bounce">
                      <Zap className="w-3.5 h-3.5" />
                      <span>
                        {game.gameType === 'rps'
                          ? '🤝 가위바위보 무승부! 승부가 나지 않았습니다!'
                          : '💥 전원 중복 충돌! 유일한 숫자가 없습니다!'}
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-black text-amber-300">
                      {Math.max(1, phaseRemainSec)}초 뒤{' '}
                      {game.gameType === 'rps' ? '데스매치' : '서든데스 재경기'} ({game.suddenDeathCount}/{game.maxSuddenDeath}차전 · 30초) 시작!
                    </h2>
                    <p className="text-xs text-rose-200">
                      {game.gameType === 'rps'
                        ? '화면을 절대 벗어나지 마세요! 곧 다시 가위·바위·보를 고릅니다!'
                        : '생존자는 화면을 절대 벗어나지 마세요! 곧 다시 1~9를 고릅니다!'}
                    </p>
                  </div>

                  <RevealGrid
                    buckets={game.lastReveal.buckets}
                    title={`${game.lastReveal.title} 공개 결과`}
                    gameType={game.lastReveal.gameType || game.gameType}
                  />
                </section>
              )}

              {/* 6) FINISHED (최종 결과 공개) */}
              {game.phase === 'FINISHED' && game.lastFinishedSummary && (
                <section
                  className={`p-5 sm:p-6 rounded-3xl border-2 shadow-2xl space-y-5 ${
                    game.lastFinishedSummary.outcome === 'WINNER'
                      ? 'bg-gradient-to-b from-amber-950/50 via-slate-900 to-slate-950 border-amber-400'
                      : 'bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border-slate-700'
                  }`}
                >
                  <div className="text-center space-y-2">
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <span className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-bold">
                        {modeBadgeText}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {Math.max(0, phaseRemainSec)}초 후 대기 화면 복귀
                      </span>
                    </div>

                    {game.lastFinishedSummary.outcome === 'WINNER' ? (
                      <>
                        <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-400/20 border border-amber-300 flex items-center justify-center">
                          <Crown className="w-9 h-9 text-amber-300" />
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                          🏆 <span className="text-amber-300">{game.lastFinishedSummary.winner}</span>{' '}
                          {game.lastFinishedSummary.gameType === 'solo' ? '단독 우승!' : '우승!'}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-300 font-bold">
                          {game.lastFinishedSummary.summaryText}
                        </p>
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-2xl bg-amber-500/20 border border-amber-400/60 text-amber-200 text-xs sm:text-sm font-black flex-wrap justify-center">
                          <span>
                            {game.lastFinishedSummary.gameType === 'solo'
                              ? '단독 입장 자동 승리'
                              : game.lastFinishedSummary.gameType === 'rps'
                              ? `가위바위보 ${game.lastFinishedSummary.winnerChoiceLabel || getRpsLabel(game.lastFinishedSummary.winnerNumber)}`
                              : game.lastFinishedSummary.winnerNumber !== null
                              ? `우승 숫자 [${game.lastFinishedSummary.winnerNumber}]`
                              : game.lastFinishedSummary.winnerChoiceLabel || '부전승'}
                          </span>
                          <span>·</span>
                          {game.lastFinishedSummary.rewardTickets > 0 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-300">
                              <Ticket className="w-4 h-4" />
                              가챠권 +{game.lastFinishedSummary.rewardTickets}장 지급 완료!
                            </span>
                          ) : (
                            <span className="text-cyan-300">테스트 모드 (티켓 미지급)</span>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-4xl">🤝</div>
                        <h2 className="text-xl sm:text-2xl font-black text-white">
                          {game.lastFinishedSummary.summaryText}
                        </h2>
                      </>
                    )}
                  </div>

                  <RevealGrid
                    buckets={game.lastFinishedSummary.buckets}
                    gameType={game.lastFinishedSummary.gameType}
                    title={
                      game.lastFinishedSummary.gameType === 'rps'
                        ? '최종 가위바위보 결과 공개'
                        : '최종 숫자별 선택 공개 (중복은 전원 패배 · 단독 최저 숫자 승리)'
                    }
                  />

                  {game.lastFinishedSummary.subRoundHistory.length > 1 && (
                    <div className="pt-3 border-t border-slate-800 space-y-2">
                      <div className="text-xs font-black text-slate-400">
                        📜 이전 무승부/충돌 기록 ({game.lastFinishedSummary.subRoundHistory.length - 1}회)
                      </div>
                      <div className="space-y-1.5">
                        {game.lastFinishedSummary.subRoundHistory.slice(0, -1).map((sr) => (
                          <div
                            key={sr.step}
                            className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-300 flex flex-wrap items-center gap-2"
                          >
                            <span className="font-black text-rose-300">{sr.title}:</span>
                            {sr.buckets
                              .filter((b) => b.members.length > 0)
                              .map((b) => (
                                <span
                                  key={b.number}
                                  className="px-2 py-0.5 rounded-md bg-rose-950/60 border border-rose-500/40 text-rose-200 font-mono"
                                >
                                  [{(sr.gameType || game.lastFinishedSummary?.gameType) === 'rps' ? getRpsLabel(b.number) : b.number}] {b.members.join(', ')}
                                </span>
                              ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* 참가자 실시간 현황 바 (LOBBY ~ FINISHED) */}
              {game.phase !== 'IDLE' && (
                <section className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-black text-white flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-fuchsia-400" />
                      <span>참가자 현황 ({game.players.length}명)</span>
                    </span>
                    {game.phase === 'PICKING' && (
                      <span className="text-[11px] font-mono text-cyan-300 font-bold">
                        생존 {alivePlayers.length}명 · 제출 {pickedAliveCount}명
                      </span>
                    )}
                  </div>

                  {game.players.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2 text-center">
                      아직 입장한 참가자가 없습니다. 첫 번째로 입장해보세요!
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {game.players.map((p) => (
                        <div
                          key={p.member}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold ${
                            p.eliminated
                              ? 'bg-rose-950/40 border-rose-500/40 text-rose-300 line-through opacity-70'
                              : game.phase === 'PICKING' && p.hasPicked
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : p.member === game.myMember
                              ? 'bg-fuchsia-500/20 border-fuchsia-400/60 text-fuchsia-200'
                              : 'bg-slate-950/80 border-slate-700 text-slate-200'
                          }`}
                        >
                          <span>{p.member}</span>
                          {p.eliminated ? (
                            <span className="text-[10px] no-underline text-rose-400">OUT</span>
                          ) : game.phase === 'PICKING' ? (
                            <span className="text-[10px]">
                              {p.hasPicked ? '✅' : '⏳'}
                            </span>
                          ) : null}
                          {isAdmin && p.ip && !p.isBot && (
                            <span className="text-[9px] font-mono text-slate-400 no-underline">
                              ({p.ip})
                            </span>
                          )}
                          {isAdmin && !p.eliminated && (
                            <button
                              type="button"
                              onClick={() => sendWs({ type: 'admin_kick', member: p.member })}
                              className="ml-0.5 text-slate-500 hover:text-rose-400 cursor-pointer no-underline"
                              title="강퇴"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* 우측 1칸: 실시간 심리전 채팅 */}
            <section className="rounded-3xl bg-slate-900/85 border border-slate-800 flex flex-col h-[420px] lg:h-[540px] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-black text-white">
                  <Sparkles className="w-4 h-4 text-fuchsia-400" />
                  <span>실시간 눈치·심리전 채팅</span>
                </div>
                <span className="text-[10px] text-slate-400 font-mono">블러핑 허용ㅋㅋ</span>
              </div>

              <div ref={chatListRef} className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
                {chatMessages.length === 0 ? (
                  <p className="text-center text-slate-500 py-8">
                    채팅으로 심리전을 걸어보세요!
                  </p>
                ) : (
                  chatMessages.map((m) =>
                    m.system ? (
                      <div
                        key={m.id}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-950/90 border border-slate-800 text-[11px] text-amber-200/90 leading-snug"
                      >
                        {m.text}
                      </div>
                    ) : (
                      <div key={m.id} className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-black text-[11px] ${
                              m.isPlayer ? 'text-fuchsia-300' : 'text-slate-400'
                            }`}
                          >
                            {m.sender}
                          </span>
                          <span className="text-[9px] font-mono text-slate-600">
                            {formatKstTime(m.ts)}
                          </span>
                        </div>
                        <div className="px-2.5 py-1.5 rounded-xl bg-slate-800/80 text-slate-100 break-words leading-snug">
                          {m.text}
                        </div>
                      </div>
                    )
                  )
                )}
              </div>

              {/* 빠른 블러핑 멘트 */}
              <div className="px-3 pt-2 pb-1 flex items-center gap-1 overflow-x-auto no-scrollbar border-t border-slate-800/80">
                {(game?.gameType === 'rps' ? BLUFF_PRESETS_RPS : BLUFF_PRESETS_NUMBER).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSendChat(preset)}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-fuchsia-600/30 border border-slate-700 hover:border-fuchsia-400/50 text-[10px] font-bold text-slate-300 hover:text-white shrink-0 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChat();
                }}
                className="p-2.5 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  maxLength={140}
                  placeholder="심리전 채팅 입력..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-fuchsia-400 outline-none text-xs text-white placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="p-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </section>
          </div>
        )}

        {/* 역대 눈치게임 우승 기록 */}
        <section className="p-4 sm:p-5 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>최근 눈치게임 기록</span>
            </h2>
            <span className="text-[11px] text-slate-400">실전(정규/게릴라) 우승 시 가챠권 +5장 자동 적립</span>
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              아직 기록된 실전 눈치게임이 없습니다. 첫 우승의 주인공이 되어보세요!
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {history.slice(0, 10).map((h) => (
                <div
                  key={h.roundId}
                  className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-800 text-[10px] font-bold text-slate-300">
                        {h.mode === 'guerrilla' ? '게릴라' : '14:00 정규'}
                      </span>
                      {h.outcome === 'WINNER' ? (
                        <span className="font-black text-amber-300">
                          🏆 {h.winner} (
                          {h.gameType === 'solo'
                            ? '단독 자동승리'
                            : h.gameType === 'rps'
                            ? h.winnerChoiceLabel || getRpsLabel(h.winnerNumber)
                            : h.winnerNumber !== null
                            ? `숫자 ${h.winnerNumber}`
                            : h.winnerChoiceLabel || '부전승'}
                          )
                        </span>
                      ) : (
                        <span className="font-bold text-slate-400">우승자 없음</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      참가 {h.participantsCount}명 · 서든데스 {h.suddenDeathCount}회 · {h.kstTime}
                    </div>
                  </div>
                  {h.rewardTickets > 0 && (
                    <span className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono font-black text-[11px] shrink-0">
                      +{h.rewardTickets}장
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* 관리자 로그인 모달 */}
      {isAdminModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setIsAdminModalOpen(false)}
        >
          <form
            onSubmit={handleAdminLogin}
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700 w-full max-w-sm rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400" />
                <span>관리자 로그인</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsAdminModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <input
                type="text"
                placeholder="관리자 아이디"
                value={adminIdInput}
                onChange={(e) => setAdminIdInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 outline-none text-sm text-white"
              />
              <input
                type="password"
                placeholder="관리자 비밀번호"
                value={adminPwInput}
                onChange={(e) => setAdminPwInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 outline-none text-sm text-white"
              />
              {adminAuthError && (
                <p className="text-xs text-rose-400 font-bold">{adminAuthError}</p>
              )}
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm cursor-pointer"
            >
              로그인
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
