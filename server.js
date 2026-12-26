const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const multer = require('multer');
const cors = require('cors');
const localtunnel = require('localtunnel');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const PUBLIC_DIR = path.join(__dirname, 'public');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const MAX_SLOTS = 25;

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

const GAME_PROFILES = {
  bgmi: {
    id: 'bgmi',
    name: 'BGMI',
    shortBadge: 'BG',
    maxSlots: MAX_SLOTS,
    hint: 'White slot digits on dark card • Bottom-Left Logo + TeamX Banner • Top-Left Team Eliminations Logo',
    snapBannerHeightRatio: 0.46,
    snapBannerWidthRatio: 2.65,
    ocrBox: {
      x: 0.036,
      y: 0.785,
      width: 0.044,
      height: 0.068
    },
    overlayLayout: {
      canvasWidth: 1920,
      canvasHeight: 1080,
      showLogo: true,
      showNameBanner: true,
      showTopLeftLogo: true,
      fontFamily: 'Barlow Condensed',
      logoBox: {
        x: 68,
        y: 846,
        width: 92,
        height: 92,
        radius: 0,
        padding: 2,
        borderColor: 'rgba(255, 255, 255, 0.18)',
        borderWidth: 1,
        fit: 'contain',
        shadow: true,
        showFallbackNumber: false
      },
      nameBanner: {
        x: 160,
        y: 846,
        width: 240,
        height: 42,
        shape: 'rectangle',
        skewDeg: -20,
        radius: 0,
        borderColor: 'rgba(255, 255, 255, 0)',
        borderWidth: 0,
        fontSize: 22,
        letterSpacing: 0.8,
        fontWeight: 800,
        fontStyle: 'normal',
        textAlign: 'left',
        textShadow: true,
        uppercase: true,
        paddingLeft: 14,
        paddingRight: 14
      },
      topLeftLogoBox: {
        x: 112,
        y: 120,
        width: 44,
        height: 44,
        radius: 0,
        padding: 2,
        bgColor: '#0c0e12',
        useTeamBg: false,
        borderColor: 'rgba(255, 255, 255, 0)',
        borderWidth: 0,
        fit: 'contain',
        shadow: false
      },
      hideIfUnassigned: true,
      showCalibrationFrame: false,
      autoAlignToOcr: false,
      groupBottomCards: false,
      autoHideTimeoutMs: 2500,
      animationMs: 180
    },
    ocrSettings: {
      fps: 6,
      stabilityFrames: 2,
      minConfidence: 40,
      polarity: 'white-on-dark',
      whiteThreshold: 190,
      darkThreshold: 130,
      minSlot: 1,
      maxSlot: MAX_SLOTS
    }
  },
  scarfall2: {
    id: 'scarfall2',
    name: 'ScarFall 2.0',
    shortBadge: 'SF',
    maxSlots: MAX_SLOTS,
    hint: 'Dark slot digits on white badge • Sharp Rectangle Team Banner matching header height',
    snapBannerHeightRatio: 1.0,
    snapBannerWidthRatio: 3.1,
    ocrBox: {
      x: 0.025,
      y: 0.778,
      width: 0.028,
      height: 0.044
    },
    overlayLayout: {
      canvasWidth: 1920,
      canvasHeight: 1080,
      showLogo: true,
      showNameBanner: true,
      showTopLeftLogo: false,
      fontFamily: 'Barlow Condensed',
      logoBox: {
        x: 48,
        y: 840,
        width: 54,
        height: 48,
        radius: 0,
        padding: 2,
        borderColor: 'rgba(255, 255, 255, 0.22)',
        borderWidth: 1,
        fit: 'contain',
        shadow: true,
        showFallbackNumber: false
      },
      nameBanner: {
        x: 102,
        y: 840,
        width: 220,
        height: 48,
        shape: 'rectangle',
        skewDeg: -24,
        radius: 0,
        borderColor: 'rgba(255, 255, 255, 0)',
        borderWidth: 0,
        fontSize: 22,
        letterSpacing: 0.8,
        fontWeight: 800,
        fontStyle: 'normal',
        textAlign: 'left',
        textShadow: true,
        uppercase: true,
        paddingLeft: 14,
        paddingRight: 14
      },
      topLeftLogoBox: {
        x: 112,
        y: 120,
        width: 44,
        height: 44,
        radius: 0,
        padding: 2,
        bgColor: '#0c0e12',
        useTeamBg: false,
        borderColor: 'rgba(255, 255, 255, 0)',
        borderWidth: 0,
        fit: 'contain',
        shadow: false
      },
      hideIfUnassigned: true,
      showCalibrationFrame: false,
      autoAlignToOcr: false,
      groupBottomCards: false,
      autoHideTimeoutMs: 2500,
      animationMs: 180
    },
    ocrSettings: {
      fps: 6,
      stabilityFrames: 2,
      minConfidence: 40,
      polarity: 'dark-on-light',
      whiteThreshold: 190,
      darkThreshold: 130,
      minSlot: 1,
      maxSlot: MAX_SLOTS
    }
  }
};

function getGameProfile(gameId) {
  return GAME_PROFILES[gameId] || GAME_PROFILES.bgmi;
}

function cloneJson(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function createDefaultConfig(gameId = 'bgmi') {
  const profile = getGameProfile(gameId);
  return {
    ocrBox: cloneJson(profile.ocrBox),
    overlayLayout: cloneJson(profile.overlayLayout),
    ocrSettings: cloneJson(profile.ocrSettings),
    obsConfig: {
      url: 'ws://127.0.0.1:4455',
      sourceName: '',
      fps: 6
    }
  };
}

function sanitizeConfigForGame(rawCfg = {}, gameId = 'bgmi') {
  const def = createDefaultConfig(gameId);
  const rawLayout = rawCfg.overlayLayout || {};
  const rawLogo = rawLayout.logoBox || {};
  const rawBanner = rawLayout.nameBanner || {};
  const rawTopLeft = rawLayout.topLeftLogoBox || {};
  const rawOcr = rawCfg.ocrSettings || {};
  const rawObs = rawCfg.obsConfig || {};

  return {
    ocrBox: {
      x: Number.isFinite(rawCfg.ocrBox?.x) ? rawCfg.ocrBox.x : def.ocrBox.x,
      y: Number.isFinite(rawCfg.ocrBox?.y) ? rawCfg.ocrBox.y : def.ocrBox.y,
      width: Number.isFinite(rawCfg.ocrBox?.width) ? rawCfg.ocrBox.width : def.ocrBox.width,
      height: Number.isFinite(rawCfg.ocrBox?.height) ? rawCfg.ocrBox.height : def.ocrBox.height
    },
    overlayLayout: {
      canvasWidth: Number(rawLayout.canvasWidth) || def.overlayLayout.canvasWidth,
      canvasHeight: Number(rawLayout.canvasHeight) || def.overlayLayout.canvasHeight,
      showLogo: rawLayout.showLogo !== undefined ? Boolean(rawLayout.showLogo) : def.overlayLayout.showLogo,
      showNameBanner: rawLayout.showNameBanner !== undefined ? Boolean(rawLayout.showNameBanner) : def.overlayLayout.showNameBanner,
      showTopLeftLogo: rawLayout.showTopLeftLogo !== undefined ? Boolean(rawLayout.showTopLeftLogo) : def.overlayLayout.showTopLeftLogo,
      fontFamily: typeof rawLayout.fontFamily === 'string' && rawLayout.fontFamily ? rawLayout.fontFamily : def.overlayLayout.fontFamily,
      logoBox: { ...def.overlayLayout.logoBox, ...rawLogo },
      nameBanner: { ...def.overlayLayout.nameBanner, ...rawBanner },
      topLeftLogoBox: { ...def.overlayLayout.topLeftLogoBox, ...rawTopLeft },
      hideIfUnassigned: rawLayout.hideIfUnassigned !== undefined ? Boolean(rawLayout.hideIfUnassigned) : def.overlayLayout.hideIfUnassigned,
      showCalibrationFrame: rawLayout.showCalibrationFrame !== undefined ? Boolean(rawLayout.showCalibrationFrame) : def.overlayLayout.showCalibrationFrame,
      autoAlignToOcr: rawLayout.autoAlignToOcr !== undefined ? Boolean(rawLayout.autoAlignToOcr) : def.overlayLayout.autoAlignToOcr,
      groupBottomCards: rawLayout.groupBottomCards !== undefined ? Boolean(rawLayout.groupBottomCards) : Boolean(def.overlayLayout.groupBottomCards),
      autoHideTimeoutMs: Number.isFinite(rawLayout.autoHideTimeoutMs) ? rawLayout.autoHideTimeoutMs : def.overlayLayout.autoHideTimeoutMs,
      animationMs: Number.isFinite(rawLayout.animationMs) ? rawLayout.animationMs : def.overlayLayout.animationMs
    },
    ocrSettings: {
      fps: Number(rawOcr.fps) || def.ocrSettings.fps,
      stabilityFrames: Number(rawOcr.stabilityFrames) || def.ocrSettings.stabilityFrames,
      minConfidence: Number.isFinite(rawOcr.minConfidence) ? rawOcr.minConfidence : def.ocrSettings.minConfidence,
      polarity: ['white-on-dark', 'dark-on-light', 'auto'].includes(rawOcr.polarity) ? rawOcr.polarity : def.ocrSettings.polarity,
      whiteThreshold: Number.isFinite(rawOcr.whiteThreshold) ? rawOcr.whiteThreshold : def.ocrSettings.whiteThreshold,
      darkThreshold: Number.isFinite(rawOcr.darkThreshold) ? rawOcr.darkThreshold : def.ocrSettings.darkThreshold,
      minSlot: Number.isFinite(rawOcr.minSlot) ? rawOcr.minSlot : def.ocrSettings.minSlot,
      maxSlot: Number.isFinite(rawOcr.maxSlot) ? rawOcr.maxSlot : def.ocrSettings.maxSlot
    },
    obsConfig: {
      url: typeof rawObs.url === 'string' && rawObs.url ? rawObs.url : def.obsConfig.url,
      sourceName: typeof rawObs.sourceName === 'string' ? rawObs.sourceName : def.obsConfig.sourceName,
      fps: Number(rawObs.fps) || def.obsConfig.fps
    }
  };
}

function createDefaultTeams() {
  const teams = {};
  for (let i = 1; i <= MAX_SLOTS; i += 1) {
    teams[String(i)] = {
      slot: i,
      name: '',
      logoUrl: '',
      bannerColor: '#0e7490',
      logoBgColor: '#0c1824',
      textColor: '#ffffff'
    };
  }
  return teams;
}

function applySnapToOcrLayout(cfg, gameId = 'bgmi') {
  const profile = getGameProfile(gameId);
  const layout = cfg.overlayLayout;
  const cw = layout.canvasWidth || 1920;
  const ch = layout.canvasHeight || 1080;
  const box = cfg.ocrBox || profile.ocrBox;

  const logoW = Math.max(30, Math.round(box.width * cw));
  const logoH = Math.max(26, Math.round(box.height * ch));
  const logoX = Math.round(box.x * cw);
  const logoY = Math.round(box.y * ch);

  const hRatio = profile.snapBannerHeightRatio || 0.46;
  const wRatio = profile.snapBannerWidthRatio || 2.65;
  const bannerH = Math.max(24, Math.round(logoH * hRatio));
  const bannerW = Math.max(200, Math.round(logoW * wRatio));

  layout.logoBox = {
    ...layout.logoBox,
    x: logoX,
    y: logoY,
    width: logoW,
    height: logoH
  };
  layout.nameBanner = {
    ...layout.nameBanner,
    x: logoX + logoW,
    y: logoY,
    width: bannerW,
    height: bannerH,
    fontSize: Math.max(13, Math.round(bannerH * 0.56))
  };
}

function createDefaultGameConfigs() {
  return {
    bgmi: createDefaultConfig('bgmi'),
    scarfall2: createDefaultConfig('scarfall2')
  };
}

function loadState() {
  const defaultGameConfigs = createDefaultGameConfigs();
  const defaultState = {
    activeGame: 'bgmi',
    teams: createDefaultTeams(),
    gameConfigs: defaultGameConfigs,
    config: defaultGameConfigs.bgmi,
    activeSlot: {
      slot: null,
      source: 'none',
      confidence: 0,
      updatedAt: Date.now()
    },
    security: {
      adminPasscode: '',
      ngrokAuthtoken: ''
    }
  };

  if (!fs.existsSync(STATE_FILE)) {
    fs.writeFileSync(STATE_FILE, JSON.stringify(defaultState, null, 2), 'utf8');
    return defaultState;
  }

  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const mergedTeams = createDefaultTeams();
    if (parsed.teams && typeof parsed.teams === 'object') {
      for (let i = 1; i <= MAX_SLOTS; i += 1) {
        const key = String(i);
        if (parsed.teams[key]) {
          const { players: _dropPlayers, ...restTeam } = parsed.teams[key];
          mergedTeams[key] = {
            ...mergedTeams[key],
            ...restTeam,
            slot: i
          };
        }
      }
    }

    const activeGame = GAME_PROFILES[parsed.activeGame] ? parsed.activeGame : 'bgmi';
    const rawGameConfigs = parsed.gameConfigs || {};
    const gameConfigs = {
      bgmi: sanitizeConfigForGame(rawGameConfigs.bgmi || (activeGame === 'bgmi' ? parsed.config : {}), 'bgmi'),
      scarfall2: sanitizeConfigForGame(rawGameConfigs.scarfall2 || (activeGame === 'scarfall2' ? parsed.config : {}), 'scarfall2')
    };

    return {
      activeGame,
      teams: mergedTeams,
      gameConfigs,
      config: gameConfigs[activeGame],
      activeSlot: {
        ...defaultState.activeSlot,
        ...(parsed.activeSlot || {})
      },
      security: {
        ...defaultState.security,
        ...(parsed.security || {})
      }
    };
  } catch (err) {
    console.error('Failed to read state.json, using defaults:', err.message);
    return defaultState;
  }
}

let state = loadState();

function saveState() {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist state.json:', err.message);
  }
}

function getLocalNetworkUrls() {
  const urls = [`http://localhost:${PORT}`];
  const interfaces = os.networkInterfaces();
  for (const ifaceList of Object.values(interfaces)) {
    if (!ifaceList) continue;
    for (const iface of ifaceList) {
      if (iface.family === 'IPv4' && !iface.internal) {
        urls.push(`http://${iface.address}:${PORT}`);
      }
    }
  }
  return urls;
}

// Active tunnel state (ngrok, cloudflared, or localtunnel)
let tunnelState = {
  active: false,
  provider: null,
  url: null,
  starting: false,
  error: null,
  external: false
};
let activeTunnelHandle = null;

function fetchExistingNgrokUrl() {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:4040/api/tunnels', { timeout: 650 }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        return resolve(null);
      }
      let raw = '';
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => {
        try {
          const data = JSON.parse(raw);
          const tunnels = Array.isArray(data.tunnels) ? data.tunnels : [];
          const matchPort = tunnels.find((t) => {
            const addr = String((t.config && t.config.addr) || '');
            return typeof t.public_url === 'string'
              && t.public_url.startsWith('https://')
              && (addr.endsWith(`:${PORT}`) || addr === String(PORT));
          });
          const anyHttps = matchPort || tunnels.find((t) => typeof t.public_url === 'string' && t.public_url.startsWith('https://'));
          resolve(anyHttps ? anyHttps.public_url : null);
        } catch {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}

async function syncExternalNgrokIfIdle() {
  if (tunnelState.active || tunnelState.starting) return tunnelState;
  const existingUrl = await fetchExistingNgrokUrl();
  if (existingUrl) {
    tunnelState = {
      active: true,
      provider: 'ngrok',
      url: existingUrl,
      starting: false,
      error: null,
      external: true
    };
    broadcast({ type: 'tunnel_update', tunnel: tunnelState });
  }
  return tunnelState;
}

async function stopTunnel() {
  if (activeTunnelHandle) {
    try {
      if (typeof activeTunnelHandle.close === 'function') {
        activeTunnelHandle.close();
      } else if (typeof activeTunnelHandle.kill === 'function') {
        activeTunnelHandle.kill();
      }
    } catch (err) {
      console.error('Error stopping tunnel:', err.message);
    }
    activeTunnelHandle = null;
  }
  tunnelState = {
    active: false,
    provider: null,
    url: null,
    starting: false,
    error: null,
    external: false
  };
  broadcast({ type: 'tunnel_update', tunnel: tunnelState });
}

async function tryNgrokTunnel() {
  const existing = await fetchExistingNgrokUrl();
  if (existing) {
    return { proc: null, url: existing, external: true };
  }

  return new Promise((resolve, reject) => {
    const token = state.security && state.security.ngrokAuthtoken ? state.security.ngrokAuthtoken.trim() : '';
    const env = { ...process.env };
    if (token) env.NGROK_AUTHTOKEN = token;

    const proc = spawn('ngrok', ['http', String(PORT), '--log=stdout'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env
    });

    let settled = false;
    let stderrTail = '';
    const cleanupTimers = [];

    const finishError = (err) => {
      if (settled) return;
      settled = true;
      cleanupTimers.forEach((t) => clearTimeout(t));
      clearInterval(pollTimer);
      try { proc.kill(); } catch {}
      reject(err);
    };

    const finishSuccess = (url) => {
      if (settled) return;
      settled = true;
      cleanupTimers.forEach((t) => clearTimeout(t));
      clearInterval(pollTimer);
      resolve({ proc, url, external: false });
    };

    const inspectLog = (chunk) => {
      const text = chunk.toString();
      stderrTail = (stderrTail + text).slice(-1200);
      if (/ERR_NGROK_4018|authtoken/i.test(text) && !settled) {
        finishError(new Error('ngrok authtoken required. Paste your ngrok Authtoken in Customization & Remote Link (or run: ngrok config add-authtoken <TOKEN>).'));
        return;
      }
      const urlMatch = text.match(/https:\/\/[a-zA-Z0-9-]+\.ngrok(?:-free)?\.(?:app|io|dev)/);
      if (urlMatch && !settled) {
        finishSuccess(urlMatch[0]);
      }
    };

    proc.stdout.on('data', inspectLog);
    proc.stderr.on('data', inspectLog);
    proc.on('error', (err) => finishError(err));
    proc.on('exit', (code) => {
      if (!settled) {
        const hint = stderrTail.trim().split(/\r?\n/).slice(-1)[0] || `ngrok exited with code ${code}`;
        finishError(new Error(hint));
      } else if (tunnelState.active && tunnelState.provider === 'ngrok' && !tunnelState.external) {
        tunnelState = { active: false, provider: null, url: null, starting: false, error: 'ngrok tunnel closed', external: false };
        activeTunnelHandle = null;
        broadcast({ type: 'tunnel_update', tunnel: tunnelState });
      }
    });

    const pollTimer = setInterval(async () => {
      if (settled) return;
      const url = await fetchExistingNgrokUrl();
      if (url) finishSuccess(url);
    }, 350);

    cleanupTimers.push(setTimeout(() => {
      finishError(new Error('ngrok startup timed out. Check ngrok login/authtoken or internet connection.'));
    }, 12000));
  });
}

function tryCloudflaredTunnel() {
  return new Promise((resolve, reject) => {
    const proc = spawn('cloudflared', ['tunnel', '--url', `http://127.0.0.1:${PORT}`, '--no-autoupdate'], {
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let resolved = false;
    const timeout = setTimeout(() => {
      if (!resolved) {
        proc.kill();
        reject(new Error('cloudflared startup timed out'));
      }
    }, 12000);

    const onData = (chunk) => {
      const text = chunk.toString();
      const match = text.match(/https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/);
      if (match && !resolved) {
        resolved = true;
        clearTimeout(timeout);
        resolve({ proc, url: match[0] });
      }
    };

    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    proc.on('error', (err) => {
      if (!resolved) {
        clearTimeout(timeout);
        reject(err);
      }
    });
    proc.on('exit', (code) => {
      if (!resolved) {
        clearTimeout(timeout);
        reject(new Error(`cloudflared exited with code ${code}`));
      } else if (tunnelState.active && tunnelState.provider === 'cloudflared') {
        tunnelState = { active: false, provider: null, url: null, starting: false, error: 'Tunnel closed' };
        activeTunnelHandle = null;
        broadcast({ type: 'tunnel_update', tunnel: tunnelState });
      }
    });
  });
}

// Express & WebSocket Setup
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Static assets
app.use('/uploads', express.static(UPLOAD_DIR));
app.use(express.static(PUBLIC_DIR));

// Serve browser libraries installed via npm so there are no broken CDN dependencies
const tesseractDist = path.join(__dirname, 'node_modules', 'tesseract.js', 'dist');
if (fs.existsSync(tesseractDist)) {
  app.use('/vendor/tesseract', express.static(tesseractDist));
}
const tesseractCoreDist = path.join(__dirname, 'node_modules', 'tesseract.js-core');
if (fs.existsSync(tesseractCoreDist)) {
  app.use('/vendor/tesseract-core', express.static(tesseractCoreDist));
}
const obsWsDist = path.join(__dirname, 'node_modules', 'obs-websocket-js', 'dist');
if (fs.existsSync(obsWsDist)) {
  app.use('/vendor/obs-websocket-js', express.static(obsWsDist));
}

// Multer storage for logo uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const slot = String(req.params.slot || 'bulk').replace(/[^0-9a-z]/gi, '');
    const ext = path.extname(file.originalname || '.png').toLowerCase() || '.png';
    const uniq = Math.random().toString(36).slice(2, 7);
    cb(null, `slot-${slot}-${Date.now()}-${uniq}${ext}`);
  }
});

function removeLogoFile(logoUrl) {
  if (logoUrl && logoUrl.startsWith('/uploads/')) {
    const oldPath = path.join(UPLOAD_DIR, path.basename(logoUrl));
    if (fs.existsSync(oldPath)) {
      fs.unlink(oldPath, () => {});
    }
  }
}

function parseSlotAndNameFromFilename(filename) {
  const base = path.basename(filename || '', path.extname(filename || '')).trim();
  const cleanSpaces = (s) => s.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').replace(/^[-–—.:#)\s]+|[-–—.:#(\s]+$/g, '').trim();

  // Pattern 1: "Slot 8 - iQOO SOUL", "Team8_GodLike", "#8 SOUL"
  let m = base.match(/^(?:slot|team|#)\s*0*(\d{1,2})\s*[-–—_.:)]*\s*(.*)$/i);
  if (m) {
    const slot = Number(m[1]);
    if (slot >= 1 && slot <= MAX_SLOTS) {
      return { slot, name: cleanSpaces(m[2]) };
    }
  }

  // Pattern 2: "8 - iQOO SOUL", "08_iQOO_SOUL", "8. iQOO SOUL", "8"
  m = base.match(/^0*(\d{1,2})(?:(?:\s*[-–—_.)\]]+\s*|\s+)(.*))?$/);
  if (m) {
    const slot = Number(m[1]);
    if (slot >= 1 && slot <= MAX_SLOTS) {
      return { slot, name: cleanSpaces(m[2] || '') };
    }
  }

  // Pattern 3: Trailing slot e.g. "iQOO SOUL (8)" or "iQOO_SOUL_08" or "iQOO SOUL - Slot 8"
  m = base.match(/^(.*?)(?:\s*[-–—_([]+\s*(?:slot|team|#)?\s*0*(\d{1,2})\s*[)\]]?)$/i);
  if (m) {
    const slot = Number(m[2]);
    if (slot >= 1 && slot <= MAX_SLOTS) {
      return { slot, name: cleanSpaces(m[1]) };
    }
  }

  return { slot: null, name: cleanSpaces(base) };
}

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif'];
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (allowed.includes(ext) || (file.mimetype && file.mimetype.startsWith('image/'))) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (PNG, JPG, WEBP, SVG) are allowed.'));
    }
  }
});

function broadcast(payload) {
  const message = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

function getGamesList() {
  return Object.values(GAME_PROFILES).map((g) => ({
    id: g.id,
    name: g.name,
    shortBadge: g.shortBadge,
    maxSlots: g.maxSlots,
    hint: g.hint,
    snapBannerHeightRatio: g.snapBannerHeightRatio,
    snapBannerWidthRatio: g.snapBannerWidthRatio
  }));
}

function getOverlayClientsCount() {
  let count = 0;
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN && client.clientRole === 'overlay') {
      count += 1;
    }
  });
  return count;
}

function getFullClientPayload() {
  return {
    type: 'full_state',
    activeGame: state.activeGame,
    games: getGamesList(),
    teams: state.teams,
    config: state.config,
    activeSlot: state.activeSlot,
    passcodeRequired: Boolean(state.security && state.security.adminPasscode),
    ngrokTokenSet: Boolean(state.security && state.security.ngrokAuthtoken),
    overlayClientsCount: getOverlayClientsCount(),
    tunnel: tunnelState,
    networkUrls: getLocalNetworkUrls()
  };
}

function requireAdminAuth(req, res, next) {
  const code = state.security && state.security.adminPasscode;
  if (!code) return next();
  const supplied = req.headers['x-admin-passcode'] || req.query.passcode || '';
  if (supplied === code) return next();
  return res.status(401).json({ error: 'Admin passcode required', passcodeRequired: true });
}

wss.on('connection', (ws) => {
  ws.clientRole = 'unknown';
  ws.send(JSON.stringify(getFullClientPayload()));

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      const code = state.security && state.security.adminPasscode;
      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        return;
      }
      if (msg.type === 'register_client') {
        ws.clientRole = msg.role === 'overlay' ? 'overlay' : 'admin';
        broadcast({ type: 'clients_update', overlayClientsCount: getOverlayClientsCount() });
        return;
      }
      if (code && msg.passcode !== code) return;

      if (msg.type === 'set_active_slot') {
        handleActiveSlotUpdate(msg.slot, msg.source || 'ocr', msg.confidence ?? 100);
      }
    } catch (err) {
      console.error('Invalid WS message:', err.message);
    }
  });

  ws.on('close', () => {
    if (ws.clientRole === 'overlay') {
      broadcast({ type: 'clients_update', overlayClientsCount: getOverlayClientsCount() });
    }
  });
});

function handleActiveSlotUpdate(rawSlot, source = 'manual', confidence = 100) {
  let slot = null;
  if (rawSlot !== null && rawSlot !== undefined && rawSlot !== '') {
    const parsed = Number(rawSlot);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= MAX_SLOTS) {
      slot = parsed;
    }
  }

  const changed = state.activeSlot.slot !== slot || state.activeSlot.source !== source;
  state.activeSlot = {
    slot,
    source,
    confidence: Number(confidence) || 0,
    updatedAt: Date.now()
  };

  if (changed) {
    saveState();
  }
  broadcast({
    type: 'active_slot',
    activeSlot: state.activeSlot
  });
  return state.activeSlot;
}

// Page routes
app.get('/', (_req, res) => res.redirect('/admin'));
app.get('/admin', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));
app.get('/overlay', (_req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.sendFile(path.join(PUBLIC_DIR, 'overlay.html'));
});

// API routes
app.get('/api/state', async (_req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  await syncExternalNgrokIfIdle();
  res.json(getFullClientPayload());
});

app.put('/api/teams/:slot', requireAdminAuth, (req, res) => {
  const slot = Number(req.params.slot);
  if (!Number.isInteger(slot) || slot < 1 || slot > MAX_SLOTS) {
    return res.status(400).json({ error: `Slot must be between 1 and ${MAX_SLOTS}` });
  }
  const key = String(slot);
  const existing = state.teams[key];
  const { name, logoUrl, bannerColor, logoBgColor, textColor } = req.body || {};

  state.teams[key] = {
    ...existing,
    slot,
    name: typeof name === 'string' ? name.trim() : existing.name,
    logoUrl: typeof logoUrl === 'string' ? logoUrl.trim() : existing.logoUrl,
    bannerColor: typeof bannerColor === 'string' ? bannerColor : existing.bannerColor,
    logoBgColor: typeof logoBgColor === 'string' ? logoBgColor : existing.logoBgColor,
    textColor: typeof textColor === 'string' ? textColor : existing.textColor
  };

  saveState();
  broadcast({ type: 'teams_update', teams: state.teams });
  res.json({ ok: true, team: state.teams[key] });
});

app.post('/api/teams/bulk', requireAdminAuth, (req, res) => {
  const incoming = req.body && req.body.teams;
  if (!incoming || typeof incoming !== 'object') {
    return res.status(400).json({ error: 'Expected { teams: { "1": { name, ... } } }' });
  }

  for (let i = 1; i <= MAX_SLOTS; i += 1) {
    const key = String(i);
    const entry = Array.isArray(incoming)
      ? incoming.find((item) => Number(item && item.slot) === i)
      : incoming[key];
    if (entry && typeof entry === 'object') {
      state.teams[key] = {
        ...state.teams[key],
        ...entry,
        slot: i
      };
    }
  }

  saveState();
  broadcast({ type: 'teams_update', teams: state.teams });
  res.json({ ok: true, teams: state.teams });
});

app.post('/api/teams/bulk-upload', requireAdminAuth, upload.array('logos', MAX_SLOTS + 10), (req, res) => {
  const files = req.files || [];
  let manifest = [];
  if (req.body && req.body.manifest) {
    try {
      manifest = JSON.parse(req.body.manifest);
    } catch {
      return res.status(400).json({ error: 'Invalid manifest JSON' });
    }
  }

  let updatedCount = 0;
  let nextAutoSlot = 1;
  const usedSlots = new Set();

  // First pass: record explicit manifest slots so sequential fallback skips them
  manifest.forEach((item) => {
    const s = Number(item && item.slot);
    if (Number.isInteger(s) && s >= 1 && s <= MAX_SLOTS) {
      usedSlots.add(s);
    }
  });

  files.forEach((file, idx) => {
    const entry = manifest.find((m) => m && m.fileIndex === idx) || manifest[idx] || {};
    let slot = Number(entry.slot);
    let teamName = typeof entry.name === 'string' ? entry.name.trim() : '';

    if (!Number.isInteger(slot) || slot < 1 || slot > MAX_SLOTS) {
      const parsed = parseSlotAndNameFromFilename(file.originalname);
      slot = parsed.slot;
      if (!teamName && parsed.name) teamName = parsed.name;
    }

    if (!Number.isInteger(slot) || slot < 1 || slot > MAX_SLOTS) {
      while (nextAutoSlot <= MAX_SLOTS && usedSlots.has(nextAutoSlot)) {
        nextAutoSlot += 1;
      }
      if (nextAutoSlot <= MAX_SLOTS) {
        slot = nextAutoSlot;
        usedSlots.add(slot);
      }
    }

    if (!Number.isInteger(slot) || slot < 1 || slot > MAX_SLOTS) {
      fs.unlink(file.path, () => {});
      return;
    }

    const key = String(slot);
    removeLogoFile(state.teams[key].logoUrl);
    state.teams[key] = {
      ...state.teams[key],
      slot,
      logoUrl: `/uploads/${file.filename}`,
      name: teamName || state.teams[key].name,
      bannerColor: typeof entry.bannerColor === 'string' ? entry.bannerColor : state.teams[key].bannerColor,
      logoBgColor: typeof entry.logoBgColor === 'string' ? entry.logoBgColor : state.teams[key].logoBgColor,
      textColor: typeof entry.textColor === 'string' ? entry.textColor : state.teams[key].textColor
    };
    updatedCount += 1;
  });

  // Also apply any text-only entries in manifest that did not attach a file
  manifest.forEach((entry) => {
    if (!entry || (entry.fileIndex !== undefined && entry.fileIndex !== null) || entry.hasFile) return;
    const slot = Number(entry.slot);
    if (!Number.isInteger(slot) || slot < 1 || slot > MAX_SLOTS) return;
    const key = String(slot);
    state.teams[key] = {
      ...state.teams[key],
      slot,
      name: typeof entry.name === 'string' ? entry.name.trim() : state.teams[key].name,
      bannerColor: typeof entry.bannerColor === 'string' ? entry.bannerColor : state.teams[key].bannerColor,
      logoBgColor: typeof entry.logoBgColor === 'string' ? entry.logoBgColor : state.teams[key].logoBgColor,
      textColor: typeof entry.textColor === 'string' ? entry.textColor : state.teams[key].textColor
    };
    updatedCount += 1;
  });

  saveState();
  broadcast({ type: 'teams_update', teams: state.teams });
  res.json({ ok: true, updatedCount, teams: state.teams });
});

app.post('/api/teams/apply-theme', requireAdminAuth, (req, res) => {
  const { bannerColor, logoBgColor, textColor } = req.body || {};
  for (let i = 1; i <= MAX_SLOTS; i += 1) {
    const key = String(i);
    if (typeof bannerColor === 'string') state.teams[key].bannerColor = bannerColor;
    if (typeof logoBgColor === 'string') state.teams[key].logoBgColor = logoBgColor;
    if (typeof textColor === 'string') state.teams[key].textColor = textColor;
  }
  saveState();
  broadcast({ type: 'teams_update', teams: state.teams });
  res.json({ ok: true, teams: state.teams });
});

app.post('/api/teams/clear-all', requireAdminAuth, (_req, res) => {
  for (let i = 1; i <= MAX_SLOTS; i += 1) {
    removeLogoFile(state.teams[String(i)].logoUrl);
  }
  state.teams = createDefaultTeams();
  state.activeSlot = { slot: null, source: 'none', confidence: 0, updatedAt: Date.now() };
  saveState();
  broadcast({ type: 'teams_update', teams: state.teams });
  broadcast({ type: 'active_slot', activeSlot: state.activeSlot });
  res.json({ ok: true, teams: state.teams });
});

app.post('/api/teams/:slot/logo', requireAdminAuth, upload.single('logo'), (req, res) => {
  const slot = Number(req.params.slot);
  if (!Number.isInteger(slot) || slot < 1 || slot > MAX_SLOTS) {
    return res.status(400).json({ error: `Slot must be between 1 and ${MAX_SLOTS}` });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'No logo image uploaded' });
  }

  const key = String(slot);
  removeLogoFile(state.teams[key].logoUrl);

  const logoUrl = `/uploads/${req.file.filename}`;
  state.teams[key].logoUrl = logoUrl;
  saveState();
  broadcast({ type: 'teams_update', teams: state.teams });
  res.json({ ok: true, logoUrl, team: state.teams[key] });
});

app.delete('/api/teams/:slot/logo', requireAdminAuth, (req, res) => {
  const slot = Number(req.params.slot);
  if (!Number.isInteger(slot) || slot < 1 || slot > MAX_SLOTS) {
    return res.status(400).json({ error: `Slot must be between 1 and ${MAX_SLOTS}` });
  }
  const key = String(slot);
  removeLogoFile(state.teams[key].logoUrl);
  state.teams[key].logoUrl = '';
  saveState();
  broadcast({ type: 'teams_update', teams: state.teams });
  res.json({ ok: true, team: state.teams[key] });
});

app.post('/api/slot/active', requireAdminAuth, (req, res) => {
  const { slot, source = 'manual', confidence = 100 } = req.body || {};
  const activeSlot = handleActiveSlotUpdate(slot, source, confidence);
  res.json({ ok: true, activeSlot });
});

app.get('/api/auth/status', (_req, res) => {
  res.json({ passcodeRequired: Boolean(state.security && state.security.adminPasscode) });
});

app.post('/api/auth/verify', (req, res) => {
  const code = (state.security && state.security.adminPasscode) || '';
  const supplied = (req.body && req.body.passcode) || '';
  if (!code || supplied === code) {
    return res.json({ ok: true });
  }
  return res.status(401).json({ ok: false, error: 'Invalid admin passcode' });
});

app.put('/api/security', requireAdminAuth, (req, res) => {
  const body = req.body || {};
  const nextSecurity = {
    adminPasscode: state.security?.adminPasscode || '',
    ngrokAuthtoken: state.security?.ngrokAuthtoken || ''
  };
  if (typeof body.adminPasscode === 'string') {
    nextSecurity.adminPasscode = body.adminPasscode.trim();
  }
  if (typeof body.ngrokAuthtoken === 'string') {
    nextSecurity.ngrokAuthtoken = body.ngrokAuthtoken.trim();
  }
  state.security = nextSecurity;
  saveState();
  broadcast({
    type: 'security_update',
    passcodeRequired: Boolean(nextSecurity.adminPasscode),
    ngrokTokenSet: Boolean(nextSecurity.ngrokAuthtoken)
  });
  res.json({
    ok: true,
    passcodeRequired: Boolean(nextSecurity.adminPasscode),
    ngrokTokenSet: Boolean(nextSecurity.ngrokAuthtoken)
  });
});

app.post('/api/game/select', requireAdminAuth, (req, res) => {
  const game = req.body && req.body.game;
  if (!GAME_PROFILES[game]) {
    return res.status(400).json({ error: `Unsupported game: ${game}` });
  }
  state.activeGame = game;
  if (!state.gameConfigs[game]) {
    state.gameConfigs[game] = createDefaultConfig(game);
  }
  state.config = state.gameConfigs[game];
  saveState();
  broadcast({
    type: 'game_update',
    activeGame: state.activeGame,
    config: state.config
  });
  res.json({ ok: true, activeGame: state.activeGame, config: state.config });
});

app.put('/api/config', requireAdminAuth, (req, res) => {
  const patch = req.body || {};
  if (patch.ocrBox) {
    state.config.ocrBox = { ...state.config.ocrBox, ...patch.ocrBox };
  }
  if (patch.overlayLayout) {
    state.config.overlayLayout = {
      ...state.config.overlayLayout,
      ...patch.overlayLayout,
      logoBox: {
        ...state.config.overlayLayout.logoBox,
        ...(patch.overlayLayout.logoBox || {})
      },
      nameBanner: {
        ...state.config.overlayLayout.nameBanner,
        ...(patch.overlayLayout.nameBanner || {})
      },
      topLeftLogoBox: {
        ...state.config.overlayLayout.topLeftLogoBox,
        ...(patch.overlayLayout.topLeftLogoBox || {})
      }
    };
  }
  if (patch.ocrBox && !patch.overlayLayout && state.config.overlayLayout.autoAlignToOcr) {
    applySnapToOcrLayout(state.config, state.activeGame);
  }
  if (patch.ocrSettings) {
    state.config.ocrSettings = { ...state.config.ocrSettings, ...patch.ocrSettings };
  }
  if (patch.obsConfig) {
    state.config.obsConfig = { ...state.config.obsConfig, ...patch.obsConfig };
  }

  state.gameConfigs[state.activeGame] = state.config;
  saveState();
  broadcast({ type: 'config_update', config: state.config });
  res.json({ ok: true, config: state.config });
});

app.post('/api/config/reset-layout', requireAdminAuth, (_req, res) => {
  const defaults = createDefaultConfig(state.activeGame);
  state.config.overlayLayout = defaults.overlayLayout;
  state.config.ocrBox = defaults.ocrBox;
  state.config.ocrSettings = {
    ...state.config.ocrSettings,
    polarity: defaults.ocrSettings.polarity,
    whiteThreshold: defaults.ocrSettings.whiteThreshold,
    darkThreshold: defaults.ocrSettings.darkThreshold
  };
  state.gameConfigs[state.activeGame] = state.config;
  saveState();
  broadcast({ type: 'config_update', config: state.config });
  res.json({ ok: true, config: state.config });
});

app.post('/api/config/snap-to-ocr', requireAdminAuth, (_req, res) => {
  applySnapToOcrLayout(state.config, state.activeGame);

  state.gameConfigs[state.activeGame] = state.config;
  saveState();
  broadcast({ type: 'config_update', config: state.config });
  res.json({ ok: true, config: state.config });
});

async function startPublicTunnel(preferredProvider = 'auto') {
  if (tunnelState.active && tunnelState.url) return tunnelState;
  tunnelState = { active: false, provider: null, url: null, starting: true, error: null, external: false };
  broadcast({ type: 'tunnel_update', tunnel: tunnelState });

  // 1. Try ngrok first (unless caller specifically requested another provider)
  if (preferredProvider === 'auto' || preferredProvider === 'ngrok') {
    try {
      const ng = await tryNgrokTunnel();
      activeTunnelHandle = ng.proc;
      tunnelState = {
        active: true,
        provider: 'ngrok',
        url: ng.url,
        starting: false,
        error: null,
        external: Boolean(ng.external)
      };
      broadcast({ type: 'tunnel_update', tunnel: tunnelState });
      return tunnelState;
    } catch (ngErr) {
      // If ngrok is installed and explicitly failed (e.g. missing authtoken), surface that error instead of silent broken fallback
      if (preferredProvider === 'ngrok' || (ngErr && ngErr.code !== 'ENOENT' && /authtoken|ERR_NGROK/i.test(ngErr.message || ''))) {
        throw ngErr;
      }
    }
  }

  // 2. Fallback to cloudflared if installed
  if (preferredProvider === 'auto' || preferredProvider === 'cloudflared') {
    try {
      const cf = await tryCloudflaredTunnel();
      activeTunnelHandle = cf.proc;
      tunnelState = { active: true, provider: 'cloudflared', url: cf.url, starting: false, error: null, external: false };
      broadcast({ type: 'tunnel_update', tunnel: tunnelState });
      return tunnelState;
    } catch (cfErr) {
      if (preferredProvider === 'cloudflared') throw cfErr;
    }
  }

  // 3. Final fallback: localtunnel
  const tunnel = await localtunnel({ port: PORT });
  activeTunnelHandle = tunnel;
  tunnel.on('close', () => {
    if (tunnelState.provider === 'localtunnel') {
      tunnelState = { active: false, provider: null, url: null, starting: false, error: null, external: false };
      activeTunnelHandle = null;
      broadcast({ type: 'tunnel_update', tunnel: tunnelState });
    }
  });
  tunnel.on('error', (err) => {
    tunnelState = { active: false, provider: null, url: null, starting: false, error: err.message, external: false };
    broadcast({ type: 'tunnel_update', tunnel: tunnelState });
  });
  tunnelState = { active: true, provider: 'localtunnel', url: tunnel.url, starting: false, error: null, external: false };
  broadcast({ type: 'tunnel_update', tunnel: tunnelState });
  return tunnelState;
}

app.get('/api/tunnel/detect', async (_req, res) => {
  const t = await syncExternalNgrokIfIdle();
  res.json({ ok: true, tunnel: t });
});

app.post('/api/tunnel/start', requireAdminAuth, async (req, res) => {
  if (tunnelState.starting) {
    return res.status(409).json({ error: 'Tunnel is already starting' });
  }
  const provider = (req.body && req.body.provider) || 'auto';
  try {
    const t = await startPublicTunnel(provider);
    return res.json({ ok: true, tunnel: t });
  } catch (err) {
    tunnelState = { active: false, provider: null, url: null, starting: false, error: err.message, external: false };
    broadcast({ type: 'tunnel_update', tunnel: tunnelState });
    return res.status(500).json({ error: `Failed to start public tunnel: ${err.message}` });
  }
});

app.post('/api/tunnel/stop', requireAdminAuth, async (_req, res) => {
  await stopTunnel();
  res.json({ ok: true, tunnel: tunnelState });
});

process.on('SIGINT', async () => {
  await stopTunnel();
  process.exit(0);
});

server.listen(PORT, async () => {
  console.log(`BGMI Slot Namecard Server running on http://localhost:${PORT}`);
  console.log(`  Admin Panel: http://localhost:${PORT}/admin`);
  console.log(`  OBS Overlay: http://localhost:${PORT}/overlay`);
  if (process.argv.includes('--tunnel')) {
    try {
      const t = await startPublicTunnel();
      console.log(`  Public Admin:   ${t.url}/admin`);
      console.log(`  Public Overlay: ${t.url}/overlay`);
    } catch (err) {
      console.error('Auto-tunnel failed:', err.message);
    }
  }
});
