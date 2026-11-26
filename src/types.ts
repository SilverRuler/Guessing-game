export type GamePhase = 'IDLE' | 'LOBBY' | 'WARNING' | 'PICKING' | 'COLLISION' | 'FINISHED';
export type GameMode = 'regular' | 'guerrilla' | 'test';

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
  members: string[];
  status: 'empty' | 'duplicate' | 'winner' | 'unique_lost';
}

export interface SubRoundRecord {
  step: number;
  title: string;
  buckets: NumberBucket[];
  winner: string | null;
  winnerNumber: number | null;
  validCount: number;
  evaluatedAt: number;
}

export interface FinishedSummary {
  roundId: string;
  mode: GameMode;
  outcome: 'WINNER' | 'DRAW_MAX_RETRIES' | 'NO_SURVIVORS' | 'NO_PLAYERS';
  summaryText: string;
  winner: string | null;
  winnerNumber: number | null;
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
