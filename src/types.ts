export type GamePhase = 'IDLE' | 'LOBBY' | 'WARNING' | 'PICKING' | 'COLLISION' | 'FINISHED';
export type GameMode = 'regular' | 'guerrilla' | 'test';
export type GameType = 'number' | 'rps' | 'solo';

export interface MemberDef {
  id: string;
  name: string;
  color: string;
}

export interface PlayerView {
  member: string;
  isBot: boolean;
  hasPicked: boolean;
  eliminated: boolean;
  eliminatedReason: string | null;
  joinedAt: number;
  ip?: string;
}

export interface NumberBucket {
  number: number;
  label?: string;
  members: string[];
  status: 'empty' | 'duplicate' | 'winner' | 'unique_lost';
}

export interface SubRoundRecord {
  step: number;
  gameType?: GameType;
  title: string;
  buckets: NumberBucket[];
  winner: string | null;
  winnerNumber: number | null;
  winnerChoiceLabel?: string | null;
  validCount: number;
  evaluatedAt: number;
}

export interface FinishedSummary {
  roundId: string;
  mode: GameMode;
  gameType?: GameType;
  outcome: 'WINNER' | 'DRAW_MAX_RETRIES' | 'NO_SURVIVORS' | 'NO_PLAYERS';
  summaryText: string;
  winner: string | null;
  winnerNumber: number | null;
  winnerChoiceLabel?: string | null;
  rewardTickets: number;
  newTicketBalance: number | null;
  participantsCount: number;
  participants: Array<{
    member: string;
    isBot: boolean;
    eliminated: boolean;
    eliminatedReason: string | null;
  }>;
  suddenDeathCount: number;
  buckets: NumberBucket[];
  subRoundHistory: SubRoundRecord[];
  finishedAt: number;
  kstTime: string;
}

export interface GameStatePayload {
  serverNow: number;
  onlineConnections: number;
  phase: GamePhase;
  mode: GameMode;
  gameType?: GameType;
  roundId: string | null;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  suddenDeathCount: number;
  maxSuddenDeath: number;
  rewardTickets: number;
  nextSchedule: {
    startAt: number;
    endAt: number;
    label: string;
  };
  players: PlayerView[];
  myMember: string | null;
  myPick: number | null;
  myEliminated: boolean;
  myEliminatedReason: string | null;
  lastReveal: SubRoundRecord | null;
  lastFinishedSummary: FinishedSummary | null;
  subRoundHistory: SubRoundRecord[];
  members: MemberDef[];
}

export interface ChatMessage {
  id: string;
  system: boolean;
  sender: string;
  isPlayer?: boolean;
  text: string;
  ts: number;
}
