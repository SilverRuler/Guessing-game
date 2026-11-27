import {
  MEMBERS,
  VALID_MEMBER_SET,
  REWARD_TICKETS,
  formatKstString,
  getKstParts,
  kstToUtcMs,
  maskIp,
  grantMinigameWinnerTickets,
  saveMinigameHistory,
  sendTelegramAlert,
} from './config.mjs';

const SCHEDULE_HOUR = 14;
const SCHEDULE_START_MIN = 0;
const SCHEDULE_END_MIN = 3; // 14:00:00 ~ 14:03:00 KST

const WARNING_DURATION_MS = 5_000;     // 마감 직후 5초 카운트다운 (5sec_count.mp3 동기화)
const PICK_DURATION_MS = 30_000;       // 선택 30초
const COLLISION_PAUSE_MS = 10_000;     // 충돌/무승부 공개 후 서든데스 전환 10초
const FINISHED_HOLD_MS = 60_000;       // 결과 표시 후 IDLE 복귀 60초
const MAX_SUDDEN_DEATH = 3;            // 서든데스/데스매치 재경기 최대 3회

const RPS_LABELS = {
  1: '✌️ 가위',
  2: '✊ 바위',
  3: '✋ 보',
};

function doesRpsBeat(a, b) {
  return (a === 1 && b === 3) || (a === 2 && b === 1) || (a === 3 && b === 2);
}

const BOT_NAMES = [
  '🤖 봇-알파',
  '🤖 봇-베타',
  '🤖 봇-감마',
  '🤖 봇-델타',
  '🤖 봇-오메가',
  '🤖 봇-제타',
];

export class GuessingGameEngine {
  constructor() {
    this.clients = new Set(); // WebSocket set
    this.phase = 'IDLE'; // IDLE | LOBBY | WARNING | PICKING | COLLISION | FINISHED
    this.mode = 'regular'; // regular | guerrilla | test
    this.gameType = 'number'; // solo | rps | number
    this.roundId = null;
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.suddenDeathCount = 0; // 0 = 본선, 1~3 = 서든데스 1~3차

    /** @type {Map<string, any>} key = member name */
    this.players = new Map();
    /** @type {Map<string, string>} key = ip -> member name */
    this.ipToMember = new Map();

    this.subRoundHistory = []; // 각 라운드/서든데스 공개 결과 누적
    this.lastReveal = null;
    this.lastFinishedSummary = null;
    this.chatMessages = []; // 최근 80개 방 채팅
    this.lastRegularDateKey = null;

    this.phaseTimer = null;
    this.botTimers = [];

    // 1초 주기 KST 정규 스케줄러 (매일 14:00:00 ~ 14:03:00)
    this.schedulerInterval = setInterval(() => this.checkRegularSchedule(), 1000);
    // 부팅 직후에도 14:00~14:02:55 사이면 즉시 로비 오픈
    this.checkRegularSchedule();
  }

  getNextScheduleInfo(now = Date.now()) {
    const { year, month, day, hour, minute } = getKstParts(now);
    const todayStart = kstToUtcMs(year, month, day, SCHEDULE_HOUR, SCHEDULE_START_MIN, 0);
    const todayEnd = kstToUtcMs(year, month, day, SCHEDULE_HOUR, SCHEDULE_END_MIN, 0);
    if (now < todayEnd && this.lastRegularDateKey !== getKstParts(now).dateKey) {
      return {
        startAt: todayStart,
        endAt: todayEnd,
        label: '오늘 14:00 ~ 14:03 (KST)',
      };
    }
    const tomorrowMs = now + 24 * 3600 * 1000;
    const t = getKstParts(tomorrowMs);
    return {
      startAt: kstToUtcMs(t.year, t.month, t.day, SCHEDULE_HOUR, SCHEDULE_START_MIN, 0),
      endAt: kstToUtcMs(t.year, t.month, t.day, SCHEDULE_HOUR, SCHEDULE_END_MIN, 0),
      label: `${t.month}/${t.day} 14:00 ~ 14:03 (KST)`,
    };
  }

  checkRegularSchedule() {
    if (this.phase !== 'IDLE') return;
    const now = Date.now();
    const { year, month, day, dateKey } = getKstParts(now);
    if (this.lastRegularDateKey === dateKey) return;

    const startMs = kstToUtcMs(year, month, day, SCHEDULE_HOUR, SCHEDULE_START_MIN, 0);
    const endMs = kstToUtcMs(year, month, day, SCHEDULE_HOUR, SCHEDULE_END_MIN, 0);

    // 14:00:00 ~ 14:02:55 사이에 진입하면 정확히 14:03:00 마감으로 정규 로비 오픈
    if (now >= startMs && now < endMs - 5_000) {
      this.lastRegularDateKey = dateKey;
      const remainMs = Math.max(5_000, endMs - now);
      this.openLobby({ mode: 'regular', durationMs: remainMs, openedBy: '14:00 정규 스케줄' });
    }
  }

  clearTimers() {
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
    for (const t of this.botTimers) clearTimeout(t);
    this.botTimers = [];
  }

  addSystemChat(text) {
    const msg = {
      id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      system: true,
      sender: 'SYSTEM',
      text,
      ts: Date.now(),
    };
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 80) this.chatMessages.shift();
    this.broadcast({ type: 'chat_message', message: msg });
  }

  openLobby({ mode = 'guerrilla', durationMs = 180_000, openedBy = '관리자' }) {
    this.clearTimers();
    const now = Date.now();
    this.phase = 'LOBBY';
    this.mode = mode;
    this.gameType = 'number';
    this.roundId = `guess_${now}_${Math.random().toString(36).slice(2, 6)}`;
    this.phaseStartedAt = now;
    this.phaseEndsAt = now + durationMs;
    this.suddenDeathCount = 0;
    this.players.clear();
    this.ipToMember.clear();
    this.subRoundHistory = [];
    this.lastReveal = null;

    // 기존 클라이언트 플레이어 바인딩 초기화
    for (const ws of this.clients) {
      ws.joinedMember = null;
    }

    const modeTitle =
      mode === 'regular'
        ? '정규 눈치게임 (14:00~14:03 · 뽑기권 +5장)'
        : mode === 'guerrilla'
        ? '게릴라 눈치게임 (실전 · 뽑기권 +5장)'
        : '테스트 연습방 (티켓 미지급)';

    this.addSystemChat(
      `🚪 [${modeTitle}] 입장 대기실이 열렸습니다! (${Math.round(durationMs / 1000)}초 후 입장 마감 · 개설: ${openedBy})`
    );

    this.phaseTimer = setTimeout(() => {
      this.closeLobbyAndStart();
    }, durationMs);

    this.broadcastState();
  }

  registerClient(ws, ip) {
    ws.clientIp = ip;
    ws.isAdmin = false;
    ws.joinedMember = null;
    ws.lastChatAt = 0;
    this.clients.add(ws);
    this.sendToClient(ws, {
      type: 'init',
      state: this.buildStateForClient(ws),
      chat: this.chatMessages,
    });
    this.broadcastOnlineCount();
  }

  unregisterClient(ws) {
    this.clients.delete(ws);
    const member = ws.joinedMember;
    if (member && this.players.has(member)) {
      const p = this.players.get(member);
      if (p.ws === ws) {
        if (this.phase === 'LOBBY') {
          // 대기실에서는 퇴장 시 슬롯 및 IP 잠금 즉시 해제 (14:03 전 재입장 가능)
          this.players.delete(member);
          if (this.ipToMember.get(p.ip) === member) {
            this.ipToMember.delete(p.ip);
          }
          this.addSystemChat(`👋 ${member}님이 대기실에서 나갔습니다.`);
          this.broadcastState();
        } else if (
          (this.phase === 'WARNING' || this.phase === 'PICKING' || this.phase === 'COLLISION') &&
          !p.eliminated
        ) {
          // 마감 이후 새로고침 / 연결 끊김 -> 즉시 탈락(OUT)!
          this.eliminatePlayer(member, '새로고침 / 연결 끊김 이탈');
        }
      }
    }
    this.broadcastOnlineCount();
  }

  handleTabLeaveByMember(member, ip, reason = '화면 이탈 (백그라운드 전환)') {
    if (!member || !this.players.has(member)) return false;
    const p = this.players.get(member);
    if (p.isBot || p.eliminated) return false;
    if (ip && p.ip !== ip) return false;
    if (this.phase !== 'WARNING' && this.phase !== 'PICKING' && this.phase !== 'COLLISION') {
      return false;
    }
    this.eliminatePlayer(member, reason);
    return true;
  }

  eliminatePlayer(member, reason) {
    const p = this.players.get(member);
    if (!p || p.eliminated) return;
    p.eliminated = true;
    p.eliminatedReason = reason;
    p.eliminatedAt = Date.now();
    p.pick = null; // 중도 이탈 시 기존 선택도 무효화

    if (p.ws && p.ws.readyState === 1) {
      this.sendToClient(p.ws, {
        type: 'eliminated_notice',
        reason,
      });
    }

    this.addSystemChat(`💀 ${member}님 탈락! (${reason})`);
    this.broadcastState();

    // 생존자 체크: 전원 탈락 또는 남은 생존자 전원 선택 완료 시 즉시 진행
    this.checkPickingCompletion();
  }

  handleJoin(ws, rawMember) {
    const member = String(rawMember || '').trim();

    if (this.phase !== 'LOBBY') {
      return this.sendToClient(ws, {
        type: 'error',
        message:
          this.phase === 'IDLE'
            ? '현재 입장 대기 시간이 아닙니다. (매일 14:00~14:03 KST 또는 관리자 게릴라 오픈 시 참여 가능)'
            : '입장이 이미 마감되었습니다! 현재는 관전만 가능합니다.',
      });
    }

    if (!VALID_MEMBER_SET.has(member)) {
      return this.sendToClient(ws, {
        type: 'error',
        message: '유효한 AIAL 활동 멤버 닉네임을 선택해주세요.',
      });
    }

    if (ws.joinedMember) {
      return this.sendToClient(ws, {
        type: 'error',
        message: `이미 [${ws.joinedMember}] 닉네임으로 입장되어 있습니다.`,
      });
    }

    // 1) 닉네임당 1명 잠금
    if (this.players.has(member)) {
      return this.sendToClient(ws, {
        type: 'error',
        message: `[${member}] 닉네임은 이미 다른 참가자가 입장했습니다.`,
      });
    }

    // 2) 동일 IP당 1명 잠금 (다중 탭 / 부계정 원천 차단)
    const ip = ws.clientIp || 'unknown';
    if (ip !== 'unknown' && this.ipToMember.has(ip)) {
      const existingNick = this.ipToMember.get(ip);
      return this.sendToClient(ws, {
        type: 'error',
        message: `동일 IP에서 이미 [${existingNick}] 닉네임으로 참여 중입니다. (다중 탭·중복 참여 불가)`,
      });
    }

    const now = Date.now();
    const player = {
      member,
      ip,
      maskedIp: maskIp(ip),
      isBot: false,
      ws,
      joinedAt: now,
      pick: null,
      pickedAt: null,
      eliminated: false,
      eliminatedReason: null,
      eliminatedAt: null,
    };

    this.players.set(member, player);
    if (ip !== 'unknown') {
      this.ipToMember.set(ip, member);
    }
    ws.joinedMember = member;

    this.addSystemChat(`✅ ${member}님이 대기실에 입장했습니다! (현재 ${this.players.size}명)`);
    this.sendToClient(ws, { type: 'joined', member });
    this.broadcastState();
  }

  handleLeaveLobby(ws) {
    const member = ws.joinedMember;
    if (!member || !this.players.has(member)) return;
    if (this.phase !== 'LOBBY') {
      return this.sendToClient(ws, {
        type: 'error',
        message: '입장 마감 이후에는 퇴장할 수 없습니다. 이탈 시 즉시 탈락 처리됩니다.',
      });
    }
    const p = this.players.get(member);
    this.players.delete(member);
    if (this.ipToMember.get(p.ip) === member) {
      this.ipToMember.delete(p.ip);
    }
    ws.joinedMember = null;
    this.addSystemChat(`👋 ${member}님이 대기실에서 나갔습니다.`);
    this.sendToClient(ws, { type: 'left' });
    this.broadcastState();
  }

  closeLobbyAndStart() {
    if (this.phase !== 'LOBBY') return;
    this.clearTimers();

    if (this.players.size === 0) {
      this.gameType = 'number';
      this.finishRound({
        outcome: 'NO_PLAYERS',
        summaryText: '참가자가 없어 라운드가 종료되었습니다.',
        winner: null,
        winnerNumber: null,
        winnerChoiceLabel: null,
        buckets: this.buildEmptyBuckets(),
      });
      return;
    }

    // 1명 단독 입장: 게임 실행 없이 즉시 자동 승리!
    if (this.players.size === 1) {
      this.gameType = 'solo';
      const sole = [...this.players.values()][0];
      this.addSystemChat(
        `🎉 입장 마감! ${sole.member}님 단독 입장으로 게임 실행 없이 자동 우승했습니다!`
      );
      this.finishRound({
        outcome: 'WINNER',
        summaryText: `🎉 ${sole.member}님이 단독 입장으로 게임 실행 없이 자동 우승했습니다!`,
        winner: sole.member,
        winnerNumber: null,
        winnerChoiceLabel: '단독 입장 자동 승리',
        buckets: [],
      });
      return;
    }

    // 2명 = 가위바위보(rps), 3명 이상 = 1~9 눈치게임(number)
    this.gameType = this.players.size === 2 ? 'rps' : 'number';

    const now = Date.now();
    this.phase = 'WARNING';
    this.phaseStartedAt = now;
    this.phaseEndsAt = now + WARNING_DURATION_MS;

    if (this.gameType === 'rps') {
      this.addSystemChat(
        `🚨 입장 마감! 2명 확정 → ✊✌️✋ 가위바위보 1:1 대결로 전환됩니다! 5초 카운트다운 시작! (지금부터 새로고침·화면 이탈 시 즉시 탈락!)`
      );
    } else {
      this.addSystemChat(
        `🚨 입장 마감! 총 ${this.players.size}명 확정! 5초 뒤 1~9 눈치게임 시작! (지금부터 새로고침·화면 이탈 시 즉시 탈락!)`
      );
    }
    this.broadcastState();

    this.phaseTimer = setTimeout(() => {
      this.startPickingPhase();
    }, WARNING_DURATION_MS);
  }

  startPickingPhase() {
    this.clearTimers();
    const alivePlayers = [...this.players.values()].filter((p) => !p.eliminated);
    if (alivePlayers.length === 0) {
      this.finishRound({
        outcome: 'NO_SURVIVORS',
        summaryText: '전원 이탈로 생존자가 없어 게임이 종료되었습니다.',
        winner: null,
        winnerNumber: null,
        winnerChoiceLabel: null,
        buckets: this.gameType === 'rps' ? this.buildEmptyRpsBuckets() : this.buildEmptyBuckets(),
      });
      return;
    }

    // 대기/충돌 중 이탈로 생존자가 1명만 남은 경우 즉시 부전승 처리
    if (alivePlayers.length === 1) {
      const survivor = alivePlayers[0];
      this.finishRound({
        outcome: 'WINNER',
        summaryText: `🏆 상대 이탈로 최후 생존자 ${survivor.member}님이 부전승 우승했습니다!`,
        winner: survivor.member,
        winnerNumber: null,
        winnerChoiceLabel: '상대 이탈 부전승',
        buckets: this.gameType === 'rps' ? this.buildEmptyRpsBuckets() : this.buildEmptyBuckets(),
      });
      return;
    }

    for (const p of alivePlayers) {
      p.pick = null;
      p.pickedAt = null;
    }

    const now = Date.now();
    this.phase = 'PICKING';
    this.phaseStartedAt = now;
    this.phaseEndsAt = now + PICK_DURATION_MS;

    if (this.gameType === 'rps') {
      const roundTitle =
        this.suddenDeathCount === 0
          ? '✊✌️✋ 가위바위보 본선'
          : `⚡ 가위바위보 데스매치 (${this.suddenDeathCount}/${MAX_SUDDEN_DEATH}차전)`;
      this.addSystemChat(
        `✊✌️✋ [${roundTitle}] 시작! 30초 안에 가위 · 바위 · 보 중 하나를 선택하세요!`
      );
    } else {
      const roundTitle =
        this.suddenDeathCount === 0
          ? '본선 1라운드'
          : `⚡ 서든데스 재경기 (${this.suddenDeathCount}/${MAX_SUDDEN_DEATH}차전)`;
      this.addSystemChat(
        `🎯 [${roundTitle}] 시작! 30초 안에 1~9 중 중복되지 않을 가장 낮은 숫자를 선택하세요! (생존 ${alivePlayers.length}명)`
      );
    }
    this.broadcastState();

    // 테스트 모드 봇 자동 선택 스케줄
    for (const p of alivePlayers) {
      if (!p.isBot) continue;
      const delayMs = 1500 + Math.floor(Math.random() * 4500);
      const t = setTimeout(() => {
        if (this.phase !== 'PICKING' || p.eliminated || p.pick !== null) return;
        if (this.gameType === 'rps') {
          p.pick = 1 + Math.floor(Math.random() * 3);
        } else {
          // 눈치게임다운 가중 분포 (1~5에 몰리게 해 충돌/서든데스 테스트가 잘 나오도록)
          const weights = [1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 9];
          p.pick = weights[Math.floor(Math.random() * weights.length)];
        }
        p.pickedAt = Date.now();
        this.broadcastState();
        this.checkPickingCompletion();
      }, delayMs);
      this.botTimers.push(t);
    }

    this.phaseTimer = setTimeout(() => {
      this.evaluatePickingPhase(true);
    }, PICK_DURATION_MS);
  }

  handlePick(ws, rawNumber) {
    if (this.phase !== 'PICKING') {
      return this.sendToClient(ws, {
        type: 'error',
        message: '현재 선택할 수 있는 단계가 아닙니다.',
      });
    }
    const member = ws.joinedMember;
    if (!member || !this.players.has(member)) {
      return this.sendToClient(ws, {
        type: 'error',
        message: '이번 라운드 참가자가 아닙니다. (관전 모드)',
      });
    }
    const p = this.players.get(member);
    if (p.eliminated) {
      return this.sendToClient(ws, {
        type: 'error',
        message: `이미 탈락 처리되어 선택할 수 없습니다. (${p.eliminatedReason || '이탈'})`,
      });
    }
    if (p.pick !== null) {
      const pickedText = this.gameType === 'rps' ? (RPS_LABELS[p.pick] || String(p.pick)) : `숫자 [${p.pick}]`;
      return this.sendToClient(ws, {
        type: 'error',
        message: `이미 ${pickedText} 선택을 확정했습니다. (변경 불가)`,
      });
    }

    const num = Number(rawNumber);
    if (this.gameType === 'rps') {
      if (!Number.isInteger(num) || num < 1 || num > 3) {
        return this.sendToClient(ws, {
          type: 'error',
          message: '가위(1), 바위(2), 보(3) 중 하나를 선택해주세요.',
        });
      }
    } else if (!Number.isInteger(num) || num < 1 || num > 9) {
      return this.sendToClient(ws, {
        type: 'error',
        message: '1부터 9 사이의 정수를 선택해주세요.',
      });
    }

    p.pick = num;
    p.pickedAt = Date.now();

    // 본인에게만 확정 선택 응답 (타인에게는 비공개)
    this.sendToClient(ws, { type: 'pick_confirmed', number: num });
    this.broadcastState();
    this.checkPickingCompletion();
  }

  checkPickingCompletion() {
    if (this.phase !== 'PICKING') return;
    const alive = [...this.players.values()].filter((p) => !p.eliminated);
    if (alive.length === 0) {
      this.clearTimers();
      this.evaluatePickingPhase(false);
      return;
    }
    // 2인 이상 게임 중 이탈로 생존자 1명만 남으면 즉시 판정 (부전승)
    if (alive.length === 1 && this.players.size >= 2) {
      this.clearTimers();
      this.evaluatePickingPhase(false);
      return;
    }
    const allPicked = alive.every((p) => p.pick !== null);
    if (allPicked) {
      this.clearTimers();
      this.phaseEndsAt = Date.now() + 800;
      this.phaseTimer = setTimeout(() => {
        this.evaluatePickingPhase(false);
      }, 800);
    }
  }

  buildEmptyBuckets() {
    const buckets = [];
    for (let n = 1; n <= 9; n++) {
      buckets.push({ number: n, members: [], status: 'empty' });
    }
    return buckets;
  }

  buildEmptyRpsBuckets() {
    return [1, 2, 3].map((n) => ({
      number: n,
      label: RPS_LABELS[n],
      members: [],
      status: 'empty',
    }));
  }

  evaluateRpsPhase(timedOut = false) {
    const now = Date.now();
    if (timedOut) {
      for (const p of this.players.values()) {
        if (!p.eliminated && p.pick === null) {
          p.eliminated = true;
          p.eliminatedReason = '30초 시간 초과 탈락';
          p.eliminatedAt = now;
          this.addSystemChat(`⏰ ${p.member}님 30초 시간 초과로 탈락!`);
        }
      }
    }

    const aliveAll = [...this.players.values()].filter((p) => !p.eliminated);
    const validPickers = aliveAll.filter((p) => typeof p.pick === 'number' && p.pick >= 1 && p.pick <= 3);

    // 한 명이 이탈/미제출로 1명만 생존한 경우
    if (aliveAll.length === 1 && (validPickers.length === 1 || !timedOut)) {
      const sole = aliveAll[0];
      const buckets = this.buildEmptyRpsBuckets();
      if (sole.pick && sole.pick >= 1 && sole.pick <= 3) {
        buckets[sole.pick - 1].members.push(sole.member);
        buckets[sole.pick - 1].status = 'winner';
      }
      const rec = {
        step: this.suddenDeathCount,
        gameType: 'rps',
        title: this.suddenDeathCount === 0 ? '가위바위보 본선' : `데스매치 ${this.suddenDeathCount}차전`,
        buckets,
        winner: sole.member,
        winnerNumber: sole.pick || null,
        winnerChoiceLabel: sole.pick ? RPS_LABELS[sole.pick] : '상대 이탈 부전승',
        validCount: validPickers.length,
        evaluatedAt: now,
      };
      this.subRoundHistory.push(rec);
      this.lastReveal = rec;
      this.finishRound({
        outcome: 'WINNER',
        summaryText: `🏆 상대 이탈/미제출로 ${sole.member}님이 부전승 우승했습니다!`,
        winner: sole.member,
        winnerNumber: sole.pick || null,
        winnerChoiceLabel: sole.pick ? RPS_LABELS[sole.pick] : '상대 이탈 부전승',
        buckets,
      });
      return;
    }

    if (validPickers.length === 0) {
      const buckets = this.buildEmptyRpsBuckets();
      this.finishRound({
        outcome: 'NO_SURVIVORS',
        summaryText: '전원 탈락(이탈 또는 시간 초과)으로 승자 없이 종료되었습니다.',
        winner: null,
        winnerNumber: null,
        winnerChoiceLabel: null,
        buckets,
      });
      return;
    }

    if (validPickers.length === 1) {
      const sole = validPickers[0];
      const buckets = this.buildEmptyRpsBuckets();
      buckets[sole.pick - 1].members.push(sole.member);
      buckets[sole.pick - 1].status = 'winner';
      const rec = {
        step: this.suddenDeathCount,
        gameType: 'rps',
        title: this.suddenDeathCount === 0 ? '가위바위보 본선' : `데스매치 ${this.suddenDeathCount}차전`,
        buckets,
        winner: sole.member,
        winnerNumber: sole.pick,
        winnerChoiceLabel: RPS_LABELS[sole.pick],
        validCount: 1,
        evaluatedAt: now,
      };
      this.subRoundHistory.push(rec);
      this.lastReveal = rec;
      this.finishRound({
        outcome: 'WINNER',
        summaryText: `🏆 상대 시간 초과로 ${sole.member}님([${RPS_LABELS[sole.pick]}])이 우승했습니다!`,
        winner: sole.member,
        winnerNumber: sole.pick,
        winnerChoiceLabel: RPS_LABELS[sole.pick],
        buckets,
      });
      return;
    }

    const [p1, p2] = validPickers;
    const isDraw = p1.pick === p2.pick;
    let winPlayer = null;
    let losePlayer = null;
    if (!isDraw) {
      if (doesRpsBeat(p1.pick, p2.pick)) {
        winPlayer = p1;
        losePlayer = p2;
      } else {
        winPlayer = p2;
        losePlayer = p1;
      }
    }

    const buckets = this.buildEmptyRpsBuckets();
    if (isDraw) {
      buckets[p1.pick - 1].members.push(p1.member, p2.member);
      buckets[p1.pick - 1].status = 'duplicate';
    } else {
      buckets[winPlayer.pick - 1].members.push(winPlayer.member);
      buckets[winPlayer.pick - 1].status = 'winner';
      buckets[losePlayer.pick - 1].members.push(losePlayer.member);
      buckets[losePlayer.pick - 1].status = 'unique_lost';
    }

    const rec = {
      step: this.suddenDeathCount,
      gameType: 'rps',
      title: this.suddenDeathCount === 0 ? '가위바위보 본선' : `데스매치 ${this.suddenDeathCount}차전`,
      buckets,
      winner: winPlayer ? winPlayer.member : null,
      winnerNumber: winPlayer ? winPlayer.pick : null,
      winnerChoiceLabel: winPlayer ? RPS_LABELS[winPlayer.pick] : null,
      validCount: validPickers.length,
      evaluatedAt: now,
    };
    this.subRoundHistory.push(rec);
    this.lastReveal = rec;

    if (winPlayer && losePlayer) {
      this.finishRound({
        outcome: 'WINNER',
        summaryText: `🏆 ${winPlayer.member}님이 [${RPS_LABELS[winPlayer.pick]}](으)로 ${losePlayer.member}님([${RPS_LABELS[losePlayer.pick]}])을 이기고 우승했습니다!`,
        winner: winPlayer.member,
        winnerNumber: winPlayer.pick,
        winnerChoiceLabel: RPS_LABELS[winPlayer.pick],
        buckets,
      });
      return;
    }

    // 무승부 -> 데스매치 최대 3회
    if (this.suddenDeathCount < MAX_SUDDEN_DEATH) {
      this.suddenDeathCount += 1;
      this.phase = 'COLLISION';
      this.phaseStartedAt = now;
      this.phaseEndsAt = now + COLLISION_PAUSE_MS;

      this.addSystemChat(
        `🤝 가위바위보 무승부! 둘 다 [${RPS_LABELS[p1.pick]}]! 10초 뒤 데스매치 (${this.suddenDeathCount}/${MAX_SUDDEN_DEATH}차전 · 30초) 시작!`
      );
      this.broadcastState();

      this.phaseTimer = setTimeout(() => {
        this.startPickingPhase();
      }, COLLISION_PAUSE_MS);
      return;
    }

    // 3회까지 비기면 승자 없음
    this.finishRound({
      outcome: 'DRAW_MAX_RETRIES',
      summaryText: `🤝 가위바위보 데스매치 ${MAX_SUDDEN_DEATH}차전까지 모두 비겼습니다! 이번 판은 승자가 없습니다.`,
      winner: null,
      winnerNumber: null,
      winnerChoiceLabel: null,
      buckets,
    });
  }

  evaluatePickingPhase(timedOut = false) {
    if (this.phase !== 'PICKING') return;
    this.clearTimers();

    if (this.gameType === 'rps') {
      this.evaluateRpsPhase(timedOut);
      return;
    }

    const now = Date.now();
    // 시간 초과 미제출자 탈락 처리
    if (timedOut) {
      for (const p of this.players.values()) {
        if (!p.eliminated && p.pick === null) {
          p.eliminated = true;
          p.eliminatedReason = '30초 시간 초과 탈락';
          p.eliminatedAt = now;
          this.addSystemChat(`⏰ ${p.member}님 30초 시간 초과로 탈락!`);
        }
      }
    }

    const validPickers = [...this.players.values()].filter(
      (p) => !p.eliminated && typeof p.pick === 'number' && p.pick >= 1 && p.pick <= 9
    );

    const mapByNum = new Map();
    for (let n = 1; n <= 9; n++) mapByNum.set(n, []);
    for (const p of validPickers) {
      mapByNum.get(p.pick).push(p.member);
    }

    const uniqueNums = [];
    for (let n = 1; n <= 9; n++) {
      if (mapByNum.get(n).length === 1) uniqueNums.push(n);
    }

    const winnerNumber = uniqueNums.length > 0 ? Math.min(...uniqueNums) : null;
    const winner = winnerNumber !== null ? mapByNum.get(winnerNumber)[0] : null;

    const buckets = [];
    for (let n = 1; n <= 9; n++) {
      const members = mapByNum.get(n);
      let status = 'empty';
      if (members.length >= 2) status = 'duplicate';
      else if (members.length === 1) status = n === winnerNumber ? 'winner' : 'unique_lost';
      buckets.push({ number: n, members, status });
    }

    const subRoundRecord = {
      step: this.suddenDeathCount,
      gameType: 'number',
      title:
        this.suddenDeathCount === 0
          ? '본선 라운드'
          : `서든데스 ${this.suddenDeathCount}차전`,
      buckets,
      winner,
      winnerNumber,
      winnerChoiceLabel: winnerNumber !== null ? `숫자 ${winnerNumber}` : null,
      validCount: validPickers.length,
      evaluatedAt: now,
    };
    this.subRoundHistory.push(subRoundRecord);
    this.lastReveal = subRoundRecord;

    // 1) 전원 이탈/시간 초과로 유효 제출자 0명 (단, 중도 이탈로 생존자 1명 남은 경우는 부전승)
    const aliveRemaining = [...this.players.values()].filter((p) => !p.eliminated);
    if (validPickers.length === 0) {
      if (!timedOut && aliveRemaining.length === 1) {
        const sole = aliveRemaining[0];
        this.finishRound({
          outcome: 'WINNER',
          summaryText: `🏆 타 참가자 이탈로 최후 생존자 ${sole.member}님이 부전승 우승했습니다!`,
          winner: sole.member,
          winnerNumber: null,
          winnerChoiceLabel: '상대 이탈 부전승',
          buckets,
        });
        return;
      }
      this.finishRound({
        outcome: 'NO_SURVIVORS',
        summaryText: '전원 탈락(이탈 또는 시간 초과)으로 우승자 없이 종료되었습니다.',
        winner: null,
        winnerNumber: null,
        winnerChoiceLabel: null,
        buckets,
      });
      return;
    }

    // 2) 단독 최저 숫자 우승자 탄생!
    if (winner && winnerNumber !== null) {
      const summaryText = `🏆 ${winner}님이 중복 없는 최저 숫자 [${winnerNumber}]로 단독 우승했습니다!`;
      this.finishRound({
        outcome: 'WINNER',
        summaryText,
        winner,
        winnerNumber,
        winnerChoiceLabel: `숫자 ${winnerNumber}`,
        buckets,
      });
      return;
    }

    // 3) 전원 중복 충돌! -> 서든데스 재경기 (최대 3회)
    if (this.suddenDeathCount < MAX_SUDDEN_DEATH) {
      this.suddenDeathCount += 1;
      this.phase = 'COLLISION';
      this.phaseStartedAt = now;
      this.phaseEndsAt = now + COLLISION_PAUSE_MS;

      this.addSystemChat(
        `💥 전원 중복 충돌! 유일한 숫자가 없습니다! 10초 뒤 서든데스 재경기 (${this.suddenDeathCount}/${MAX_SUDDEN_DEATH}차전 · 30초) 시작!`
      );
      this.broadcastState();

      this.phaseTimer = setTimeout(() => {
        this.startPickingPhase();
      }, COLLISION_PAUSE_MS);
      return;
    }

    // 4) 서든데스 3차전까지 전원 중복 -> 무승부 종료
    this.finishRound({
      outcome: 'DRAW_MAX_RETRIES',
      summaryText: `🤝 서든데스 ${MAX_SUDDEN_DEATH}차전까지 전원 중복 충돌! 이번 판은 무승부로 종료되었습니다.`,
      winner: null,
      winnerNumber: null,
      winnerChoiceLabel: null,
      buckets,
    });
  }

  async finishRound({ outcome, summaryText, winner, winnerNumber, winnerChoiceLabel = null, buckets }) {
    this.clearTimers();
    const now = Date.now();
    this.phase = 'FINISHED';
    this.phaseStartedAt = now;
    this.phaseEndsAt = now + FINISHED_HOLD_MS;

    const isRealReward = this.mode !== 'test' && outcome === 'WINNER' && Boolean(winner);
    const isBotWinner = winner ? Boolean(this.players.get(winner)?.isBot) : false;

    let rewardGranted = false;
    let newTicketBalance = null;

    if (isRealReward && !isBotWinner) {
      try {
        const res = await grantMinigameWinnerTickets(winner, {
          roundId: this.roundId,
          mode: this.mode,
          gameType: this.gameType,
          winnerNumber,
          winnerChoiceLabel,
          participantsCount: this.players.size,
          suddenDeathCount: this.suddenDeathCount,
        });
        rewardGranted = res.granted;
        newTicketBalance = res.newBalance;
      } catch (err) {
        console.error('[reward] Failed to grant tickets:', err);
      }
    }

    const summary = {
      roundId: this.roundId,
      mode: this.mode,
      gameType: this.gameType,
      outcome,
      summaryText,
      winner,
      winnerNumber,
      winnerChoiceLabel,
      rewardTickets: rewardGranted ? REWARD_TICKETS : 0,
      newTicketBalance,
      participantsCount: this.players.size,
      participants: [...this.players.values()].map((p) => ({
        member: p.member,
        isBot: p.isBot,
        eliminated: p.eliminated,
        eliminatedReason: p.eliminatedReason,
      })),
      suddenDeathCount: this.suddenDeathCount,
      buckets,
      subRoundHistory: this.subRoundHistory,
      finishedAt: now,
      kstTime: formatKstString(now),
    };

    this.lastFinishedSummary = summary;

    if (rewardGranted) {
      this.addSystemChat(
        `🎟️ ${winner}님에게 뽑기권 +${REWARD_TICKETS}장이 즉시 지급되었습니다! (보유 ${newTicketBalance}장)`
      );
    } else {
      this.addSystemChat(summaryText);
    }

    // 실전(정규/게릴라) 라운드는 DB 히스토리 저장 & 텔레그램 알림
    if (this.mode !== 'test' && outcome !== 'NO_PLAYERS') {
      saveMinigameHistory(summary).catch(() => {});
      const modeName = this.mode === 'guerrilla' ? '게릴라 미니게임' : '정규 미니게임(14:00)';
      const winDetailText =
        this.gameType === 'solo'
          ? '단독 입장 자동 승리'
          : this.gameType === 'rps'
          ? `가위바위보 ${winnerChoiceLabel || ''}`
          : winnerNumber !== null
          ? `숫자 ${winnerNumber}`
          : winnerChoiceLabel || '부전승';
      const teleMsg =
        outcome === 'WINNER'
          ? `🎲 <b>[AIAL ${modeName} 결과]</b>\n` +
            `━━━━━━━━━━━━━━━━━━\n` +
            `🏆 <b>단독 우승:</b> <b>${winner}</b> (${winDetailText})\n` +
            `🎟️ <b>보상 지급:</b> 뽑기권 <b>+${REWARD_TICKETS}장</b>${
              newTicketBalance !== null ? ` (보유 ${newTicketBalance}장)` : ''
            }\n` +
            `👥 <b>참가 인원:</b> ${this.players.size}명 (데스매치/서든데스 ${this.suddenDeathCount}회)\n` +
            `⏰ <b>종료 시각:</b> ${summary.kstTime} (KST)\n` +
            `━━━━━━━━━━━━━━━━━━`
          : `🎲 <b>[AIAL ${modeName} 결과]</b>\n` +
            `• ${summaryText}\n` +
            `• 참가 인원: ${this.players.size}명 · 종료: ${summary.kstTime} (KST)`;
      sendTelegramAlert(teleMsg).catch(() => {});
    }

    this.broadcastState();

    // 60초 후 자동으로 IDLE 복귀 (단, lastFinishedSummary는 화면에 유지)
    this.phaseTimer = setTimeout(() => {
      if (this.phase === 'FINISHED') {
        this.resetToIdle(false);
      }
    }, FINISHED_HOLD_MS);
  }

  resetToIdle(announce = true) {
    this.clearTimers();
    this.phase = 'IDLE';
    this.gameType = 'number';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.suddenDeathCount = 0;
    this.players.clear();
    this.ipToMember.clear();
    for (const ws of this.clients) {
      ws.joinedMember = null;
    }
    if (announce) {
      this.addSystemChat('🔄 관리자에 의해 게임방이 대기 상태로 초기화되었습니다.');
    }
    this.broadcastState();
  }

  addTestBots(count = 1) {
    if (this.phase !== 'LOBBY' || this.mode !== 'test') {
      return { ok: false, message: '테스트 방 대기실(LOBBY)에서만 AI 봇을 추가할 수 있습니다.' };
    }
    let added = 0;
    for (const botName of BOT_NAMES) {
      if (added >= count) break;
      if (this.players.has(botName)) continue;
      this.players.set(botName, {
        member: botName,
        ip: `bot:${botName}`,
        maskedIp: 'BOT',
        isBot: true,
        ws: null,
        joinedAt: Date.now(),
        pick: null,
        pickedAt: null,
        eliminated: false,
        eliminatedReason: null,
        eliminatedAt: null,
      });
      added += 1;
    }
    if (added > 0) {
      this.addSystemChat(`🤖 테스트용 AI 봇 ${added}명이 입장했습니다! (총 ${this.players.size}명)`);
      this.broadcastState();
    }
    return { ok: true, added };
  }

  kickPlayer(member) {
    if (!this.players.has(member)) return false;
    const p = this.players.get(member);
    if (this.phase === 'LOBBY') {
      this.players.delete(member);
      if (this.ipToMember.get(p.ip) === member) this.ipToMember.delete(p.ip);
      if (p.ws) {
        p.ws.joinedMember = null;
        this.sendToClient(p.ws, { type: 'kicked', message: '관리자에 의해 대기실에서 퇴장되었습니다.' });
      }
      this.addSystemChat(`🚫 관리자가 ${member}님을 퇴장시켰습니다.`);
      this.broadcastState();
      return true;
    }
    this.eliminatePlayer(member, '관리자 강제 퇴장');
    return true;
  }

  handleChat(ws, rawText, customNick) {
    const now = Date.now();
    if (now - (ws.lastChatAt || 0) < 700) return;
    const text = String(rawText || '').trim().slice(0, 140);
    if (!text) return;
    ws.lastChatAt = now;

    const sender = ws.joinedMember || (customNick && VALID_MEMBER_SET.has(customNick) ? customNick : `관전자(${maskIp(ws.clientIp)})`);
    const isPlayer = Boolean(ws.joinedMember);

    const msg = {
      id: `chat_${now}_${Math.random().toString(36).slice(2, 6)}`,
      system: false,
      sender,
      isPlayer,
      text,
      ts: now,
    };
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 80) this.chatMessages.shift();
    this.broadcast({ type: 'chat_message', message: msg });
  }

  buildStateForClient(ws) {
    const now = Date.now();
    const nextSchedule = this.getNextScheduleInfo(now);
    const isAdmin = Boolean(ws?.isAdmin);
    const myMember = ws?.joinedMember || null;
    const myPlayer = myMember ? this.players.get(myMember) : null;

    const playersList = [...this.players.values()].map((p) => ({
      member: p.member,
      isBot: p.isBot,
      hasPicked: p.pick !== null,
      eliminated: p.eliminated,
      eliminatedReason: p.eliminatedReason,
      joinedAt: p.joinedAt,
      ...(isAdmin ? { ip: p.ip } : {}),
    }));

    return {
      serverNow: now,
      onlineConnections: this.clients.size,
      phase: this.phase,
      mode: this.mode,
      gameType: this.gameType,
      roundId: this.roundId,
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      suddenDeathCount: this.suddenDeathCount,
      maxSuddenDeath: MAX_SUDDEN_DEATH,
      rewardTickets: REWARD_TICKETS,
      nextSchedule,
      players: playersList,
      myMember,
      myPick: myPlayer ? myPlayer.pick : null,
      myEliminated: myPlayer ? myPlayer.eliminated : false,
      myEliminatedReason: myPlayer ? myPlayer.eliminatedReason : null,
      lastReveal: this.phase === 'COLLISION' || this.phase === 'FINISHED' ? this.lastReveal : null,
      lastFinishedSummary: this.lastFinishedSummary,
      subRoundHistory: this.phase === 'COLLISION' || this.phase === 'FINISHED' ? this.subRoundHistory : [],
      members: MEMBERS,
    };
  }

  sendToClient(ws, payload) {
    if (ws && ws.readyState === 1) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {}
    }
  }

  broadcast(payload) {
    const str = JSON.stringify(payload);
    for (const ws of this.clients) {
      if (ws.readyState === 1) {
        try {
          ws.send(str);
        } catch {}
      }
    }
  }

  broadcastOnlineCount() {
    this.broadcast({
      type: 'online_count',
      onlineConnections: this.clients.size,
      serverNow: Date.now(),
    });
  }

  broadcastState() {
    for (const ws of this.clients) {
      this.sendToClient(ws, {
        type: 'state',
        state: this.buildStateForClient(ws),
      });
    }
  }
}
