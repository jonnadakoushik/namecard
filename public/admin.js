(function () {
  const MAX_SLOTS = 25;

  let appState = {
    activeGame: 'bgmi',
    games: [],
    teams: {},
    config: null,
    activeSlot: { slot: null, source: 'none', confidence: 0 },
    passcodeRequired: false,
    ngrokTokenSet: false,
    overlayClientsCount: 0,
    tunnel: { active: false, provider: null, url: null, starting: false, error: null },
    networkUrls: []
  };

  let adminPasscode = sessionStorage.getItem('bgmi_admin_passcode') || '';
  let ws = null;
  let mediaStream = null;
  let activeSourceMode = 'none';
  let ocrRunning = false;
  let ocrTimer = null;

  let candidateSlot = null;
  let candidateStreak = 0;
  let emptyStreak = 0;
  let lastPublishedSlot = undefined;

  let obsClient = null;
  let obsConnected = false;
  let obsPollTimer = null;
  let obsPolling = false;

  let remoteSyncUrl = localStorage.getItem('bgmi_remote_sync_url') || '';
  let rosterFilter = 'all';
  let rosterSearch = '';
  let bulkQueue = [];

  // DOM Elements
  const wsDot = document.getElementById('wsDot');
  const wsStatusText = document.getElementById('wsStatusText');
  const ocrDot = document.getElementById('ocrDot');
  const ocrStatusText = document.getElementById('ocrStatusText');
  const obsOverlayDot = document.getElementById('obsOverlayDot');
  const obsOverlayStatusText = document.getElementById('obsOverlayStatusText');
  const topActiveSlot = document.getElementById('topActiveSlot');
  const assignedCountBadge = document.getElementById('assignedCountBadge');
  const clearActiveBtn = document.getElementById('clearActiveBtn');

  const localOverlayUrl = document.getElementById('localOverlayUrl');
  const quickLocalOverlayUrl = document.getElementById('quickLocalOverlayUrl');
  const lanRow = document.getElementById('lanRow');
  const lanOverlayUrl = document.getElementById('lanOverlayUrl');
  const publicOverlayUrl = document.getElementById('publicOverlayUrl');
  const publicAdminUrl = document.getElementById('publicAdminUrl');
  const startTunnelBtn = document.getElementById('startTunnelBtn');
  const detectTunnelBtn = document.getElementById('detectTunnelBtn');
  const stopTunnelBtn = document.getElementById('stopTunnelBtn');
  const tunnelHint = document.getElementById('tunnelHint');
  const quickOverlayUrl = document.getElementById('quickOverlayUrl');
  const quickTunnelBtn = document.getElementById('quickTunnelBtn');
  const quickTunnelHint = document.getElementById('quickTunnelHint');
  const testObsLiveBtn = document.getElementById('testObsLiveBtn');
  const previewAssignedLink = document.getElementById('previewAssignedLink');
  const remoteSyncInput = document.getElementById('remoteSyncUrl');
  const saveRemoteSyncBtn = document.getElementById('saveRemoteSyncBtn');
  const cfgNgrokToken = document.getElementById('cfgNgrokToken');
  const saveNgrokTokenBtn = document.getElementById('saveNgrokTokenBtn');
  const cfgAdminPasscode = document.getElementById('cfgAdminPasscode');
  const savePasscodeBtn = document.getElementById('savePasscodeBtn');

  const stageWrap = document.getElementById('stageWrap');
  const stagePlaceholder = document.getElementById('stagePlaceholder');
  const captureVideo = document.getElementById('captureVideo');
  const refImage = document.getElementById('refImage');
  const ocrSelectBox = document.getElementById('ocrSelectBox');
  const ocrResizeHandle = document.getElementById('ocrResizeHandle');
  const topLeftSelectBox = document.getElementById('topLeftSelectBox');
  const topLeftResizeHandle = document.getElementById('topLeftResizeHandle');

  const toggleOverlayPreview = document.getElementById('toggleOverlayPreview');
  const toggleTopLeftSelector = document.getElementById('toggleTopLeftSelector');
  const toggleDragCardsBtn = document.getElementById('toggleDragCardsBtn');
  const groupCardsBtn = document.getElementById('groupCardsBtn');
  const toggleAutoFollowOcr = document.getElementById('toggleAutoFollowOcr');
  const toggleObsGuide = document.getElementById('toggleObsGuide');
  const nudgeTargetSelect = document.getElementById('nudgeTargetSelect');
  const nudgeStepSelect = document.getElementById('nudgeStepSelect');
  const nudgeCoordReadout = document.getElementById('nudgeCoordReadout');
  const snapToOcrBtn = document.getElementById('snapToOcrBtn');
  const snapToOcrBtn2 = document.getElementById('snapToOcrBtn2');

  const brandBadge = document.getElementById('brandBadge');
  const brandSubtitle = document.getElementById('brandSubtitle');
  const stageGameHint = document.getElementById('stageGameHint');
  const liveOcrPolarity = document.getElementById('liveOcrPolarity');

  const stageOverlayPreview = document.getElementById('stageOverlayPreview');
  const previewTopLeftLogo = document.getElementById('previewTopLeftLogo');
  const previewTopLeftImg = document.getElementById('previewTopLeftImg');
  const previewTopLeftFallback = document.getElementById('previewTopLeftFallback');
  const previewTopLeftResizeHandle = document.getElementById('previewTopLeftResizeHandle');
  const previewLogoBox = document.getElementById('previewLogoBox');
  const previewLogoImg = document.getElementById('previewLogoImg');
  const previewLogoFallback = document.getElementById('previewLogoFallback');
  const previewLogoResizeHandle = document.getElementById('previewLogoResizeHandle');
  const previewNameBanner = document.getElementById('previewNameBanner');
  const previewBannerText = document.getElementById('previewBannerText');
  const previewBannerResizeHandle = document.getElementById('previewBannerResizeHandle');
  let dragCardsMode = false;

  const ocrDebugCanvas = document.getElementById('ocrDebugCanvas');
  const ocrDebugCtx = ocrDebugCanvas.getContext('2d');
  const ocrDetectedSlot = document.getElementById('ocrDetectedSlot');
  const ocrStats = document.getElementById('ocrStats');
  const ocrWorkerMsg = document.getElementById('ocrWorkerMsg');
  const startOcrBtn = document.getElementById('startOcrBtn');
  const stopOcrBtn = document.getElementById('stopOcrBtn');

  const startScreenBtn = document.getElementById('startScreenBtn');
  const videoDeviceSelect = document.getElementById('videoDeviceSelect');
  const startCamBtn = document.getElementById('startCamBtn');
  const stopSourceBtn = document.getElementById('stopSourceBtn');

  const obsUrlInput = document.getElementById('obsUrlInput');
  const obsPasswordInput = document.getElementById('obsPasswordInput');
  const obsConnectBtn = document.getElementById('obsConnectBtn');
  const obsDisconnectBtn = document.getElementById('obsDisconnectBtn');
  const obsSourceSelect = document.getElementById('obsSourceSelect');
  const obsRefreshSourcesBtn = document.getElementById('obsRefreshSourcesBtn');
  const obsStartFeedBtn = document.getElementById('obsStartFeedBtn');
  const obsStopFeedBtn = document.getElementById('obsStopFeedBtn');

  const refImageInput = document.getElementById('refImageInput');
  const runSingleOcrBtn = document.getElementById('runSingleOcrBtn');

  // Monitor & Quick Switcher
  const monitorClearBtn = document.getElementById('monitorClearBtn');
  const monitorLogoBox = document.getElementById('monitorLogoBox');
  const monitorLogoImg = document.getElementById('monitorLogoImg');
  const monitorLogoEmpty = document.getElementById('monitorLogoEmpty');
  const monitorSlotMeta = document.getElementById('monitorSlotMeta');
  const monitorBanner = document.getElementById('monitorBanner');
  const quickSwitcherGrid = document.getElementById('quickSwitcherGrid');
  const goToRosterBtn = document.getElementById('goToRosterBtn');

  // Bulk Importer DOM
  const bulkDropzone = document.getElementById('bulkDropzone');
  const selectBulkFilesBtn = document.getElementById('selectBulkFilesBtn');
  const selectBulkFolderBtn = document.getElementById('selectBulkFolderBtn');
  const bulkFilesInput = document.getElementById('bulkFilesInput');
  const bulkFolderInput = document.getElementById('bulkFolderInput');
  const bulkQueueSection = document.getElementById('bulkQueueSection');
  const bulkQueueTitle = document.getElementById('bulkQueueTitle');
  const bulkQueueBody = document.getElementById('bulkQueueBody');
  const autoNumberQueueBtn = document.getElementById('autoNumberQueueBtn');
  const clearQueueBtn = document.getElementById('clearQueueBtn');
  const applyBulkQueueBtn = document.getElementById('applyBulkQueueBtn');

  // Roster & Theme Controls
  const slotsList = document.getElementById('slotsList');
  const rosterSearchInput = document.getElementById('rosterSearchInput');
  const themeBannerColor = document.getElementById('themeBannerColor');
  const themeLogoBgColor = document.getElementById('themeLogoBgColor');
  const themeTextColor = document.getElementById('themeTextColor');
  const applyThemeAllBtn = document.getElementById('applyThemeAllBtn');
  const clearAllTeamsBtn = document.getElementById('clearAllTeamsBtn');

  // Modals
  const openPasteListBtn = document.getElementById('openPasteListBtn');
  const pasteListModal = document.getElementById('pasteListModal');
  const closePasteListBtn = document.getElementById('closePasteListBtn');
  const pasteListArea = document.getElementById('pasteListArea');
  const applyPasteListBtn = document.getElementById('applyPasteListBtn');

  const bulkJsonModalBtn = document.getElementById('bulkJsonModalBtn');
  const bulkModal = document.getElementById('bulkModal');
  const closeBulkModalBtn = document.getElementById('closeBulkModalBtn');
  const bulkJsonArea = document.getElementById('bulkJsonArea');
  const applyBulkBtn = document.getElementById('applyBulkBtn');

  const passcodeModal = document.getElementById('passcodeModal');
  const passcodePromptInput = document.getElementById('passcodePromptInput');
  const passcodeUnlockBtn = document.getElementById('passcodeUnlockBtn');

  // Full Customization Inputs
  const cfgShowLogo = document.getElementById('cfgShowLogo');
  const cfgShowBanner = document.getElementById('cfgShowBanner');
  const cfgShowTopLeftLogo = document.getElementById('cfgShowTopLeftLogo');
  const cfgHideUnassigned = document.getElementById('cfgHideUnassigned');
  const cfgBannerShape = document.getElementById('cfgBannerShape');
  const cfgFontFamily = document.getElementById('cfgFontFamily');
  const cfgCustomFontFamily = document.getElementById('cfgCustomFontFamily');
  const cfgFontWeight = document.getElementById('cfgFontWeight');
  const cfgLetterSpacing = document.getElementById('cfgLetterSpacing');
  const cfgTextAlign = document.getElementById('cfgTextAlign');
  const cfgBannerPaddingLeft = document.getElementById('cfgBannerPaddingLeft');
  const cfgBannerPaddingRight = document.getElementById('cfgBannerPaddingRight');
  const cfgFontItalic = document.getElementById('cfgFontItalic');
  const cfgTextShadow = document.getElementById('cfgTextShadow');
  const cfgLogoFit = document.getElementById('cfgLogoFit');
  const cfgLogoRadius = document.getElementById('cfgLogoRadius');

  const cfgLogoX = document.getElementById('cfgLogoX');
  const cfgLogoY = document.getElementById('cfgLogoY');
  const cfgLogoW = document.getElementById('cfgLogoW');
  const cfgLogoH = document.getElementById('cfgLogoH');
  const cfgBannerX = document.getElementById('cfgBannerX');
  const cfgBannerY = document.getElementById('cfgBannerY');
  const cfgBannerW = document.getElementById('cfgBannerW');
  const cfgBannerH = document.getElementById('cfgBannerH');
  const cfgSkew = document.getElementById('cfgSkew');
  const cfgBannerRadius = document.getElementById('cfgBannerRadius');
  const cfgFontSize = document.getElementById('cfgFontSize');
  const cfgLogoPadding = document.getElementById('cfgLogoPadding');
  const cfgLogoBorderW = document.getElementById('cfgLogoBorderW');
  const cfgLogoBorderColor = document.getElementById('cfgLogoBorderColor');
  const cfgBannerBorderW = document.getElementById('cfgBannerBorderW');
  const cfgBannerBorderColor = document.getElementById('cfgBannerBorderColor');
  const cfgUppercase = document.getElementById('cfgUppercase');
  const cfgLogoShadow = document.getElementById('cfgLogoShadow');

  const cfgTopLeftX = document.getElementById('cfgTopLeftX');
  const cfgTopLeftY = document.getElementById('cfgTopLeftY');
  const cfgTopLeftW = document.getElementById('cfgTopLeftW');
  const cfgTopLeftH = document.getElementById('cfgTopLeftH');
  const cfgTopLeftPadding = document.getElementById('cfgTopLeftPadding');
  const cfgTopLeftRadius = document.getElementById('cfgTopLeftRadius');
  const cfgTopLeftBg = document.getElementById('cfgTopLeftBg');
  const cfgTopLeftBorderW = document.getElementById('cfgTopLeftBorderW');
  const cfgTopLeftUseTeamBg = document.getElementById('cfgTopLeftUseTeamBg');
  const cfgTopLeftFit = document.getElementById('cfgTopLeftFit');
  const cfgTopLeftBorderColor = document.getElementById('cfgTopLeftBorderColor');

  const cfgOcrPolarity = document.getElementById('cfgOcrPolarity');
  const cfgFps = document.getElementById('cfgFps');
  const cfgStability = document.getElementById('cfgStability');
  const cfgMinConf = document.getElementById('cfgMinConf');
  const cfgMinSlot = document.getElementById('cfgMinSlot');
  const cfgMaxSlot = document.getElementById('cfgMaxSlot');
  const cfgWhiteThresh = document.getElementById('cfgWhiteThresh');
  const cfgWhiteThreshVal = document.getElementById('cfgWhiteThreshVal');
  const cfgDarkThresh = document.getElementById('cfgDarkThresh');
  const cfgDarkThreshVal = document.getElementById('cfgDarkThreshVal');
  const saveConfigBtn = document.getElementById('saveConfigBtn');
  const resetLayoutBtn = document.getElementById('resetLayoutBtn');

  const toastEl = document.getElementById('toast');
  remoteSyncInput.value = remoteSyncUrl;

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  async function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (adminPasscode) headers['x-admin-passcode'] = adminPasscode;
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) {
      passcodeModal.classList.add('open');
      showToast('Enter Remote Admin passcode');
    }
    return res;
  }

  passcodeUnlockBtn.addEventListener('click', async () => {
    const code = passcodePromptInput.value.trim();
    const res = await fetch('/api/auth/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: code })
    });
    if (res.ok) {
      adminPasscode = code;
      sessionStorage.setItem('bgmi_admin_passcode', code);
      passcodeModal.classList.remove('open');
      showToast('Admin unlocked');
    } else {
      showToast('Incorrect passcode');
    }
  });

  if (saveNgrokTokenBtn && cfgNgrokToken) {
    saveNgrokTokenBtn.addEventListener('click', async () => {
      const token = cfgNgrokToken.value.trim();
      const res = await apiFetch('/api/security', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ngrokAuthtoken: token })
      });
      if (res.ok) {
        appState.ngrokTokenSet = Boolean(token);
        showToast(token ? 'ngrok Authtoken saved! Click Start ngrok Link.' : 'ngrok Authtoken cleared');
      }
    });
  }

  savePasscodeBtn.addEventListener('click', async () => {
    const nextCode = cfgAdminPasscode.value.trim();
    const res = await apiFetch('/api/security', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminPasscode: nextCode })
    });
    if (res.ok) {
      adminPasscode = nextCode;
      sessionStorage.setItem('bgmi_admin_passcode', nextCode);
      showToast(nextCode ? 'Remote Admin Passcode saved!' : 'Remote Admin Passcode disabled');
    }
  });

  // View Switching
  function switchView(viewName) {
    document.querySelectorAll('.nav-tab').forEach((t) => t.classList.toggle('active', t.dataset.view === viewName));
    document.querySelectorAll('.view-panel').forEach((p) => p.classList.toggle('active', p.id === `view-${viewName}`));
    if (viewName === 'live') {
      positionStageBoxes();
      renderStageOverlayPreview();
    }
  }

  document.querySelectorAll('.nav-tab').forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));
  goToRosterBtn.addEventListener('click', () => switchView('roster'));

  document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const input = document.getElementById(btn.dataset.copy);
      if (!input || !input.value) return;
      try {
        await navigator.clipboard.writeText(input.value);
        showToast('Copied URL to clipboard');
      } catch {
        input.select();
        document.execCommand('copy');
        showToast('Copied URL');
      }
    });
  });

  // WebSocket Sync
  let wsHeartbeatTimer = null;
  function connectWS() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${window.location.host}`);

    ws.onopen = () => {
      wsDot.className = 'dot green';
      wsStatusText.textContent = 'Server Connected';
      ws.send(JSON.stringify({ type: 'register_client', role: 'admin' }));
      clearInterval(wsHeartbeatTimer);
      wsHeartbeatTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'full_state') {
          appState.activeGame = msg.activeGame || appState.activeGame || 'bgmi';
          appState.games = msg.games || appState.games || [];
          appState.teams = msg.teams || {};
          appState.config = msg.config || appState.config;
          appState.activeSlot = msg.activeSlot || appState.activeSlot;
          appState.passcodeRequired = Boolean(msg.passcodeRequired);
          appState.ngrokTokenSet = Boolean(msg.ngrokTokenSet);
          appState.overlayClientsCount = Number(msg.overlayClientsCount) || 0;
          appState.tunnel = msg.tunnel || appState.tunnel;
          appState.networkUrls = msg.networkUrls || [];
          if (appState.passcodeRequired && !adminPasscode) passcodeModal.classList.add('open');
          syncAllUI();
        } else if (msg.type === 'clients_update') {
          appState.overlayClientsCount = Number(msg.overlayClientsCount) || 0;
          updateObsClientsUI();
        } else if (msg.type === 'game_update') {
          appState.activeGame = msg.activeGame || appState.activeGame;
          appState.config = msg.config || appState.config;
          candidateSlot = null;
          candidateStreak = 0;
          emptyStreak = 0;
          syncAllUI();
          runSinglePreprocessingPreview();
        } else if (msg.type === 'active_slot') {
          appState.activeSlot = msg.activeSlot;
          updateActiveSlotUI();
          renderStageOverlayPreview();
        } else if (msg.type === 'teams_update') {
          appState.teams = msg.teams || {};
          renderSlotsList();
          renderQuickSwitcher();
          updateActiveSlotUI();
          renderStageOverlayPreview();
        } else if (msg.type === 'config_update') {
          appState.config = msg.config || appState.config;
          syncConfigInputs();
          positionStageBoxes();
          renderStageOverlayPreview();
        } else if (msg.type === 'tunnel_update') {
          appState.tunnel = msg.tunnel;
          updateTunnelUI();
        } else if (msg.type === 'security_update') {
          appState.passcodeRequired = Boolean(msg.passcodeRequired);
          if (msg.ngrokTokenSet !== undefined) appState.ngrokTokenSet = Boolean(msg.ngrokTokenSet);
        }
      } catch (err) {
        console.error('WS parse error:', err);
      }
    };

    ws.onclose = () => {
      clearInterval(wsHeartbeatTimer);
      wsDot.className = 'dot red';
      wsStatusText.textContent = 'Reconnecting...';
      setTimeout(connectWS, 1200);
    };
  }

  function getActiveGameMeta() {
    const found = (appState.games || []).find((g) => g.id === appState.activeGame);
    if (found) return found;
    if (appState.activeGame === 'scarfall2') {
      return {
        id: 'scarfall2',
        name: 'ScarFall 2.0',
        shortBadge: 'SF',
        hint: 'Dark slot digits on white badge • Sharp Rectangle Team Banner matching header height',
        snapBannerHeightRatio: 1.0,
        snapBannerWidthRatio: 3.1
      };
    }
    return {
      id: 'bgmi',
      name: 'BGMI',
      shortBadge: 'BG',
      hint: 'White slot digits on dark card • Bottom-Left Logo + TeamX Banner • Top-Left Team Eliminations Logo',
      snapBannerHeightRatio: 0.46,
      snapBannerWidthRatio: 2.65
    };
  }

  function updateGameUI() {
    const meta = getActiveGameMeta();
    document.querySelectorAll('.game-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.game === appState.activeGame);
    });
    if (brandBadge) brandBadge.textContent = meta.shortBadge;
    if (brandSubtitle) brandSubtitle.textContent = `${meta.name} • Live Slot OCR • Custom Overlay • Remote Admin`;
    if (stageGameHint) stageGameHint.textContent = meta.hint;
    if (resetLayoutBtn) resetLayoutBtn.textContent = `Reset ${meta.name} Preset`;
  }

  document.querySelectorAll('.game-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextGame = btn.dataset.game;
      if (!nextGame || nextGame === appState.activeGame) return;
      const res = await apiFetch('/api/game/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: nextGame })
      });
      if (res.ok) {
        const data = await res.json();
        appState.activeGame = data.activeGame;
        appState.config = data.config;
        candidateSlot = null;
        candidateStreak = 0;
        emptyStreak = 0;
        syncAllUI();
        runSinglePreprocessingPreview();
        showToast(`Switched game mode to ${getActiveGameMeta().name}`);
      }
    });
  });

  function updateObsClientsUI() {
    const count = Number(appState.overlayClientsCount) || 0;
    if (obsOverlayDot && obsOverlayStatusText) {
      if (count > 0) {
        obsOverlayDot.className = 'dot green';
        obsOverlayStatusText.textContent = `OBS: ${count} Connected`;
      } else {
        obsOverlayDot.className = 'dot amber';
        obsOverlayStatusText.textContent = 'OBS: Waiting';
      }
    }
  }

  function syncAllUI() {
    updateGameUI();
    updateUrlsUI();
    updateTunnelUI();
    updateObsClientsUI();
    syncConfigInputs();
    renderSlotsList();
    renderQuickSwitcher();
    updateActiveSlotUI();
    positionStageBoxes();
    renderStageOverlayPreview();
  }

  function updateUrlsUI() {
    const localUrl = `${window.location.origin}/overlay`;
    localOverlayUrl.value = localUrl;
    if (quickLocalOverlayUrl) quickLocalOverlayUrl.value = localUrl;

    const lanUrl = (appState.networkUrls || []).find((u) => !u.includes('localhost') && !u.includes('127.0.0.1'));
    if (lanUrl) {
      lanRow.style.display = 'flex';
      lanOverlayUrl.value = `${lanUrl}/overlay`;
    } else {
      lanRow.style.display = 'none';
    }
  }

  function updateTunnelUI() {
    const t = appState.tunnel || {};
    if (t.starting) {
      startTunnelBtn.disabled = true;
      quickTunnelBtn.disabled = true;
      startTunnelBtn.textContent = 'Starting ngrok...';
      quickTunnelBtn.textContent = 'Starting ngrok...';
      stopTunnelBtn.style.display = 'none';
      tunnelHint.textContent = 'Starting ngrok HTTPS tunnel...';
      quickTunnelHint.textContent = 'Starting ngrok HTTPS tunnel...';
    } else if (t.active && t.url) {
      const publicUrl = `${t.url}/overlay`;
      const remoteAdm = `${t.url}/admin`;
      startTunnelBtn.style.display = 'none';
      startTunnelBtn.disabled = false;
      startTunnelBtn.textContent = 'Start ngrok Link';
      stopTunnelBtn.style.display = 'inline-flex';
      publicOverlayUrl.value = publicUrl;
      publicAdminUrl.value = remoteAdm;
      quickOverlayUrl.value = publicUrl;
      quickTunnelBtn.disabled = false;
      quickTunnelBtn.textContent = 'Stop ngrok';
      const obsTip = t.provider === 'ngrok'
        ? ' • OBS Tip: if ngrok shows a warning page, right-click OBS source → Interact → Visit Site once (or use Local OBS on same PC).'
        : '';
      tunnelHint.textContent = `Active via ${t.provider}. Remote Admin: ${remoteAdm}${obsTip}`;
      quickTunnelHint.textContent = `ngrok active — Remote Admin: ${remoteAdm}${obsTip}`;
    } else {
      startTunnelBtn.style.display = 'inline-flex';
      startTunnelBtn.disabled = false;
      startTunnelBtn.textContent = 'Start ngrok Link';
      stopTunnelBtn.style.display = 'none';
      publicOverlayUrl.value = '';
      publicAdminUrl.value = '';
      quickOverlayUrl.value = '';
      quickTunnelBtn.disabled = false;
      quickTunnelBtn.textContent = 'Start ngrok Link';
      tunnelHint.textContent = t.error
        ? `Tunnel error: ${t.error}`
        : 'Use Local OBS on the same PC, or click Start ngrok Link for far-away OBS/Admin access.';
      quickTunnelHint.textContent = t.error
        ? `ngrok error: ${t.error}`
        : 'Local OBS URL works directly on this PC. Start ngrok only if OBS/Admin is on another network.';
    }
  }

  async function toggleTunnel(startOnly = false) {
    if (appState.tunnel && appState.tunnel.active && !startOnly) {
      await apiFetch('/api/tunnel/stop', { method: 'POST' });
      showToast('Public tunnel stopped');
      return;
    }
    try {
      const res = await apiFetch('/api/tunnel/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'auto' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tunnel start failed');
      appState.tunnel = data.tunnel;
      updateTunnelUI();
      showToast(`Public link ready via ${data.tunnel.provider}!`);
    } catch (err) {
      appState.tunnel = { ...(appState.tunnel || {}), active: false, starting: false, error: err.message };
      updateTunnelUI();
      showToast(err.message);
    }
  }

  startTunnelBtn.addEventListener('click', () => toggleTunnel(true));
  quickTunnelBtn.addEventListener('click', () => toggleTunnel(false));
  stopTunnelBtn.addEventListener('click', async () => { await apiFetch('/api/tunnel/stop', { method: 'POST' }); showToast('Public tunnel stopped'); });

  if (detectTunnelBtn) {
    detectTunnelBtn.addEventListener('click', async () => {
      const res = await apiFetch('/api/tunnel/detect');
      if (res.ok) {
        const data = await res.json();
        appState.tunnel = data.tunnel;
        updateTunnelUI();
        showToast(data.tunnel && data.tunnel.active ? `Detected ${data.tunnel.provider}: ${data.tunnel.url}` : 'No running ngrok detected on port 4040');
      }
    });
  }

  if (testObsLiveBtn) {
    testObsLiveBtn.addEventListener('click', () => {
      let targetSlot = 1;
      for (let i = 1; i <= MAX_SLOTS; i += 1) {
        const t = appState.teams[String(i)];
        if (t && ((t.name && t.name.trim()) || t.logoUrl)) {
          targetSlot = i;
          break;
        }
      }
      publishActiveSlot(targetSlot, 'manual', 100);
      showToast(`Sent Slot #${targetSlot} to OBS overlay (${appState.overlayClientsCount || 0} OBS connected)`);
    });
  }

  saveRemoteSyncBtn.addEventListener('click', () => {
    remoteSyncUrl = remoteSyncInput.value.trim().replace(/\/+$/, '');
    localStorage.setItem('bgmi_remote_sync_url', remoteSyncUrl);
    showToast(remoteSyncUrl ? `Remote sync target saved: ${remoteSyncUrl}` : 'Remote sync cleared');
  });

  function updateAssignedBadge() {
    let count = 0;
    let firstAssigned = 1;
    let foundFirst = false;
    for (let i = 1; i <= MAX_SLOTS; i += 1) {
      const t = appState.teams[String(i)];
      if (t && ((t.name && t.name.trim()) || t.logoUrl)) {
        count += 1;
        if (!foundFirst) {
          firstAssigned = i;
          foundFirst = true;
        }
      }
    }
    assignedCountBadge.textContent = String(count);
    if (previewAssignedLink) previewAssignedLink.href = `/overlay?slot=${firstAssigned}`;
  }

  function updateActiveSlotUI() {
    updateAssignedBadge();
    const s = appState.activeSlot && appState.activeSlot.slot;
    const team = s ? appState.teams[String(s)] : null;

    if (s) {
      const label = team && team.name ? `#${s} ${team.name}` : `#${s}`;
      topActiveSlot.textContent = `${label} (${appState.activeSlot.source || 'manual'})`;
      monitorSlotMeta.textContent = `Slot #${s} (${(appState.activeSlot.source || 'manual').toUpperCase()})`;

      monitorLogoBox.style.backgroundColor = (team && team.logoBgColor) || '#0c1824';
      if (team && team.logoUrl) {
        monitorLogoImg.src = team.logoUrl;
        monitorLogoImg.style.display = 'block';
        monitorLogoEmpty.style.display = 'none';
      } else {
        monitorLogoImg.style.display = 'none';
        monitorLogoEmpty.textContent = `#${s}`;
        monitorLogoEmpty.style.display = 'block';
      }

      monitorBanner.style.display = 'inline-flex';
      monitorBanner.style.backgroundColor = (team && team.bannerColor) || '#0e7490';
      monitorBanner.style.color = (team && team.textColor) || '#ffffff';
      const nbCfg = (appState.config && appState.config.overlayLayout && appState.config.overlayLayout.nameBanner) || {};
      const shape = nbCfg.shape || 'rectangle';
      const fontName = ((appState.config && appState.config.overlayLayout && appState.config.overlayLayout.fontFamily) || 'Barlow Condensed').replace(/['"]/g, '').trim();
      monitorBanner.style.fontFamily = `'${fontName}', 'Barlow Condensed', 'Bahnschrift', sans-serif`;
      monitorBanner.style.fontWeight = String(nbCfg.fontWeight ?? 800);
      monitorBanner.style.fontStyle = nbCfg.fontStyle === 'italic' ? 'italic' : 'normal';
      monitorBanner.style.letterSpacing = (nbCfg.letterSpacing ?? 0.8) + 'px';
      monitorBanner.style.textTransform = nbCfg.uppercase !== false ? 'uppercase' : 'none';
      monitorBanner.style.textShadow = nbCfg.textShadow !== false ? '0 1px 4px rgba(0,0,0,0.55)' : 'none';
      monitorBanner.style.borderRadius = shape === 'slanted' ? '0px' : ((nbCfg.radius ?? 0) + 'px');
      monitorBanner.style.clipPath = shape === 'slanted'
        ? 'polygon(0 0, calc(100% - 14px) 0, 100% 100%, 0 100%)'
        : 'none';
      monitorBanner.textContent = (team && team.name && team.name.trim()) ? team.name : `TEAM ${s} (UNASSIGNED)`;
    } else {
      topActiveSlot.textContent = 'None';
      monitorSlotMeta.textContent = 'Overlay Hidden (No slot active)';
      monitorLogoImg.style.display = 'none';
      monitorLogoEmpty.textContent = '--';
      monitorLogoEmpty.style.display = 'block';
      monitorBanner.style.display = 'none';
    }

    document.querySelectorAll('.slot-row').forEach((row) => {
      row.classList.toggle('active-slot', Boolean(s && Number(row.dataset.slot) === s));
    });
    document.querySelectorAll('.quick-btn').forEach((btn) => {
      btn.classList.toggle('active', Boolean(s && Number(btn.dataset.slot) === s));
    });
  }

  async function publishActiveSlot(slot, source = 'manual', confidence = 100) {
    lastPublishedSlot = slot;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'set_active_slot', slot, source, confidence, passcode: adminPasscode }));
    } else {
      await apiFetch('/api/slot/active', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slot, source, confidence })
      });
    }

    if (remoteSyncUrl) {
      fetch(`${remoteSyncUrl}/api/slot/active`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-passcode': adminPasscode },
        body: JSON.stringify({ slot, source, confidence })
      }).catch(() => {});
    }
  }

  clearActiveBtn.addEventListener('click', () => { publishActiveSlot(null, 'manual', 0); showToast('Overlay hidden'); });
  monitorClearBtn.addEventListener('click', () => { publishActiveSlot(null, 'manual', 0); showToast('Overlay hidden'); });

  // Quick Slot Switcher Grid
  function renderQuickSwitcher() {
    quickSwitcherGrid.innerHTML = '';
    const activeNum = appState.activeSlot && appState.activeSlot.slot;

    for (let i = 1; i <= MAX_SLOTS; i += 1) {
      const team = appState.teams[String(i)] || {};
      const hasContent = Boolean((team.name && team.name.trim()) || team.logoUrl);

      const btn = document.createElement('button');
      btn.className = 'quick-btn' + (activeNum === i ? ' active' : '') + (!hasContent ? ' empty' : '');
      btn.dataset.slot = String(i);

      const num = document.createElement('span');
      num.className = 'quick-btn-num';
      num.textContent = i;
      btn.appendChild(num);

      if (team.logoUrl) {
        const img = document.createElement('img');
        img.className = 'quick-btn-logo';
        img.src = team.logoUrl;
        img.alt = '';
        btn.appendChild(img);
      }

      const name = document.createElement('span');
      name.className = 'quick-btn-name';
      name.textContent = (team.name && team.name.trim()) ? team.name : `Slot ${i}`;
      btn.appendChild(name);

      btn.addEventListener('click', () => {
        publishActiveSlot(i, 'manual', 100);
        showToast(`Switched live overlay to Slot #${i}`);
      });

      quickSwitcherGrid.appendChild(btn);
    }
  }

  // Stage Media Geometry
  function getMediaRect() {
    const stageW = stageWrap.clientWidth || 960;
    const stageH = stageWrap.clientHeight || 540;
    let srcW = 1920;
    let srcH = 1080;

    if (activeSourceMode === 'screen' || activeSourceMode === 'camera') {
      if (captureVideo.videoWidth) {
        srcW = captureVideo.videoWidth;
        srcH = captureVideo.videoHeight;
      }
    } else if ((activeSourceMode === 'image' || activeSourceMode === 'obs') && refImage.naturalWidth) {
      srcW = refImage.naturalWidth;
      srcH = refImage.naturalHeight;
    }

    const scale = Math.min(stageW / srcW, stageH / srcH);
    const width = srcW * scale;
    const height = srcH * scale;
    return { left: (stageW - width) / 2, top: (stageH - height) / 2, width, height };
  }

  function positionStageBoxes() {
    if (!appState.config) return;
    const rect = getMediaRect();
    const box = appState.config.ocrBox;
    if (box) {
      ocrSelectBox.style.left = rect.left + box.x * rect.width + 'px';
      ocrSelectBox.style.top = rect.top + box.y * rect.height + 'px';
      ocrSelectBox.style.width = box.width * rect.width + 'px';
      ocrSelectBox.style.height = box.height * rect.height + 'px';
    }

    const layout = appState.config.overlayLayout;
    const tl = layout && layout.topLeftLogoBox;
    const showSelector = toggleTopLeftSelector && toggleTopLeftSelector.checked && layout && layout.showTopLeftLogo !== false;
    topLeftSelectBox.style.display = showSelector ? 'block' : 'none';
    if (showSelector && tl) {
      const cw = layout.canvasWidth || 1920;
      const ch = layout.canvasHeight || 1080;
      const sx = rect.width / cw;
      const sy = rect.height / ch;
      topLeftSelectBox.style.left = rect.left + (tl.x ?? 112) * sx + 'px';
      topLeftSelectBox.style.top = rect.top + (tl.y ?? 120) * sy + 'px';
      topLeftSelectBox.style.width = (tl.width ?? 44) * sx + 'px';
      topLeftSelectBox.style.height = (tl.height ?? 44) * sy + 'px';
    }
  }

  window.addEventListener('resize', () => {
    positionStageBoxes();
    renderStageOverlayPreview();
  });

  if (toggleTopLeftSelector) {
    toggleTopLeftSelector.addEventListener('change', positionStageBoxes);
  }

  // Drag & Resize Cyan OCR Slot Box
  let ocrDragMode = null;
  let ocrDragStart = null;
  let lastDragPreviewAt = 0;

  ocrSelectBox.addEventListener('pointerdown', (e) => {
    if (!appState.config) return;
    e.preventDefault();
    ocrDragMode = e.target === ocrResizeHandle ? 'resize' : 'move';
    ocrDragStart = { clientX: e.clientX, clientY: e.clientY, box: { ...appState.config.ocrBox } };
    ocrSelectBox.setPointerCapture(e.pointerId);
  });

  ocrSelectBox.addEventListener('pointermove', (e) => {
    if (!ocrDragMode || !ocrDragStart) return;
    const rect = getMediaRect();
    const dx = (e.clientX - ocrDragStart.clientX) / Math.max(1, rect.width);
    const dy = (e.clientY - ocrDragStart.clientY) / Math.max(1, rect.height);
    const b = { ...ocrDragStart.box };
    if (ocrDragMode === 'move') {
      b.x = Math.max(0, Math.min(1 - b.width, b.x + dx));
      b.y = Math.max(0, Math.min(1 - b.height, b.y + dy));
    } else {
      b.width = Math.max(0.015, Math.min(1 - b.x, b.width + dx));
      b.height = Math.max(0.02, Math.min(1 - b.y, b.height + dy));
    }
    appState.config.ocrBox = b;
    positionStageBoxes();
    const now = performance.now();
    if (now - lastDragPreviewAt >= 80) {
      lastDragPreviewAt = now;
      runSinglePreprocessingPreview();
    }
  });

  ocrSelectBox.addEventListener('pointerup', async () => {
    if (!ocrDragMode) return;
    ocrDragMode = null;
    ocrDragStart = null;
    await saveConfigPatch({ ocrBox: appState.config.ocrBox }, false);
    runSinglePreprocessingPreview();
  });

  // Drag & Resize Green Top-Left Logo Selector Box (1920x1080 coordinates)
  let tlDragMode = null;
  let tlDragStart = null;

  topLeftSelectBox.addEventListener('pointerdown', (e) => {
    if (!appState.config) return;
    e.preventDefault();
    tlDragMode = e.target === topLeftResizeHandle ? 'resize' : 'move';
    tlDragStart = {
      clientX: e.clientX,
      clientY: e.clientY,
      box: { ...appState.config.overlayLayout.topLeftLogoBox }
    };
    topLeftSelectBox.setPointerCapture(e.pointerId);
  });

  topLeftSelectBox.addEventListener('pointermove', (e) => {
    if (!tlDragMode || !tlDragStart || !appState.config) return;
    const rect = getMediaRect();
    const layout = appState.config.overlayLayout;
    const scaleX = (layout.canvasWidth || 1920) / Math.max(1, rect.width);
    const scaleY = (layout.canvasHeight || 1080) / Math.max(1, rect.height);
    const dx = Math.round((e.clientX - tlDragStart.clientX) * scaleX);
    const dy = Math.round((e.clientY - tlDragStart.clientY) * scaleY);
    const tl = layout.topLeftLogoBox;

    if (tlDragMode === 'move') {
      tl.x = Math.max(0, tlDragStart.box.x + dx);
      tl.y = Math.max(0, tlDragStart.box.y + dy);
    } else {
      tl.width = Math.max(18, tlDragStart.box.width + dx);
      tl.height = Math.max(18, tlDragStart.box.height + dy);
    }
    syncConfigInputs();
    positionStageBoxes();
    renderStageOverlayPreview();
  });

  topLeftSelectBox.addEventListener('pointerup', async () => {
    if (!tlDragMode) return;
    tlDragMode = null;
    tlDragStart = null;
    await saveConfigPatch({ overlayLayout: { topLeftLogoBox: appState.config.overlayLayout.topLeftLogoBox } }, true);
  });

  function isGroupedBottom() {
    return Boolean(appState.config && appState.config.overlayLayout && appState.config.overlayLayout.groupBottomCards);
  }

  function updateCardEditButtonsUI() {
    if (toggleDragCardsBtn) {
      toggleDragCardsBtn.classList.toggle('btn-primary', dragCardsMode);
      toggleDragCardsBtn.textContent = dragCardsMode ? 'Done Moving Cards' : 'Move / Resize Cards';
    }
    if (stageWrap) {
      stageWrap.classList.toggle('cards-editing', dragCardsMode);
    }
    stageOverlayPreview.classList.toggle('interactive', dragCardsMode);

    const grouped = isGroupedBottom();
    if (groupCardsBtn) {
      groupCardsBtn.classList.toggle('btn-cyan', grouped);
      groupCardsBtn.textContent = grouped ? 'Grouped: ON (Move Together)' : 'Mode: Separate';
    }
  }

  // Interactive Dragging & Resizing for Overlay Elements on Stage
  if (toggleDragCardsBtn) {
    toggleDragCardsBtn.addEventListener('click', () => {
      dragCardsMode = !dragCardsMode;
      if (dragCardsMode) {
        toggleOverlayPreview.checked = true;
        renderStageOverlayPreview();
        showToast(isGroupedBottom()
          ? 'Grouped Mode: Drag Logo or Banner to move both together'
          : 'Separate Mode: Drag or resize Logo and Team Name individually');
      }
      updateCardEditButtonsUI();
    });
  }

  if (groupCardsBtn) {
    groupCardsBtn.addEventListener('click', async () => {
      if (!appState.config) return;
      const nextGrouped = !isGroupedBottom();
      appState.config.overlayLayout.groupBottomCards = nextGrouped;
      if (nudgeTargetSelect) {
        if (nextGrouped) nudgeTargetSelect.value = 'bottom';
        else if (nudgeTargetSelect.value === 'bottom') nudgeTargetSelect.value = 'logoOnly';
      }
      updateCardEditButtonsUI();
      await saveConfigPatch({ overlayLayout: { groupBottomCards: nextGrouped } }, false);
      showToast(nextGrouped ? 'Grouped: Logo & Team Name now move together' : 'Separate: Logo & Team Name now move independently');
    });
  }

  async function snapOverlayToOcrBox() {
    if (!appState.config) return;
    try {
      const res = await apiFetch('/api/config/snap-to-ocr', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        appState.config = data.config;
        syncConfigInputs();
        renderStageOverlayPreview();
        showToast('Snapped Bottom Logo & Banner to OCR Box!');
        return;
      }
    } catch {}

    const meta = getActiveGameMeta();
    const layout = appState.config.overlayLayout;
    const cw = layout.canvasWidth || 1920;
    const ch = layout.canvasHeight || 1080;
    const box = appState.config.ocrBox || { x: 0.036, y: 0.785, width: 0.044, height: 0.068 };
    const logoW = Math.max(30, Math.round(box.width * cw));
    const logoH = Math.max(26, Math.round(box.height * ch));
    const logoX = Math.round(box.x * cw);
    const logoY = Math.round(box.y * ch);
    const bannerH = Math.max(24, Math.round(logoH * (meta.snapBannerHeightRatio || 0.46)));
    const bannerW = Math.max(200, Math.round(logoW * (meta.snapBannerWidthRatio || 2.65)));

    layout.logoBox = { ...layout.logoBox, x: logoX, y: logoY, width: logoW, height: logoH };
    layout.nameBanner = { ...layout.nameBanner, x: logoX + logoW, y: logoY, width: bannerW, height: bannerH, fontSize: Math.max(13, Math.round(bannerH * 0.56)) };
    syncConfigInputs();
    renderStageOverlayPreview();
    await saveConfigPatch({ overlayLayout: layout }, true);
  }
  if (snapToOcrBtn) snapToOcrBtn.addEventListener('click', snapOverlayToOcrBox);
  if (snapToOcrBtn2) snapToOcrBtn2.addEventListener('click', snapOverlayToOcrBox);

  if (toggleAutoFollowOcr) {
    toggleAutoFollowOcr.addEventListener('change', async () => {
      if (!appState.config) return;
      appState.config.overlayLayout.autoAlignToOcr = toggleAutoFollowOcr.checked;
      await saveConfigPatch({ overlayLayout: { autoAlignToOcr: toggleAutoFollowOcr.checked } }, false);
      if (toggleAutoFollowOcr.checked) await snapOverlayToOcrBox();
    });
  }

  if (toggleObsGuide) {
    toggleObsGuide.addEventListener('change', async () => {
      if (!appState.config) return;
      appState.config.overlayLayout.showCalibrationFrame = toggleObsGuide.checked;
      await saveConfigPatch({ overlayLayout: { showCalibrationFrame: toggleObsGuide.checked } }, false);
      showToast(toggleObsGuide.checked ? 'OBS Calibration Guide ON' : 'OBS Calibration Guide OFF');
    });
  }

  // Nudge Controls (Logo Only, Banner Only, Grouped, or Top-Left Logo)
  document.querySelectorAll('[data-nudge]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!appState.config) return;
      const step = Number(nudgeStepSelect && nudgeStepSelect.value) || 10;
      const dir = btn.dataset.nudge;
      const dx = dir === 'left' ? -step : dir === 'right' ? step : 0;
      const dy = dir === 'up' ? -step : dir === 'down' ? step : 0;
      const layout = appState.config.overlayLayout;
      const target = nudgeTargetSelect ? nudgeTargetSelect.value : 'logoOnly';

      if (target === 'topLeft') {
        layout.topLeftLogoBox.x += dx;
        layout.topLeftLogoBox.y += dy;
      } else if (target === 'logoOnly') {
        layout.logoBox.x += dx;
        layout.logoBox.y += dy;
      } else if (target === 'bannerOnly') {
        layout.nameBanner.x += dx;
        layout.nameBanner.y += dy;
      } else {
        layout.logoBox.x += dx;
        layout.logoBox.y += dy;
        layout.nameBanner.x += dx;
        layout.nameBanner.y += dy;
      }
      syncConfigInputs();
      positionStageBoxes();
      renderStageOverlayPreview();
      await saveConfigPatch({ overlayLayout: layout }, false);
    });
  });

  document.querySelectorAll('[data-dim]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!appState.config) return;
      const step = Number(nudgeStepSelect && nudgeStepSelect.value) || 10;
      const delta = Number(btn.dataset.dir) * step;
      const dim = btn.dataset.dim;
      const layout = appState.config.overlayLayout;
      const target = nudgeTargetSelect ? nudgeTargetSelect.value : 'logoOnly';

      if (target === 'topLeft') {
        if (dim === 'w') layout.topLeftLogoBox.width = Math.max(18, layout.topLeftLogoBox.width + delta);
        else layout.topLeftLogoBox.height = Math.max(18, layout.topLeftLogoBox.height + delta);
      } else if (target === 'logoOnly') {
        if (dim === 'w') layout.logoBox.width = Math.max(24, layout.logoBox.width + delta);
        else layout.logoBox.height = Math.max(24, layout.logoBox.height + delta);
      } else if (target === 'bannerOnly') {
        if (dim === 'w') layout.nameBanner.width = Math.max(60, layout.nameBanner.width + delta);
        else layout.nameBanner.height = Math.max(18, layout.nameBanner.height + delta);
      } else {
        if (dim === 'w') {
          layout.nameBanner.width = Math.max(60, layout.nameBanner.width + delta);
        } else {
          layout.logoBox.height = Math.max(24, layout.logoBox.height + delta);
          layout.nameBanner.height = Math.max(18, layout.nameBanner.height + delta);
        }
      }
      syncConfigInputs();
      positionStageBoxes();
      renderStageOverlayPreview();
      await saveConfigPatch({ overlayLayout: layout }, false);
    });
  });

  document.querySelectorAll('[data-scale]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!appState.config) return;
      const delta = Number(btn.dataset.scale) * 4;
      const layout = appState.config.overlayLayout;
      const target = nudgeTargetSelect ? nudgeTargetSelect.value : 'logoOnly';

      if (target === 'topLeft') {
        layout.topLeftLogoBox.width = Math.max(18, layout.topLeftLogoBox.width + delta);
        layout.topLeftLogoBox.height = Math.max(18, layout.topLeftLogoBox.height + delta);
      } else if (target === 'logoOnly') {
        layout.logoBox.width = Math.max(24, layout.logoBox.width + delta);
        layout.logoBox.height = Math.max(24, layout.logoBox.height + delta);
      } else if (target === 'bannerOnly') {
        layout.nameBanner.width = Math.max(60, layout.nameBanner.width + delta * 3);
        layout.nameBanner.height = Math.max(18, layout.nameBanner.height + delta);
        layout.nameBanner.fontSize = Math.max(10, Math.round(layout.nameBanner.height * 0.56));
      } else {
        const meta = getActiveGameMeta();
        const lb = layout.logoBox;
        const nb = layout.nameBanner;
        lb.width = Math.max(30, lb.width + delta);
        lb.height = Math.max(30, lb.height + delta);
        nb.x = lb.x + lb.width;
        nb.height = Math.max(22, Math.round(lb.height * (meta.snapBannerHeightRatio || 0.46)));
        nb.fontSize = Math.max(13, Math.round(nb.height * 0.56));
      }
      syncConfigInputs();
      positionStageBoxes();
      renderStageOverlayPreview();
      await saveConfigPatch({ overlayLayout: layout }, false);
    });
  });

  function setupOverlayDrag(el, targetKey, resizeHandleEl) {
    let mode = null; // 'move' | 'resize'
    let start = null;
    el.addEventListener('pointerdown', (e) => {
      if (!dragCardsMode || !appState.config) return;
      e.preventDefault();
      e.stopPropagation();
      mode = (resizeHandleEl && e.target === resizeHandleEl) ? 'resize' : 'move';
      const layout = appState.config.overlayLayout;
      start = {
        clientX: e.clientX,
        clientY: e.clientY,
        logoX: layout.logoBox.x,
        logoY: layout.logoBox.y,
        bannerX: layout.nameBanner.x,
        bannerY: layout.nameBanner.y,
        targetX: layout[targetKey].x,
        targetY: layout[targetKey].y,
        targetW: layout[targetKey].width,
        targetH: layout[targetKey].height
      };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!mode || !start || !appState.config) return;
      const rect = getMediaRect();
      const layout = appState.config.overlayLayout;
      const scaleX = (layout.canvasWidth || 1920) / Math.max(1, rect.width);
      const scaleY = (layout.canvasHeight || 1080) / Math.max(1, rect.height);
      const dx = Math.round((e.clientX - start.clientX) * scaleX);
      const dy = Math.round((e.clientY - start.clientY) * scaleY);

      if (mode === 'resize') {
        const minW = targetKey === 'nameBanner' ? 60 : 20;
        const minH = targetKey === 'nameBanner' ? 18 : 20;
        layout[targetKey].width = Math.max(minW, start.targetW + dx);
        layout[targetKey].height = Math.max(minH, start.targetH + dy);
        if (targetKey === 'logoBox' && isGroupedBottom()) {
          layout.nameBanner.x = layout.logoBox.x + layout.logoBox.width;
        }
      } else if ((targetKey === 'logoBox' || targetKey === 'nameBanner') && isGroupedBottom()) {
        layout.logoBox.x = Math.max(0, start.logoX + dx);
        layout.logoBox.y = Math.max(0, start.logoY + dy);
        layout.nameBanner.x = Math.max(0, start.bannerX + dx);
        layout.nameBanner.y = Math.max(0, start.bannerY + dy);
      } else {
        layout[targetKey].x = Math.max(0, start.targetX + dx);
        layout[targetKey].y = Math.max(0, start.targetY + dy);
      }
      syncConfigInputs();
      positionStageBoxes();
      renderStageOverlayPreview();
    });
    el.addEventListener('pointerup', async () => {
      if (!mode) return;
      mode = null;
      start = null;
      await saveConfigPatch({ overlayLayout: appState.config.overlayLayout }, true);
    });
  }
  setupOverlayDrag(previewLogoBox, 'logoBox', previewLogoResizeHandle);
  setupOverlayDrag(previewNameBanner, 'nameBanner', previewBannerResizeHandle);
  setupOverlayDrag(previewTopLeftLogo, 'topLeftLogoBox', previewTopLeftResizeHandle);

  toggleOverlayPreview.addEventListener('change', renderStageOverlayPreview);

  function renderStageOverlayPreview() {
    if (!toggleOverlayPreview.checked || !appState.config || !appState.config.overlayLayout) {
      stageOverlayPreview.classList.remove('visible');
      return;
    }

    const layout = appState.config.overlayLayout;
    const rect = getMediaRect();
    const sx = rect.width / (layout.canvasWidth || 1920);
    const sy = rect.height / (layout.canvasHeight || 1080);

    const activeNum = (appState.activeSlot && appState.activeSlot.slot) || 8;
    const team = appState.teams[String(activeNum)] || {
      name: `TEAM ${activeNum}`,
      logoUrl: '',
      bannerColor: '#0e7490',
      logoBgColor: '#0c1824',
      textColor: '#ffffff'
    };

    // Bottom-Left Logo
    const lb = layout.logoBox;
    previewLogoBox.style.display = layout.showLogo === false ? 'none' : 'flex';
    previewLogoBox.style.left = rect.left + lb.x * sx + 'px';
    previewLogoBox.style.top = rect.top + lb.y * sy + 'px';
    previewLogoBox.style.width = lb.width * sx + 'px';
    previewLogoBox.style.height = lb.height * sy + 'px';
    previewLogoBox.style.borderRadius = (lb.radius ?? 0) * sx + 'px';
    previewLogoBox.style.padding = (lb.padding ?? 2) * sx + 'px';
    previewLogoBox.style.backgroundColor = team.logoBgColor || '#0c1824';
    previewLogoBox.style.border = lb.borderWidth ? `${lb.borderWidth}px solid ${lb.borderColor || 'rgba(255,255,255,0.18)'}` : 'none';
    previewLogoImg.style.objectFit = lb.fit || 'contain';

    if (team.logoUrl) {
      previewLogoImg.src = team.logoUrl;
      previewLogoImg.style.display = 'block';
      if (previewLogoFallback) previewLogoFallback.style.display = 'none';
    } else {
      previewLogoImg.style.display = 'none';
      if (previewLogoFallback) {
        previewLogoFallback.textContent = `#${activeNum}`;
        previewLogoFallback.style.display = 'block';
      }
    }

    // Bottom-Left Banner (Sharp Rectangle default or Slanted)
    const nb = layout.nameBanner;
    const shape = nb.shape || 'rectangle';
    const fontName = (layout.fontFamily || 'Barlow Condensed').replace(/['"]/g, '').trim() || 'Barlow Condensed';
    const fontStack = `'${fontName}', 'Barlow Condensed', 'Bahnschrift', sans-serif`;
    const padLeft = Math.max(0, Number(nb.paddingLeft ?? 14)) * sx;
    const padRight = Math.max(0, Number(nb.paddingRight ?? 14)) * sx;
    const textAlign = ['left', 'center', 'right'].includes(nb.textAlign) ? nb.textAlign : 'left';

    previewNameBanner.style.display = layout.showNameBanner === false ? 'none' : 'flex';
    previewNameBanner.style.left = rect.left + nb.x * sx + 'px';
    previewNameBanner.style.top = rect.top + nb.y * sy + 'px';
    previewNameBanner.style.width = nb.width * sx + 'px';
    previewNameBanner.style.height = nb.height * sy + 'px';
    previewNameBanner.style.backgroundColor = team.bannerColor || '#0e7490';
    previewNameBanner.style.paddingLeft = padLeft + 'px';
    previewNameBanner.style.fontFamily = fontStack;
    if (shape === 'slanted') {
      const slantPx = Math.round(Math.tan((Math.abs(nb.skewDeg ?? -20) * Math.PI) / 180) * (nb.height * sy));
      previewNameBanner.style.clipPath = `polygon(0 0, calc(100% - ${slantPx}px) 0, 100% 100%, 0 100%)`;
      previewNameBanner.style.borderRadius = '0px';
      previewNameBanner.style.border = 'none';
      previewNameBanner.style.paddingRight = (slantPx + Math.max(4, padRight)) + 'px';
    } else {
      previewNameBanner.style.clipPath = 'none';
      previewNameBanner.style.borderRadius = (nb.radius ?? 0) * sx + 'px';
      previewNameBanner.style.border = nb.borderWidth ? `${nb.borderWidth}px solid ${nb.borderColor || 'transparent'}` : 'none';
      previewNameBanner.style.paddingRight = padRight + 'px';
    }
    previewBannerText.textContent = (team.name && team.name.trim()) ? team.name : `TEAM ${activeNum}`;
    previewBannerText.style.fontFamily = fontStack;
    previewBannerText.style.fontWeight = String(nb.fontWeight ?? 800);
    previewBannerText.style.fontStyle = nb.fontStyle === 'italic' ? 'italic' : 'normal';
    previewBannerText.style.letterSpacing = ((nb.letterSpacing ?? 0.8) * sx) + 'px';
    previewBannerText.style.textAlign = textAlign;
    previewBannerText.style.textTransform = nb.uppercase !== false ? 'uppercase' : 'none';
    previewBannerText.style.textShadow = nb.textShadow !== false ? '0 1px 3px rgba(0,0,0,0.55)' : 'none';
    previewBannerText.style.color = team.textColor || '#ffffff';

    let previewFs = Math.max(8, (nb.fontSize ?? 22) * sy);
    previewBannerText.style.fontSize = previewFs + 'px';
    while (previewFs > 7 && previewBannerText.scrollWidth > previewBannerText.clientWidth + 1) {
      previewFs -= 0.5;
      previewBannerText.style.fontSize = previewFs + 'px';
    }

    // Top-Left Logo
    const tl = layout.topLeftLogoBox || {};
    if (layout.showTopLeftLogo !== false) {
      previewTopLeftLogo.style.display = 'flex';
      previewTopLeftLogo.style.left = rect.left + (tl.x ?? 112) * sx + 'px';
      previewTopLeftLogo.style.top = rect.top + (tl.y ?? 120) * sy + 'px';
      previewTopLeftLogo.style.width = (tl.width ?? 44) * sx + 'px';
      previewTopLeftLogo.style.height = (tl.height ?? 44) * sy + 'px';
      previewTopLeftLogo.style.borderRadius = (tl.radius ?? 0) * sx + 'px';
      previewTopLeftLogo.style.padding = (tl.padding ?? 2) * sx + 'px';
      previewTopLeftLogo.style.backgroundColor = tl.useTeamBg ? (team.logoBgColor || '#0c0e12') : (tl.bgColor || '#0c0e12');
      if (team.logoUrl) {
        previewTopLeftImg.src = team.logoUrl;
        previewTopLeftImg.style.objectFit = tl.fit || 'contain';
        previewTopLeftImg.style.display = 'block';
        if (previewTopLeftFallback) previewTopLeftFallback.style.display = 'none';
      } else {
        previewTopLeftImg.style.display = 'none';
        if (previewTopLeftFallback) {
          previewTopLeftFallback.textContent = String(activeNum);
          previewTopLeftFallback.style.display = 'block';
        }
      }
    } else {
      previewTopLeftLogo.style.display = 'none';
    }

    stageOverlayPreview.classList.add('visible');
  }

  // Video & Capture Card
  async function populateVideoDevices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === 'videoinput');
      videoDeviceSelect.innerHTML = '<option value="">-- Capture Card / Virtual Cam --</option>';
      cams.forEach((cam, idx) => {
        const opt = document.createElement('option');
        opt.value = cam.deviceId;
        opt.textContent = cam.label || `Camera / Capture ${idx + 1}`;
        videoDeviceSelect.appendChild(opt);
      });
    } catch {}
  }
  populateVideoDevices();

  function stopAllFeeds() {
    stopOcrLoop();
    stopObsPolling();
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    captureVideo.srcObject = null;
    captureVideo.style.display = 'none';
    refImage.style.display = 'none';
    stagePlaceholder.style.display = 'flex';
    activeSourceMode = 'none';
    stopSourceBtn.disabled = true;
  }

  startScreenBtn.addEventListener('click', async () => {
    try {
      stopAllFeeds();
      mediaStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30 } }, audio: false });
      activeSourceMode = 'screen';
      captureVideo.srcObject = mediaStream;
      captureVideo.style.display = 'block';
      stagePlaceholder.style.display = 'none';
      stopSourceBtn.disabled = false;
      mediaStream.getVideoTracks()[0].addEventListener('ended', stopAllFeeds);
      captureVideo.onloadedmetadata = () => { positionStageBoxes(); renderStageOverlayPreview(); };
      showToast('Screen capture active');
    } catch {
      showToast('Screen capture cancelled or denied');
    }
  });

  startCamBtn.addEventListener('click', async () => {
    try {
      stopAllFeeds();
      const deviceId = videoDeviceSelect.value;
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } } : true,
        audio: false
      });
      populateVideoDevices();
      activeSourceMode = 'camera';
      captureVideo.srcObject = mediaStream;
      captureVideo.style.display = 'block';
      stagePlaceholder.style.display = 'none';
      stopSourceBtn.disabled = false;
      captureVideo.onloadedmetadata = () => { positionStageBoxes(); renderStageOverlayPreview(); };
      showToast('Capture device active');
    } catch (err) {
      showToast(`Camera error: ${err.message}`);
    }
  });

  stopSourceBtn.addEventListener('click', () => { stopAllFeeds(); showToast('Video feed stopped'); });

  refImageInput.addEventListener('change', () => {
    const file = refImageInput.files && refImageInput.files[0];
    if (!file) return;
    stopAllFeeds();
    const url = URL.createObjectURL(file);
    refImage.onload = () => {
      activeSourceMode = 'image';
      refImage.style.display = 'block';
      stagePlaceholder.style.display = 'none';
      positionStageBoxes();
      renderStageOverlayPreview();
      runSinglePreprocessingPreview();
    };
    refImage.src = url;
  });

  runSingleOcrBtn.addEventListener('click', async () => {
    if (!getActiveFrameElement()) return showToast('Load a screenshot or video feed first');
    await runOcrStep(true);
  });

  // OBS WebSocket
  obsConnectBtn.addEventListener('click', async () => {
    if (typeof OBSWebSocket === 'undefined') return showToast('OBS WebSocket library not loaded');
    const url = obsUrlInput.value.trim() || 'ws://127.0.0.1:4455';
    const password = obsPasswordInput.value;
    try {
      obsClient = new OBSWebSocket();
      await obsClient.connect(url, password || undefined);
      obsConnected = true;
      obsConnectBtn.style.display = 'none';
      obsDisconnectBtn.style.display = 'inline-flex';
      obsRefreshSourcesBtn.disabled = false;
      obsStartFeedBtn.disabled = false;
      await refreshObsSources();
      showToast('Connected to OBS WebSocket');
    } catch (err) {
      obsConnected = false;
      showToast(`OBS connection failed: ${err.message || err}`);
    }
  });

  obsDisconnectBtn.addEventListener('click', async () => {
    stopObsPolling();
    if (obsClient) { try { await obsClient.disconnect(); } catch {} }
    obsConnected = false;
    obsConnectBtn.style.display = 'inline-flex';
    obsDisconnectBtn.style.display = 'none';
    obsRefreshSourcesBtn.disabled = true;
    obsStartFeedBtn.disabled = true;
    showToast('Disconnected from OBS');
  });

  async function refreshObsSources() {
    if (!obsClient || !obsConnected) return;
    try {
      const [scenesResp, inputsResp] = await Promise.all([
        obsClient.call('GetSceneList'),
        obsClient.call('GetInputList')
      ]);
      obsSourceSelect.innerHTML = '';
      const sceneNames = (scenesResp.scenes || []).map((s) => s.sceneName);
      const inputNames = (inputsResp.inputs || []).map((i) => i.inputName);
      const savedName = appState.config && appState.config.obsConfig && appState.config.obsConfig.sourceName;
      const addGroup = (label, names) => {
        if (!names.length) return;
        const grp = document.createElement('optgroup');
        grp.label = label;
        names.forEach((n) => {
          const opt = document.createElement('option');
          opt.value = n;
          opt.textContent = n;
          if (savedName && savedName === n) opt.selected = true;
          grp.appendChild(opt);
        });
        obsSourceSelect.appendChild(grp);
      };
      addGroup('OBS Scenes', sceneNames);
      addGroup('OBS Inputs / Sources', inputNames);
    } catch (err) {
      showToast(`Failed to list OBS sources: ${err.message}`);
    }
  }
  obsRefreshSourcesBtn.addEventListener('click', refreshObsSources);

  obsStartFeedBtn.addEventListener('click', () => {
    const sourceName = obsSourceSelect.value;
    if (!obsConnected || !sourceName) return showToast('Select an OBS scene or source first');
    stopAllFeeds();
    activeSourceMode = 'obs';
    obsPolling = true;
    obsStartFeedBtn.style.display = 'none';
    obsStopFeedBtn.style.display = 'inline-flex';
    saveConfigPatch({ obsConfig: { url: obsUrlInput.value.trim(), sourceName } }, false);
    pollObsFrame(sourceName);
    showToast(`Reading OBS source: ${sourceName}`);
  });
  obsStopFeedBtn.addEventListener('click', stopObsPolling);

  function stopObsPolling() {
    obsPolling = false;
    clearTimeout(obsPollTimer);
    obsStartFeedBtn.style.display = 'inline-flex';
    obsStopFeedBtn.style.display = 'none';
  }

  async function pollObsFrame(sourceName) {
    if (!obsPolling || !obsConnected || !obsClient) return;
    try {
      const resp = await obsClient.call('GetSourceScreenshot', { sourceName, imageFormat: 'jpeg', imageWidth: 1920, imageQuality: 92 });
      if (resp && resp.imageData) {
        await new Promise((resolve) => { refImage.onload = resolve; refImage.onerror = resolve; refImage.src = resp.imageData; });
        refImage.style.display = 'block';
        stagePlaceholder.style.display = 'none';
        positionStageBoxes();
        renderStageOverlayPreview();
      }
    } catch {}
    if (obsPolling) {
      const fps = Math.max(1, Math.min(15, Number(cfgFps.value) || 6));
      obsPollTimer = setTimeout(() => pollObsFrame(sourceName), Math.round(1000 / fps));
    }
  }

  function getActiveFrameElement() {
    if (activeSourceMode === 'screen' || activeSourceMode === 'camera') return captureVideo.videoWidth ? captureVideo : null;
    if (activeSourceMode === 'image' || activeSourceMode === 'obs') return refImage.naturalWidth ? refImage : null;
    return null;
  }

  function getCurrentOcrOptions() {
    const settings = (appState.config && appState.config.ocrSettings) || {};
    const polarity = (liveOcrPolarity && liveOcrPolarity.value) || (cfgOcrPolarity && cfgOcrPolarity.value) || settings.polarity || 'white-on-dark';
    const whiteThreshold = Number(cfgWhiteThresh && cfgWhiteThresh.value) || settings.whiteThreshold || 190;
    const darkThreshold = Number(cfgDarkThresh && cfgDarkThresh.value) || settings.darkThreshold || 130;
    const minConfidence = Number(cfgMinConf && cfgMinConf.value) || settings.minConfidence || 40;
    const minSlot = Math.max(1, Number(cfgMinSlot && cfgMinSlot.value) || settings.minSlot || 1);
    const maxSlot = Math.min(MAX_SLOTS, Math.max(minSlot, Number(cfgMaxSlot && cfgMaxSlot.value) || settings.maxSlot || MAX_SLOTS));
    return { polarity, whiteThreshold, darkThreshold, minConfidence, minSlot, maxSlot };
  }

  function drawOcrDebugCanvas(srcCanvas) {
    if (!srcCanvas) return;
    const dw = ocrDebugCanvas.width;
    const dh = ocrDebugCanvas.height;
    ocrDebugCtx.fillStyle = '#ffffff';
    ocrDebugCtx.fillRect(0, 0, dw, dh);
    const scale = Math.min(dw / Math.max(1, srcCanvas.width), dh / Math.max(1, srcCanvas.height));
    const drawW = srcCanvas.width * scale;
    const drawH = srcCanvas.height * scale;
    const dx = (dw - drawW) / 2;
    const dy = (dh - drawH) / 2;
    ocrDebugCtx.imageSmoothingEnabled = true;
    ocrDebugCtx.drawImage(srcCanvas, dx, dy, drawW, drawH);
  }

  function runSinglePreprocessingPreview() {
    const src = getActiveFrameElement();
    if (!src || !appState.config) return;
    const opts = getCurrentOcrOptions();
    const prep = window.BgmiOcrEngine.preprocess(src, appState.config.ocrBox, opts);
    if (prep && prep.canvas) {
      drawOcrDebugCanvas(prep.canvas);
    }
  }

  async function runOcrStep(isManualSingle = false) {
    const src = getActiveFrameElement();
    if (!src || !appState.config) return;

    const settings = appState.config.ocrSettings || {};
    const opts = getCurrentOcrOptions();
    const stabilityFrames = Math.max(1, Number(cfgStability.value) || settings.stabilityFrames || 2);

    const res = await window.BgmiOcrEngine.recognize(src, appState.config.ocrBox, {
      ...opts,
      onProgress: (m) => {
        if (m.status && m.status !== 'recognizing text') {
          ocrWorkerMsg.textContent = `OCR engine: ${m.status} ${Math.round((m.progress || 0) * 100)}%`;
        }
      }
    });

    if (!res) return;
    const modeLabel = res.polarity === 'dark-on-light' ? 'Dark-on-Light' : 'White-on-Dark';
    ocrWorkerMsg.textContent = `Active (${activeSourceMode} feed • ${modeLabel})`;

    if (res.canvas) {
      drawOcrDebugCanvas(res.canvas);
    }

    ocrDetectedSlot.textContent = res.slot !== null ? `#${res.slot}` : '--';
    ocrStats.textContent = `Conf: ${res.confidence}% | ${res.elapsedMs}ms | Raw: "${res.rawText || '-'}"`;

    if (isManualSingle) {
      if (res.slot !== null) publishActiveSlot(res.slot, 'ocr', res.confidence);
      return;
    }

    if (res.slot !== null) {
      emptyStreak = 0;
      if (res.slot === candidateSlot) {
        candidateStreak += 1;
      } else {
        candidateSlot = res.slot;
        candidateStreak = 1;
      }
      if (candidateStreak >= stabilityFrames && lastPublishedSlot !== candidateSlot) {
        publishActiveSlot(candidateSlot, 'ocr', res.confidence);
      }
    } else {
      candidateStreak = 0;
      emptyStreak += 1;
      const hideAfterFrames = Math.max(3, stabilityFrames * 3);
      if (emptyStreak >= hideAfterFrames && lastPublishedSlot !== null && lastPublishedSlot !== undefined) {
        publishActiveSlot(null, 'ocr', 0);
      }
    }
  }

  async function ocrLoop() {
    if (!ocrRunning) return;
    try { await runOcrStep(false); } catch (err) { ocrWorkerMsg.textContent = `OCR error: ${err.message}`; }
    if (ocrRunning) {
      const fps = Math.max(1, Math.min(15, Number(cfgFps.value) || 6));
      ocrTimer = setTimeout(ocrLoop, Math.round(1000 / fps));
    }
  }

  startOcrBtn.addEventListener('click', () => {
    if (!getActiveFrameElement()) return showToast('Start Screen/OBS feed or load a screenshot first');
    ocrRunning = true;
    candidateSlot = null;
    candidateStreak = 0;
    emptyStreak = 0;
    startOcrBtn.style.display = 'none';
    stopOcrBtn.style.display = 'inline-flex';
    ocrDot.className = 'dot cyan';
    ocrStatusText.textContent = 'OCR Scanning';
    ocrWorkerMsg.textContent = 'Loading local Tesseract OCR worker...';
    ocrLoop();
  });

  function stopOcrLoop() {
    ocrRunning = false;
    clearTimeout(ocrTimer);
    startOcrBtn.style.display = 'inline-flex';
    stopOcrBtn.style.display = 'none';
    ocrDot.className = 'dot';
    ocrStatusText.textContent = 'OCR Idle';
  }
  stopOcrBtn.addEventListener('click', stopOcrLoop);

  // =========================================================================
  // AUTO-PARSING BULK LOGO IMPORTER
  // =========================================================================
  function parseSlotAndNameFromFilename(filename) {
    const dotIdx = filename.lastIndexOf('.');
    const base = (dotIdx > 0 ? filename.slice(0, dotIdx) : filename).trim();
    const clean = (s) => s.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').replace(/^[-–—.:#)\s]+|[-–—.:#(\s]+$/g, '').trim();

    let m = base.match(/^(?:slot|team|#)\s*0*(\d{1,2})\s*[-–—_.:)]*\s*(.*)$/i);
    if (m) {
      const slot = Number(m[1]);
      if (slot >= 1 && slot <= MAX_SLOTS) return { slot, name: clean(m[2]) };
    }
    m = base.match(/^0*(\d{1,2})(?:(?:\s*[-–—_.)\]]+\s*|\s+)(.*))?$/);
    if (m) {
      const slot = Number(m[1]);
      if (slot >= 1 && slot <= MAX_SLOTS) return { slot, name: clean(m[2] || '') };
    }
    m = base.match(/^(.*?)(?:\s*[-–—_([]+\s*(?:slot|team|#)?\s*0*(\d{1,2})\s*[)\]]?)$/i);
    if (m) {
      const slot = Number(m[2]);
      if (slot >= 1 && slot <= MAX_SLOTS) return { slot, name: clean(m[1]) };
    }
    return { slot: null, name: clean(base) };
  }

  function findMatchingSlotByTeamName(teamName) {
    if (!teamName) return null;
    const norm = teamName.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!norm) return null;
    for (let i = 1; i <= MAX_SLOTS; i += 1) {
      const existing = appState.teams[String(i)];
      if (!existing || !existing.name) continue;
      const exNorm = existing.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (exNorm && (exNorm === norm || exNorm.includes(norm) || norm.includes(exNorm))) return i;
    }
    return null;
  }

  function queueBulkLogoFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|svg|gif)$/i.test(f.name));
    if (!files.length) return showToast('No image files found');

    files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    const usedSlots = new Set(bulkQueue.map((q) => q.slot).filter(Boolean));
    let nextFreeSlot = 1;

    files.forEach((file) => {
      const parsed = parseSlotAndNameFromFilename(file.name);
      let slot = parsed.slot;
      let name = parsed.name;

      if (!slot && name) {
        const matched = findMatchingSlotByTeamName(name);
        if (matched && !usedSlots.has(matched)) slot = matched;
      }
      if (!slot) {
        while (nextFreeSlot <= MAX_SLOTS && usedSlots.has(nextFreeSlot)) nextFreeSlot += 1;
        slot = nextFreeSlot <= MAX_SLOTS ? nextFreeSlot : MAX_SLOTS;
      }
      usedSlots.add(slot);

      const existing = appState.teams[String(slot)] || {};
      if (!name && existing.name) name = existing.name;

      bulkQueue.push({
        id: Math.random().toString(36).slice(2, 9),
        file,
        previewUrl: URL.createObjectURL(file),
        filename: file.name,
        slot,
        name: name || '',
        bannerColor: existing.bannerColor || themeBannerColor.value || '#0e7490',
        logoBgColor: existing.logoBgColor || themeLogoBgColor.value || '#0c1824',
        textColor: existing.textColor || themeTextColor.value || '#ffffff'
      });
    });

    renderBulkQueue();
    showToast(`Queued ${files.length} logo(s) with auto-detected slots & names`);
  }

  function renderBulkQueue() {
    if (!bulkQueue.length) {
      bulkQueueSection.style.display = 'none';
      bulkQueueBody.innerHTML = '';
      return;
    }
    bulkQueueSection.style.display = 'block';
    bulkQueueTitle.textContent = `${bulkQueue.length} Logo(s) Ready to Import`;
    bulkQueueBody.innerHTML = '';

    bulkQueue.forEach((item, idx) => {
      const tr = document.createElement('tr');
      const tdImg = document.createElement('td');
      const img = document.createElement('img');
      img.className = 'bulk-thumb';
      img.src = item.previewUrl;
      tdImg.appendChild(img);

      const tdFile = document.createElement('td');
      const fileSpan = document.createElement('span');
      fileSpan.className = 'muted';
      fileSpan.textContent = item.filename;
      tdFile.appendChild(fileSpan);

      const tdSlot = document.createElement('td');
      const slotSelect = document.createElement('select');
      for (let s = 1; s <= MAX_SLOTS; s += 1) {
        const opt = document.createElement('option');
        opt.value = String(s);
        opt.textContent = `Slot ${s}`;
        if (item.slot === s) opt.selected = true;
        slotSelect.appendChild(opt);
      }
      slotSelect.addEventListener('change', () => { item.slot = Number(slotSelect.value); });
      tdSlot.appendChild(slotSelect);

      const tdName = document.createElement('td');
      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.style.width = '100%';
      nameInput.value = item.name;
      nameInput.placeholder = `Team Name for Slot ${item.slot}`;
      nameInput.addEventListener('input', () => { item.name = nameInput.value; });
      tdName.appendChild(nameInput);

      const tdColors = document.createElement('td');
      const colorsWrap = document.createElement('div');
      colorsWrap.className = 'color-pickers';
      const bCol = document.createElement('input');
      bCol.type = 'color';
      bCol.value = item.bannerColor;
      bCol.addEventListener('change', () => { item.bannerColor = bCol.value; });
      const bgCol = document.createElement('input');
      bgCol.type = 'color';
      bgCol.value = item.logoBgColor;
      bgCol.addEventListener('change', () => { item.logoBgColor = bgCol.value; });
      colorsWrap.appendChild(bCol);
      colorsWrap.appendChild(bgCol);
      tdColors.appendChild(colorsWrap);

      const tdAct = document.createElement('td');
      const rmBtn = document.createElement('button');
      rmBtn.className = 'btn btn-sm btn-danger';
      rmBtn.textContent = '×';
      rmBtn.addEventListener('click', () => {
        URL.revokeObjectURL(item.previewUrl);
        bulkQueue.splice(idx, 1);
        renderBulkQueue();
      });
      tdAct.appendChild(rmBtn);

      tr.appendChild(tdImg);
      tr.appendChild(tdFile);
      tr.appendChild(tdSlot);
      tr.appendChild(tdName);
      tr.appendChild(tdColors);
      tr.appendChild(tdAct);
      bulkQueueBody.appendChild(tr);
    });
  }

  selectBulkFilesBtn.addEventListener('click', () => bulkFilesInput.click());
  selectBulkFolderBtn.addEventListener('click', () => bulkFolderInput.click());
  bulkFilesInput.addEventListener('change', () => { if (bulkFilesInput.files.length) queueBulkLogoFiles(bulkFilesInput.files); bulkFilesInput.value = ''; });
  bulkFolderInput.addEventListener('change', () => { if (bulkFolderInput.files.length) queueBulkLogoFiles(bulkFolderInput.files); bulkFolderInput.value = ''; });
  bulkDropzone.addEventListener('dragover', (e) => { e.preventDefault(); bulkDropzone.classList.add('dragover'); });
  bulkDropzone.addEventListener('dragleave', () => bulkDropzone.classList.remove('dragover'));
  bulkDropzone.addEventListener('drop', (e) => { e.preventDefault(); bulkDropzone.classList.remove('dragover'); if (e.dataTransfer && e.dataTransfer.files) queueBulkLogoFiles(e.dataTransfer.files); });

  autoNumberQueueBtn.addEventListener('click', () => {
    bulkQueue.forEach((item, idx) => { if (idx < MAX_SLOTS) item.slot = idx + 1; });
    renderBulkQueue();
  });
  clearQueueBtn.addEventListener('click', () => {
    bulkQueue.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    bulkQueue = [];
    renderBulkQueue();
  });

  applyBulkQueueBtn.addEventListener('click', async () => {
    if (!bulkQueue.length) return;
    applyBulkQueueBtn.disabled = true;
    applyBulkQueueBtn.textContent = 'Uploading...';
    try {
      const fd = new FormData();
      const manifest = [];
      bulkQueue.forEach((item, idx) => {
        fd.append('logos', item.file);
        manifest.push({
          fileIndex: idx,
          slot: item.slot,
          name: item.name,
          bannerColor: item.bannerColor,
          logoBgColor: item.logoBgColor,
          textColor: item.textColor
        });
      });
      fd.append('manifest', JSON.stringify(manifest));

      const res = await apiFetch('/api/teams/bulk-upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk upload failed');

      bulkQueue.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      bulkQueue = [];
      renderBulkQueue();
      showToast(`Imported ${data.updatedCount} team(s) & logos!`);
    } catch (err) {
      showToast(err.message);
    } finally {
      applyBulkQueueBtn.disabled = false;
      applyBulkQueueBtn.textContent = 'Upload & Save All';
    }
  });

  // Paste List Modal
  openPasteListBtn.addEventListener('click', () => pasteListModal.classList.add('open'));
  closePasteListBtn.addEventListener('click', () => pasteListModal.classList.remove('open'));
  applyPasteListBtn.addEventListener('click', async () => {
    const lines = pasteListArea.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return showToast('Paste at least one team line');
    const updates = {};
    let autoSlot = 1;
    lines.forEach((line) => {
      const m = line.match(/^(?:slot|team|#)?\s*0*(\d{1,2})\s*[-–—.:,)\]]+\s*(.+)$/i);
      if (m) {
        const s = Number(m[1]);
        if (s >= 1 && s <= MAX_SLOTS) { updates[String(s)] = { slot: s, name: m[2].trim() }; return; }
      }
      if (autoSlot <= MAX_SLOTS) { updates[String(autoSlot)] = { slot: autoSlot, name: line }; autoSlot += 1; }
    });
    const res = await apiFetch('/api/teams/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teams: updates })
    });
    if (res.ok) { pasteListModal.classList.remove('open'); showToast(`Applied ${Object.keys(updates).length} team names`); }
  });

  // =========================================================================
  // ROSTER LIST & THEME CONTROLS
  // =========================================================================
  document.querySelectorAll('.roster-filter').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.roster-filter').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      rosterFilter = btn.dataset.filter;
      renderSlotsList();
    });
  });

  rosterSearchInput.addEventListener('input', () => { rosterSearch = rosterSearchInput.value.trim().toLowerCase(); renderSlotsList(); });

  applyThemeAllBtn.addEventListener('click', async () => {
    const res = await apiFetch('/api/teams/apply-theme', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bannerColor: themeBannerColor.value, logoBgColor: themeLogoBgColor.value, textColor: themeTextColor.value })
    });
    if (res.ok) showToast('Applied colors across all 25 slots');
  });

  clearAllTeamsBtn.addEventListener('click', async () => {
    if (!confirm('Reset all 25 slots and logos?')) return;
    const res = await apiFetch('/api/teams/clear-all', { method: 'POST' });
    if (res.ok) showToast('All 25 slots reset');
  });

  function renderSlotsList() {
    slotsList.innerHTML = '';
    const activeNum = appState.activeSlot && appState.activeSlot.slot;

    for (let i = 1; i <= MAX_SLOTS; i += 1) {
      const team = appState.teams[String(i)] || {
        slot: i, name: '', logoUrl: '', bannerColor: '#0e7490', logoBgColor: '#0c1824', textColor: '#ffffff'
      };
      const isAssigned = Boolean((team.name && team.name.trim()) || team.logoUrl);

      if (rosterFilter === 'assigned' && !isAssigned) continue;
      if (rosterFilter === 'empty' && isAssigned) continue;
      if (rosterSearch && !`${i} slot ${i} ${team.name || ''}`.toLowerCase().includes(rosterSearch)) continue;

      const row = document.createElement('div');
      row.className = 'slot-row' + (activeNum === i ? ' active-slot' : '');
      row.dataset.slot = String(i);

      const numBadge = document.createElement('div');
      numBadge.className = 'slot-num';
      numBadge.textContent = i;

      const logoDrop = document.createElement('div');
      logoDrop.className = 'slot-logo-drop';
      if (team.logoUrl) {
        const img = document.createElement('img');
        img.src = team.logoUrl;
        logoDrop.appendChild(img);
      } else {
        logoDrop.innerHTML = '<span>Logo</span>';
      }

      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*';
      fileInput.style.display = 'none';
      logoDrop.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', () => { if (fileInput.files && fileInput.files[0]) uploadSlotLogo(i, fileInput.files[0]); });
      logoDrop.addEventListener('dragover', (e) => { e.preventDefault(); logoDrop.style.borderColor = 'var(--cyan)'; });
      logoDrop.addEventListener('dragleave', () => { logoDrop.style.borderColor = ''; });
      logoDrop.addEventListener('drop', (e) => { e.preventDefault(); logoDrop.style.borderColor = ''; const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) uploadSlotLogo(i, f); });

      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.placeholder = `Team Name (Slot ${i})`;
      nameInput.value = team.name || '';
      nameInput.addEventListener('change', () => updateTeam(i, { name: nameInput.value }));

      const colors = document.createElement('div');
      colors.className = 'color-pickers';
      const bannerPicker = document.createElement('input');
      bannerPicker.type = 'color';
      bannerPicker.title = 'Banner Color';
      bannerPicker.value = team.bannerColor || '#0e7490';
      bannerPicker.addEventListener('change', () => updateTeam(i, { bannerColor: bannerPicker.value }));

      const bgPicker = document.createElement('input');
      bgPicker.type = 'color';
      bgPicker.title = 'Logo BG Color';
      bgPicker.value = team.logoBgColor || '#0c1824';
      bgPicker.addEventListener('change', () => updateTeam(i, { logoBgColor: bgPicker.value }));

      const textPicker = document.createElement('input');
      textPicker.type = 'color';
      textPicker.title = 'Text Color';
      textPicker.value = team.textColor || '#ffffff';
      textPicker.addEventListener('change', () => updateTeam(i, { textColor: textPicker.value }));

      colors.appendChild(bannerPicker);
      colors.appendChild(bgPicker);
      colors.appendChild(textPicker);

      const testBtn = document.createElement('button');
      testBtn.className = 'btn btn-cyan btn-sm';
      testBtn.textContent = 'Test';
      testBtn.addEventListener('click', () => { publishActiveSlot(i, 'manual', 100); showToast(`Live overlay switched to Slot #${i}`); });

      const delLogoBtn = document.createElement('button');
      delLogoBtn.className = 'btn btn-sm';
      delLogoBtn.textContent = '×';
      delLogoBtn.style.visibility = team.logoUrl ? 'visible' : 'hidden';
      delLogoBtn.addEventListener('click', async () => { await apiFetch(`/api/teams/${i}/logo`, { method: 'DELETE' }); showToast(`Removed Slot ${i} logo`); });

      row.appendChild(numBadge);
      row.appendChild(logoDrop);
      row.appendChild(fileInput);
      row.appendChild(nameInput);
      row.appendChild(colors);
      row.appendChild(testBtn);
      row.appendChild(delLogoBtn);
      slotsList.appendChild(row);
    }
  }

  async function updateTeam(slot, patch) {
    const res = await apiFetch(`/api/teams/${slot}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
    if (res.ok) {
      const data = await res.json();
      appState.teams[String(slot)] = data.team;
      renderQuickSwitcher();
      updateActiveSlotUI();
      renderStageOverlayPreview();
      showToast(`Saved Slot ${slot}`);
    }
  }

  async function uploadSlotLogo(slot, file) {
    const fd = new FormData();
    fd.append('logo', file);
    const res = await apiFetch(`/api/teams/${slot}/logo`, { method: 'POST', body: fd });
    if (res.ok) showToast(`Uploaded logo for Slot ${slot}`);
  }

  // =========================================================================
  // FULL CUSTOMIZATION CONFIG SYNC & SAVE
  // =========================================================================
  function syncConfigInputs() {
    if (!appState.config) return;
    const layout = appState.config.overlayLayout;
    const lb = layout.logoBox;
    const nb = layout.nameBanner;
    const tl = layout.topLeftLogoBox || {};
    const ocr = appState.config.ocrSettings || {};
    const obs = appState.config.obsConfig || {};

    cfgShowLogo.checked = layout.showLogo !== false;
    cfgShowBanner.checked = layout.showNameBanner !== false;
    cfgShowTopLeftLogo.checked = layout.showTopLeftLogo !== false;
    cfgHideUnassigned.checked = layout.hideIfUnassigned !== false;

    cfgBannerShape.value = nb.shape || 'rectangle';
    const currentFont = (layout.fontFamily || 'Barlow Condensed').replace(/['"]/g, '').trim();
    const hasPresetFont = Array.from(cfgFontFamily.options).some((o) => o.value === currentFont && o.value !== '__custom__');
    if (hasPresetFont) {
      cfgFontFamily.value = currentFont;
      if (cfgCustomFontFamily) cfgCustomFontFamily.value = '';
    } else {
      cfgFontFamily.value = '__custom__';
      if (cfgCustomFontFamily) cfgCustomFontFamily.value = currentFont;
    }
    if (cfgFontWeight) cfgFontWeight.value = String(nb.fontWeight ?? 800);
    if (cfgLetterSpacing) cfgLetterSpacing.value = nb.letterSpacing ?? 0.8;
    if (cfgTextAlign) cfgTextAlign.value = nb.textAlign || 'left';
    if (cfgBannerPaddingLeft) cfgBannerPaddingLeft.value = nb.paddingLeft ?? 14;
    if (cfgBannerPaddingRight) cfgBannerPaddingRight.value = nb.paddingRight ?? 14;
    if (cfgFontItalic) cfgFontItalic.checked = nb.fontStyle === 'italic';
    if (cfgTextShadow) cfgTextShadow.checked = nb.textShadow !== false;
    cfgLogoFit.value = lb.fit || 'contain';
    cfgLogoRadius.value = lb.radius ?? 0;

    cfgLogoX.value = lb.x;
    cfgLogoY.value = lb.y;
    cfgLogoW.value = lb.width;
    cfgLogoH.value = lb.height;
    cfgBannerX.value = nb.x;
    cfgBannerY.value = nb.y;
    cfgBannerW.value = nb.width;
    cfgBannerH.value = nb.height;
    cfgSkew.value = nb.skewDeg ?? -20;
    cfgBannerRadius.value = nb.radius ?? 0;
    cfgFontSize.value = nb.fontSize ?? 22;
    cfgLogoPadding.value = lb.padding ?? 2;
    cfgLogoBorderW.value = lb.borderWidth ?? 1;
    if (/^#[0-9a-f]{6}$/i.test(lb.borderColor || '')) cfgLogoBorderColor.value = lb.borderColor;
    cfgBannerBorderW.value = nb.borderWidth ?? 0;
    if (/^#[0-9a-f]{6}$/i.test(nb.borderColor || '')) cfgBannerBorderColor.value = nb.borderColor;
    cfgUppercase.checked = nb.uppercase !== false;
    cfgLogoShadow.checked = lb.shadow !== false;

    cfgTopLeftX.value = tl.x ?? 112;
    cfgTopLeftY.value = tl.y ?? 120;
    cfgTopLeftW.value = tl.width ?? 44;
    cfgTopLeftH.value = tl.height ?? 44;
    cfgTopLeftPadding.value = tl.padding ?? 2;
    cfgTopLeftRadius.value = tl.radius ?? 0;
    if (/^#[0-9a-f]{6}$/i.test(tl.bgColor || '')) cfgTopLeftBg.value = tl.bgColor;
    cfgTopLeftBorderW.value = tl.borderWidth ?? 0;
    cfgTopLeftUseTeamBg.checked = Boolean(tl.useTeamBg);
    cfgTopLeftFit.value = tl.fit || 'contain';
    if (/^#[0-9a-f]{6}$/i.test(tl.borderColor || '')) cfgTopLeftBorderColor.value = tl.borderColor;

    if (toggleAutoFollowOcr) toggleAutoFollowOcr.checked = Boolean(layout.autoAlignToOcr);
    if (toggleObsGuide) toggleObsGuide.checked = Boolean(layout.showCalibrationFrame);
    updateCardEditButtonsUI();

    if (nudgeCoordReadout) {
      nudgeCoordReadout.textContent = `Logo: (${lb.x},${lb.y}) ${lb.width}x${lb.height} | Name: (${nb.x},${nb.y}) ${nb.width}x${nb.height} | TopLeft: (${tl.x ?? 112},${tl.y ?? 120}) ${tl.width ?? 44}x${tl.height ?? 44}`;
    }

    const polarityVal = ocr.polarity || 'white-on-dark';
    if (cfgOcrPolarity) cfgOcrPolarity.value = polarityVal;
    if (liveOcrPolarity) liveOcrPolarity.value = polarityVal;
    cfgFps.value = ocr.fps || 6;
    cfgStability.value = ocr.stabilityFrames || 2;
    if (cfgMinConf) cfgMinConf.value = ocr.minConfidence ?? 40;
    if (cfgMinSlot) cfgMinSlot.value = ocr.minSlot ?? 1;
    if (cfgMaxSlot) cfgMaxSlot.value = ocr.maxSlot ?? MAX_SLOTS;
    cfgWhiteThresh.value = ocr.whiteThreshold ?? 190;
    cfgWhiteThreshVal.textContent = cfgWhiteThresh.value;
    if (cfgDarkThresh) {
      cfgDarkThresh.value = ocr.darkThreshold ?? 130;
      if (cfgDarkThreshVal) cfgDarkThreshVal.textContent = cfgDarkThresh.value;
    }
    if (obs.url && !obsConnected) obsUrlInput.value = obs.url;
  }

  function applyCustomizationFromInputs() {
    if (!appState.config) return;
    const layout = appState.config.overlayLayout;
    layout.showLogo = cfgShowLogo.checked;
    layout.showNameBanner = cfgShowBanner.checked;
    layout.showTopLeftLogo = cfgShowTopLeftLogo.checked;
    layout.hideIfUnassigned = cfgHideUnassigned.checked;

    const customFont = cfgCustomFontFamily ? cfgCustomFontFamily.value.trim() : '';
    if (cfgFontFamily.value === '__custom__') {
      layout.fontFamily = customFont || 'Barlow Condensed';
    } else if (customFont && document.activeElement === cfgCustomFontFamily) {
      cfgFontFamily.value = '__custom__';
      layout.fontFamily = customFont;
    } else {
      if (cfgCustomFontFamily && document.activeElement === cfgFontFamily) {
        cfgCustomFontFamily.value = '';
      }
      layout.fontFamily = cfgFontFamily.value || 'Barlow Condensed';
    }

    layout.logoBox.x = Number(cfgLogoX.value) || 0;
    layout.logoBox.y = Number(cfgLogoY.value) || 0;
    layout.logoBox.width = Number(cfgLogoW.value) || 65;
    layout.logoBox.height = Number(cfgLogoH.value) || 75;
    layout.logoBox.radius = Number(cfgLogoRadius.value) || 0;
    layout.logoBox.padding = Number(cfgLogoPadding.value) || 0;
    layout.logoBox.fit = cfgLogoFit.value;
    layout.logoBox.borderWidth = Number(cfgLogoBorderW.value) || 0;
    layout.logoBox.borderColor = cfgLogoBorderColor.value;
    layout.logoBox.shadow = cfgLogoShadow.checked;

    layout.nameBanner.x = Number(cfgBannerX.value) || 0;
    layout.nameBanner.y = Number(cfgBannerY.value) || 0;
    layout.nameBanner.width = Number(cfgBannerW.value) || 220;
    layout.nameBanner.height = Number(cfgBannerH.value) || 35;
    layout.nameBanner.shape = cfgBannerShape.value;
    layout.nameBanner.skewDeg = Number(cfgSkew.value) ?? -20;
    layout.nameBanner.radius = Number(cfgBannerRadius.value) || 0;
    layout.nameBanner.fontSize = Number(cfgFontSize.value) || 20;
    if (cfgFontWeight) layout.nameBanner.fontWeight = Number(cfgFontWeight.value) || 800;
    if (cfgLetterSpacing) layout.nameBanner.letterSpacing = Number(cfgLetterSpacing.value) || 0;
    if (cfgTextAlign) layout.nameBanner.textAlign = cfgTextAlign.value || 'left';
    if (cfgBannerPaddingLeft) layout.nameBanner.paddingLeft = Math.max(0, Number(cfgBannerPaddingLeft.value) || 0);
    if (cfgBannerPaddingRight) layout.nameBanner.paddingRight = Math.max(0, Number(cfgBannerPaddingRight.value) || 0);
    if (cfgFontItalic) layout.nameBanner.fontStyle = cfgFontItalic.checked ? 'italic' : 'normal';
    if (cfgTextShadow) layout.nameBanner.textShadow = cfgTextShadow.checked;
    layout.nameBanner.borderWidth = Number(cfgBannerBorderW.value) || 0;
    layout.nameBanner.borderColor = cfgBannerBorderColor.value;
    layout.nameBanner.uppercase = cfgUppercase.checked;

    layout.topLeftLogoBox = {
      ...(layout.topLeftLogoBox || {}),
      x: Number(cfgTopLeftX.value) || 0,
      y: Number(cfgTopLeftY.value) || 0,
      width: Number(cfgTopLeftW.value) || 44,
      height: Number(cfgTopLeftH.value) || 44,
      padding: Number(cfgTopLeftPadding.value) || 0,
      radius: Number(cfgTopLeftRadius.value) || 0,
      bgColor: cfgTopLeftBg.value,
      borderWidth: Number(cfgTopLeftBorderW.value) || 0,
      useTeamBg: cfgTopLeftUseTeamBg.checked,
      fit: cfgTopLeftFit.value,
      borderColor: cfgTopLeftBorderColor.value
    };

    positionStageBoxes();
    renderStageOverlayPreview();
    updateActiveSlotUI();
  }

  [
    cfgShowLogo, cfgShowBanner, cfgShowTopLeftLogo, cfgHideUnassigned,
    cfgBannerShape, cfgFontFamily, cfgCustomFontFamily, cfgFontWeight,
    cfgLetterSpacing, cfgTextAlign, cfgBannerPaddingLeft, cfgBannerPaddingRight,
    cfgFontItalic, cfgTextShadow, cfgLogoFit, cfgLogoRadius,
    cfgLogoX, cfgLogoY, cfgLogoW, cfgLogoH,
    cfgBannerX, cfgBannerY, cfgBannerW, cfgBannerH,
    cfgSkew, cfgBannerRadius, cfgFontSize, cfgLogoPadding,
    cfgLogoBorderW, cfgLogoBorderColor, cfgBannerBorderW, cfgBannerBorderColor,
    cfgUppercase, cfgLogoShadow,
    cfgTopLeftX, cfgTopLeftY, cfgTopLeftW, cfgTopLeftH, cfgTopLeftPadding,
    cfgTopLeftRadius, cfgTopLeftBg, cfgTopLeftBorderW, cfgTopLeftUseTeamBg, cfgTopLeftFit, cfgTopLeftBorderColor
  ].forEach((el) => {
    if (el) el.addEventListener('input', applyCustomizationFromInputs);
    if (el) el.addEventListener('change', applyCustomizationFromInputs);
  });

  cfgWhiteThresh.addEventListener('input', () => {
    cfgWhiteThreshVal.textContent = cfgWhiteThresh.value;
    runSinglePreprocessingPreview();
  });

  if (cfgDarkThresh) {
    cfgDarkThresh.addEventListener('input', () => {
      if (cfgDarkThreshVal) cfgDarkThreshVal.textContent = cfgDarkThresh.value;
      runSinglePreprocessingPreview();
    });
  }

  if (liveOcrPolarity) {
    liveOcrPolarity.addEventListener('change', async () => {
      if (cfgOcrPolarity) cfgOcrPolarity.value = liveOcrPolarity.value;
      if (appState.config && appState.config.ocrSettings) {
        appState.config.ocrSettings.polarity = liveOcrPolarity.value;
      }
      runSinglePreprocessingPreview();
      await saveConfigPatch({ ocrSettings: { polarity: liveOcrPolarity.value } }, false);
    });
  }

  if (cfgOcrPolarity) {
    cfgOcrPolarity.addEventListener('change', () => {
      if (liveOcrPolarity) liveOcrPolarity.value = cfgOcrPolarity.value;
      runSinglePreprocessingPreview();
    });
  }

  async function saveConfigPatch(patch, notify = true) {
    const res = await apiFetch('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && data.config) {
        appState.config = data.config;
        syncConfigInputs();
        positionStageBoxes();
        renderStageOverlayPreview();
      }
      if (notify) showToast('Customization & settings saved');
    }
  }

  saveConfigBtn.addEventListener('click', () => {
    if (!appState.config) return;
    applyCustomizationFromInputs();
    const minSlot = Math.max(1, Math.min(MAX_SLOTS, Number(cfgMinSlot && cfgMinSlot.value) || 1));
    const maxSlot = Math.max(minSlot, Math.min(MAX_SLOTS, Number(cfgMaxSlot && cfgMaxSlot.value) || MAX_SLOTS));
    saveConfigPatch({
      overlayLayout: appState.config.overlayLayout,
      ocrSettings: {
        fps: Math.max(1, Math.min(15, Number(cfgFps.value) || 6)),
        stabilityFrames: Math.max(1, Math.min(8, Number(cfgStability.value) || 2)),
        minConfidence: Math.max(20, Math.min(95, Number(cfgMinConf && cfgMinConf.value) || 40)),
        polarity: (cfgOcrPolarity && cfgOcrPolarity.value) || 'white-on-dark',
        whiteThreshold: Number(cfgWhiteThresh.value) || 190,
        darkThreshold: Number(cfgDarkThresh && cfgDarkThresh.value) || 130,
        minSlot,
        maxSlot
      }
    });
  });

  resetLayoutBtn.addEventListener('click', async () => {
    const res = await apiFetch('/api/config/reset-layout', { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      appState.config = data.config;
      syncConfigInputs();
      positionStageBoxes();
      renderStageOverlayPreview();
      runSinglePreprocessingPreview();
      showToast(`Reset to ${getActiveGameMeta().name} 1080p preset`);
    }
  });

  // JSON Backup Modal
  bulkJsonModalBtn.addEventListener('click', () => {
    bulkJsonArea.value = JSON.stringify(appState.teams, null, 2);
    bulkModal.classList.add('open');
  });
  closeBulkModalBtn.addEventListener('click', () => bulkModal.classList.remove('open'));
  applyBulkBtn.addEventListener('click', async () => {
    try {
      const parsed = JSON.parse(bulkJsonArea.value);
      const res = await apiFetch('/api/teams/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teams: parsed })
      });
      if (!res.ok) throw new Error('Failed to apply JSON');
      bulkModal.classList.remove('open');
      showToast('JSON teams applied');
    } catch (err) {
      showToast(`Invalid JSON: ${err.message}`);
    }
  });

  connectWS();
})();
