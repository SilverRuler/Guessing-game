import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { WebSocketServer } from 'ws';
import {
  PORT,
  WINNER_SITE_URL,
  GACHA_SITE_URL,
  extractClientIp,
  getDb,
  getRecentMinigameHistory,
  isAdminCreds,
} from './config.mjs';
import { GuessingGameEngine } from './gameEngine.mjs';

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '128kb' }));
app.use(express.text({ type: 'text/plain', limit: '64kb' }));

const engine = new GuessingGameEngine();

// REST API
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    phase: engine.phase,
    mode: engine.mode,
    playersCount: engine.players.size,
    onlineConnections: engine.clients.size,
    serverNow: Date.now(),
  });
});

app.get('/api/config', (_req, res) => {
  res.json({
    ok: true,
    winnerSiteUrl: WINNER_SITE_URL,
    gachaSiteUrl: GACHA_SITE_URL,
  });
});

app.get('/api/history', async (_req, res) => {
  const history = await getRecentMinigameHistory(20);
  res.json({ ok: true, history });
});

app.post('/api/admin/verify', (req, res) => {
  const id = req.body?.adminId || req.headers['x-admin-id'];
  const pw = req.body?.adminPw || req.headers['x-admin-pw'];
  if (!isAdminCreds(id, pw)) {
    return res.status(401).json({ ok: false, message: '관리자 인증 실패' });
  }
  return res.json({ ok: true });
});

// sendBeacon 폴백: 모바일 앱 전환 / 새로고침 직전 즉시 탈락 신호 수신
app.post('/api/tab-leave', (req, res) => {
  try {
    let body = req.body;
    if (typeof body === 'string') {
      body = JSON.parse(body);
    }
    const member = String(body?.member || '').trim();
    const reason = String(body?.reason || '화면 이탈 / 새로고침').slice(0, 60);
    const ip = extractClientIp(req);
    engine.handleTabLeaveByMember(member, ip, reason);
  } catch {}
  res.status(204).end();
});

// Static frontend (when served directly without Nginx)
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
  const ip = extractClientIp(req);
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  engine.registerClient(ws, ip);

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      if (!msg || typeof msg !== 'object') return;

      switch (msg.type) {
        case 'ping':
          engine.sendToClient(ws, { type: 'pong', serverNow: Date.now() });
          break;
        case 'admin_auth': {
          const ok = isAdminCreds(msg.adminId, msg.adminPw);
          ws.isAdmin = ok;
          engine.sendToClient(ws, { type: 'admin_auth_result', ok });
          if (ok) {
            engine.sendToClient(ws, { type: 'state', state: engine.buildStateForClient(ws) });
          }
          break;
        }
        case 'join':
          engine.handleJoin(ws, msg.member);
          break;
        case 'leave':
          engine.handleLeaveLobby(ws);
          break;
        case 'pick':
          engine.handlePick(ws, msg.number);
          break;
        case 'tab_hidden':
          if (ws.joinedMember) {
            engine.handleTabLeaveByMember(
              ws.joinedMember,
              ws.clientIp,
              String(msg.reason || '화면 이탈 (백그라운드 전환)').slice(0, 60)
            );
          }
          break;
        case 'chat':
          engine.handleChat(ws, msg.text, msg.nick);
          break;
        case 'admin_open_lobby': {
          if (!ws.isAdmin && !isAdminCreds(msg.adminId, msg.adminPw)) {
            engine.sendToClient(ws, { type: 'error', message: '관리자 권한이 필요합니다.' });
            break;
          }
          ws.isAdmin = true;
          const mode = msg.mode === 'test' ? 'test' : 'guerrilla';
          const waitSec = Math.max(10, Math.min(300, Number(msg.waitSec) || 60));
          engine.openLobby({
            mode,
            durationMs: waitSec * 1000,
            openedBy: mode === 'test' ? '관리자(테스트)' : '관리자(게릴라)',
          });
          break;
        }
        case 'admin_close_lobby_now': {
          if (!ws.isAdmin && !isAdminCreds(msg.adminId, msg.adminPw)) break;
          ws.isAdmin = true;
          engine.closeLobbyAndStart();
          break;
        }
        case 'admin_add_bots': {
          if (!ws.isAdmin && !isAdminCreds(msg.adminId, msg.adminPw)) break;
          ws.isAdmin = true;
          const res = engine.addTestBots(Math.max(1, Math.min(6, Number(msg.count) || 1)));
          if (!res.ok) {
            engine.sendToClient(ws, { type: 'error', message: res.message });
          }
          break;
        }
        case 'admin_kick': {
          if (!ws.isAdmin && !isAdminCreds(msg.adminId, msg.adminPw)) break;
          ws.isAdmin = true;
          engine.kickPlayer(String(msg.member || ''));
          break;
        }
        case 'admin_reset': {
          if (!ws.isAdmin && !isAdminCreds(msg.adminId, msg.adminPw)) break;
          ws.isAdmin = true;
          engine.resetToIdle(true);
          break;
        }
        default:
          break;
      }
    } catch {}
  });

  ws.on('close', () => {
    engine.unregisterClient(ws);
  });
});

// WebSocket 좀비 연결 감지 (10초 핑 -> 끊긴 모바일 감지 속도 확보)
const wsHeartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {}
  }
}, 10_000);

wss.on('close', () => clearInterval(wsHeartbeat));

// 서버 부팅 시 DB 워밍업
getDb().catch(() => {});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[guessing-game] Listening on http://127.0.0.1:${PORT} (WS path /ws)`);
});
