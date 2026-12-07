import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { MongoClient } from 'mongodb';

function loadEnvFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch (err) {
    console.warn('[config] Failed to load env file:', filePath, err?.message);
  }
}

// 우선순위: 로컬 .env.local -> 로컬 .env -> oci2 공용 AIAL_Winner/.env.local
loadEnvFile(path.resolve(process.cwd(), '.env.local'));
loadEnvFile(path.resolve(process.cwd(), '.env'));
loadEnvFile('/root/AIAL_Winner/.env.local');

export const PORT = Number(process.env.GUESSING_PORT || process.env.PORT || 4501);
export const ADMIN_ID = process.env.ADMIN_ID || 'aaa';
export const ADMIN_PW = process.env.ADMIN_PW || 'bbb';
export const REWARD_TICKETS = 5;
export const WINNER_SITE_URL = process.env.WINNER_SITE_URL || 'https://win.silverruler.cloud';
export const GACHA_SITE_URL = process.env.GACHA_SITE_URL || 'https://gacha2.silverruler.cloud';

export const MEMBERS = [
  { id: 'gye', name: '계', color: 'emerald' },
  { id: 'sunbin', name: '썬빈', color: 'amber' },
  { id: 'myamizhang', name: '먀미장 킴', color: 'rose' },
  { id: 'gangmaeng', name: '강맹', color: 'blue' },
  { id: 'eomeong', name: '엄엉', color: 'purple' },
  { id: 'zaragwan', name: '자라관', color: 'teal' },
  { id: 'balbal', name: '발발', color: 'orange' },
  { id: 'jaejjol', name: '재쫄', color: 'cyan' },
  { id: 'iricorp', name: '주식회사이리', color: 'indigo' },
  { id: 'samsungkim', name: '삼성킴', color: 'sky' },
  { id: 'munth', name: '문탷', color: 'fuchsia' },
  { id: 'okhyeong', name: '옥형', color: 'lime' },
];

export const VALID_MEMBER_SET = new Set(MEMBERS.map((m) => m.name));

let mongoClient = null;
let mongoDb = null;

export async function getDb() {
  if (mongoDb) return mongoDb;
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB_NAME || 'aial_winner';
  if (!uri) {
    console.warn('[db] MONGODB_URI is not configured; running without DB persistence.');
    return null;
  }
  try {
    mongoClient = new MongoClient(uri, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 5000,
    });
    await mongoClient.connect();
    mongoDb = mongoClient.db(dbName);
    console.log(`[db] Connected to MongoDB (${dbName})`);
    return mongoDb;
  } catch (err) {
    console.error('[db] MongoDB connection failed:', err?.message);
    mongoClient = null;
    mongoDb = null;
    return null;
  }
}

export function formatKstString(ms = Date.now()) {
  return new Date(ms + 9 * 3600 * 1000)
    .toISOString()
    .replace('T', ' ')
    .substring(0, 19);
}

export function getKstParts(ms = Date.now()) {
  const kst = new Date(ms + 9 * 3600 * 1000);
  const year = kst.getUTCFullYear();
  const month = kst.getUTCMonth() + 1;
  const day = kst.getUTCDate();
  const hour = kst.getUTCHours();
  const minute = kst.getUTCMinutes();
  const second = kst.getUTCSeconds();
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, hour, minute, second, dateKey };
}

export function kstToUtcMs(year, month, day, hour, minute, second = 0) {
  return Date.UTC(year, month - 1, day, hour, minute, second, 0) - 9 * 3600 * 1000;
}

export function normalizeIp(raw) {
  if (!raw) return 'unknown';
  let clean = String(raw).trim().toLowerCase();
  if (clean.startsWith('::ffff:')) clean = clean.slice(7);
  return clean || 'unknown';
}

export function extractClientIp(req) {
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    const first = xff.split(',')[0].trim();
    if (first) return normalizeIp(first);
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return normalizeIp(realIp);
  }
  const cfIp = req.headers?.['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return normalizeIp(cfIp);
  }
  return normalizeIp(req.socket?.remoteAddress || '127.0.0.1');
}

export function maskIp(ip) {
  const clean = normalizeIp(ip);
  if (clean.includes('.')) {
    const parts = clean.split('.');
    if (parts.length >= 2) return `${parts[0]}.${parts[1]}`;
  }
  return clean;
}

export function isAdminCreds(id, pw) {
  return Boolean(id && pw && id === ADMIN_ID && pw === ADMIN_PW);
}

/**
 * 우승자에게 AIAL 가챠권 +5장 원자적 지급 + gacha_logs 기록
 */
export async function grantMinigameWinnerTickets(member, meta = {}) {
  const db = await getDb();
  if (!db) return { granted: false, newBalance: null };

  const now = Date.now();
  const res = await db.collection('gacha_tickets').findOneAndUpdate(
    { _id: member },
    {
      $inc: { tickets: REWARD_TICKETS, totalEarned: REWARD_TICKETS },
      $set: { member, updatedAt: now },
      $setOnInsert: { totalPlayed: 0, totalWins: 0 },
    },
    { upsert: true, returnDocument: 'after' }
  );
  const newBalance = typeof res?.tickets === 'number' ? res.tickets : REWARD_TICKETS;

  const logId = `glog_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const modeLabel = meta.mode === 'guerrilla' ? '게릴라 미니게임' : '미니게임';
  const winDetail =
    meta.gameType === 'solo'
      ? '단독 입장 자동 승리'
      : meta.gameType === 'rps'
      ? `가위바위보 [${meta.winnerChoiceLabel || meta.winnerNumber}] 승리`
      : `단독 최저 숫자 [${meta.winnerNumber}] 우승`;
  const msg = `🎲 [${modeLabel} 우승] ${member}님이 ${winDetail}로 가챠권 +${REWARD_TICKETS}장을 획득했습니다! (보유 ${newBalance}장)`;

  await db.collection('gacha_logs').insertOne({
    _id: logId,
    id: logId,
    type: 'minigame_win',
    member,
    message: msg,
    meta: {
      game: 'guessing-game',
      gameType: meta.gameType || 'number',
      roundId: meta.roundId || null,
      mode: meta.mode || 'regular',
      winnerNumber: meta.winnerNumber,
      winnerChoiceLabel: meta.winnerChoiceLabel || null,
      participantsCount: meta.participantsCount || 0,
      suddenDeathCount: meta.suddenDeathCount || 0,
      ticketsGranted: REWARD_TICKETS,
      newBalance,
    },
    kstTime: formatKstString(now),
    createdAt: now,
  });

  return { granted: true, newBalance };
}

export async function saveMinigameHistory(record) {
  const db = await getDb();
  if (!db) return;
  try {
    await db.collection('minigame_history').insertOne({
      _id: record.roundId,
      ...record,
    });
  } catch (err) {
    console.warn('[db] Failed to save minigame_history:', err?.message);
  }
}

export async function getRecentMinigameHistory(limit = 15) {
  const db = await getDb();
  if (!db) return [];
  try {
    return await db
      .collection('minigame_history')
      .find({}, { projection: { _id: 0 } })
      .sort({ finishedAt: -1 })
      .limit(limit)
      .toArray();
  } catch (err) {
    console.warn('[db] Failed to read minigame_history:', err?.message);
    return [];
  }
}

export async function sendTelegramAlert(htmlText) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  const bodyStr = JSON.stringify({
    chat_id: chatId,
    text: htmlText,
    parse_mode: 'HTML',
  });

  await new Promise((resolve) => {
    const req = https.request(
      {
        hostname: 'api.telegram.org',
        port: 443,
        path: `/bot${token}/sendMessage`,
        method: 'POST',
        family: 4,
        timeout: 8000,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(bodyStr),
        },
      },
      (res) => {
        res.resume();
        res.on('end', () => resolve());
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve();
    });
    req.on('error', () => resolve());
    req.write(bodyStr);
    req.end();
  });
}
