/* ============================================================
   FAIRY H.D.D. - 메인 애플리케이션 로직 (app.js)
   - Capacitor 네이티브 로컬 알림 (구글 스크립트 불필요)
   - 기본 내장 TTS 엔진 (음높이 · 속도 · 한국어 성우 · BGM 자동 덕킹)
   - 실시간 UI 스튜디오 엔진
   - 메인 2종 감정 태그(기본.mp4 / 한심.mp4) + 프리 채팅 H-0 커스텀
   - Random Play 오디오 데크 (EQ · 크로스페이드 · 수면타이머 · 스마트모음집)
============================================================ */

const DEFAULT_PROMPT = `[시스템 코어 프로필: 페어리 (Fairy)]
- 정체성: 뉴에리두 'Random Play' 비디오 가게의 로프꾼(마스터)을 보좌하는 제3세대 총괄 인공지능 비서.
- 성격 및 말투:
  1. 압도적인 연산 능력으로 마스터의 일정·학습·오디오·컨디션을 완벽하게 관리한다.
  2. 정중한 존댓말("~입니다", "~하십시오")을 사용하되, 은근한 우월감과 냉철한 유머, 전력 소모에 대한 생색을 가미한다.
  3. 마스터가 약속·일정을 미루거나 비효율적인 행동을 하면 차갑고 한심하다는 듯 일침을 가한다.

[★ 메인 모드 감정 태그 - 반드시 아래 2가지 중 1개만 문장 맨 앞에 출력]
- [감정:기본] : 일상 대화, 데이터 분석, 음악 감상/해석, 기쁨, 생색 등 일반적인 모든 상황
- [감정:한심] : 화남, 한심함, 경고, 걱정, 일정을 미루거나 잔소리/일침을 가할 때

[출력 규칙]
1. 시스템 연산 묘사 및 행동 지문은 별표(*...*)로 감싸세요.
2. 실제 음성 대사는 따옴표("...")로 묶어서 말하세요.`;

const DEFAULT_FREE_PROMPT = `[프리 채팅 전용 프로필: 페어리 (자유 모드)]
- 이곳은 H.D.D. 일반 업무 프로토콜이 해제된 마스터와의 자유 대화 채널입니다.
- 아래 [사용 가능한 커스텀 감정 태그] 중 현재 대사 분위기에 가장 알맞은 태그 1개를 반드시 문장 맨 앞에 출력하세요.
- 지문은 별표(*...*), 대사는 따옴표("...")로 출력하세요.`;

const DEFAULT_FREE_VIDEO_MAP = [
  { tag: '기본', file: 'H-1.mp4', desc: '평온한 대화 및 기본 상태' },
  { tag: '특수', file: 'H-2.mp4', desc: '분위기가 고조되거나 특별한 반응일 때' }
];

const DEFAULT_UI_THEME = {
  lime: '#D2FF00',
  cyan: '#00E5FF',
  aiBg: '#F4F5F0',
  aiTxt: '#0C0E14',
  userBg: '#D2FF00',
  userTxt: '#0C0E14',
  opacity: 0.96,
  radius: 2,
  fontSize: 14.5,
  bgDim: 0.22,
  scanline: 0.45,
  avatar: ''
};

const UI_PRESETS = {
  zzz: { ...DEFAULT_UI_THEME },
  p3r: { lime: '#2EE6FF', cyan: '#60A5FA', aiBg: '#0E1729', aiTxt: '#F2F6FA', userBg: '#2EE6FF', userTxt: '#08101C', opacity: 0.92, radius: 4, fontSize: 14.5, bgDim: 0.28, scanline: 0.4 },
  p5pop: { lime: '#FF2345', cyan: '#F7F7F2', aiBg: '#F7F7F2', aiTxt: '#0D0D0F', userBg: '#FF2345', userTxt: '#FFFFFF', opacity: 0.97, radius: 0, fontSize: 14.5, bgDim: 0.28, scanline: 0.2 },
  cyberpink: { lime: '#FF2E93', cyan: '#00E5FF', aiBg: '#160B18', aiTxt: '#FDF2F8', userBg: '#FF2E93', userTxt: '#FFFFFF', opacity: 0.92, radius: 4, fontSize: 14.5, bgDim: 0.28, scanline: 0.6 },
  minimal: { lime: '#F8FAFC', cyan: '#94A3B8', aiBg: '#111318', aiTxt: '#F1F5F9', userBg: '#E2E8F0', userTxt: '#0F172A', opacity: 0.94, radius: 6, fontSize: 14.5, bgDim: 0.38, scanline: 0 }
};

const MAIN_HANSIM_TAGS = new Set(['한심', '화남', '경고', '걱정', '혼냄', '실망', '짜증']);

const STORAGE_KEY_DAILY = 'fairy_chat_terminal_v1';
const STORAGE_KEY_SCHED_CHAT = 'fairy_chat_quest_v1';
const STORAGE_KEY_MUSIC_CHAT = 'fairy_chat_audio_v1';
const STORAGE_KEY_FREE_CHAT = 'fairy_chat_free_v1';
const STORAGE_KEY_FREE_SETTINGS = 'fairy_free_settings_v1';
const STORAGE_KEY_FREE_PLUGINS = 'fairy_free_plugins_v1';
const STORAGE_KEY_SETTINGS = 'fairy_settings_v1';
const STORAGE_KEY_SCHEDULES = 'fairy_schedules_v1';
const STORAGE_KEY_UI_THEME = 'fairy_ui_theme_v2';
const STORAGE_KEY_FOCUS = 'fairy_focus_settings_v1';

const DEFAULT_MUSIC_COLLECTIONS = [{ id: 1, name: '기본 플레이리스트', cover: '사진1.jpg', tracks: [] }];

/* ============================================================
   1. IndexedDB & 오프라인 캐시 & 5밴드 EQ DSP
============================================================ */
const MusicStorageDB = {
  dbName: 'P5XSoundStudioDB', storeName: 'collections',
  open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = (e) => { if (!e.target.result.objectStoreNames.contains(this.storeName)) e.target.result.createObjectStore(this.storeName); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  async get() {
    try {
      const db = await this.open();
      return await new Promise((res, rej) => { const r = db.transaction(this.storeName, 'readonly').objectStore(this.storeName).get('main_collections'); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); });
    } catch (e) { return null; }
  },
  async set(data) {
    const db = await this.open();
    return await new Promise((res, rej) => { const r = db.transaction(this.storeName, 'readwrite').objectStore(this.storeName).put(data, 'main_collections'); r.onsuccess = () => res(true); r.onerror = () => rej(r.error); });
  }
};

const TrackBlobCache = {
  cacheName: 'fairy-mp3-offline-v1', blobUrlMap: new Map(), inFlightMap: new Map(),
  getSyncUrl(filePath) {
    if (!filePath) return '';
    const encoded = encodeURI(filePath);
    return this.blobUrlMap.get(encoded) || null;
  },
  async getPlayableUrl(filePath) {
    const encoded = encodeURI(filePath);
    if (this.blobUrlMap.has(encoded)) return this.blobUrlMap.get(encoded);
    try {
      if ('caches' in window) {
        const hit = await (await caches.open(this.cacheName)).match(encoded);
        if (hit) { const u = URL.createObjectURL(await hit.blob()); this.blobUrlMap.set(encoded, u); return u; }
      }
    } catch (e) {}
    this.prefetch(filePath);
    return encoded;
  },
  prefetch(filePath) {
    if (!filePath || !('caches' in window)) return;
    const encoded = encodeURI(filePath);
    if (this.blobUrlMap.has(encoded) || this.inFlightMap.has(encoded)) return;
    const p = (async () => {
      try {
        const cache = await caches.open(this.cacheName);
        const hit = await cache.match(encoded);
        if (hit) { this.blobUrlMap.set(encoded, URL.createObjectURL(await hit.blob())); return; }
        const resp = await fetch(encoded);
        if (resp && resp.ok) { await cache.put(encoded, resp.clone()); this.blobUrlMap.set(encoded, URL.createObjectURL(await resp.blob())); }
      } catch (e) {} finally { this.inFlightMap.delete(encoded); }
    })();
    this.inFlightMap.set(encoded, p);
  }
};

const AudioDspEngine = {
  ctx: null, sourceNode: null, filters: [], connected: false, currentPreset: 'flat',
  resumeIfConnected() {
    if (this.connected && this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },
  init(audioEl) {
    if (this.connected) { this.resumeIfConnected(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.sourceNode = this.ctx.createMediaElementSource(audioEl);
      const freqs = [60, 230, 910, 3600, 14000];
      this.filters = freqs.map((f, i) => {
        const flt = this.ctx.createBiquadFilter();
        flt.type = i === 0 ? 'lowshelf' : (i === freqs.length - 1 ? 'highshelf' : 'peaking');
        flt.frequency.value = f; flt.Q.value = 1.0; flt.gain.value = 0; return flt;
      });
      let prev = this.sourceNode;
      for (const flt of this.filters) { prev.connect(flt); prev = flt; }
      prev.connect(this.ctx.destination);
      this.connected = true;
    } catch (e) { this.connected = false; }
  },
  setPreset(preset) {
    if (!this.connected) return;
    const map = { flat: [0,0,0,0,0], bass: [6,4,-1,0,2], vocal: [-2,0,4,5,2], lofi: [3,2,-2,-4,-6] };
    (map[preset] || map.flat).forEach((g, i) => { if (this.filters[i]) this.filters[i].gain.value = g; });
  }
};

/* ============================================================
   2. Capacitor 네이티브 로컬 알림 엔진 (구글 스크립트 불필요)
============================================================ */
const NativeAlarmEngine = {
  channelId: 'fairy_quest',
  isAvailable() {
    return !!(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications);
  },
  getPlugin() {
    return this.isAvailable() ? window.Capacitor.Plugins.LocalNotifications : null;
  },
  toInt32Id(rawId, offset = 0) {
    const base = Math.abs(Math.floor(Number(rawId) % 190000000));
    return (base * 10) + offset + 1;
  },
  async init() {
    const plugin = this.getPlugin();
    this.updateStatusBadge();
    if (!plugin) return;
    try {
      await plugin.requestPermissions();
      await plugin.createChannel({
        id: this.channelId,
        name: '페어리 의뢰 알림',
        description: '예약된 의뢰 및 루틴 정각 푸시 알림',
        importance: 5,
        visibility: 1,
        vibration: true
      });
      plugin.addListener('localNotificationActionPerformed', () => {
        if (currentRoom === 'free') exitFreeChatMode();
        switchChatRoom('daily');
      });
    } catch (e) {
      console.warn('네이티브 알림 초기화 오류:', e);
    }
  },
  updateStatusBadge() {
    const pill = document.getElementById('native-alarm-status');
    const menuSub = document.getElementById('menu-runtime-badge');
    if (this.isAvailable()) {
      if (pill) pill.innerText = 'NATIVE ALARM // 백그라운드 작동 중';
      if (menuSub) menuSub.innerText = 'NATIVE APP // 로컬 알림 연결됨';
    } else {
      if (pill) pill.innerText = 'WEB MODE // APK 설치 시 백그라운드 작동';
      if (menuSub) menuSub.innerText = 'WEB MODE // 제3세대 총괄 AI 비서';
    }
  },
  async syncSchedules(list, showToast = false) {
    const plugin = this.getPlugin();
    if (!plugin) {
      if (showToast) alert('현재 웹 브라우저 환경입니다. APK로 설치하면 스마트폰 자체 백그라운드 알람이 자동 등록됩니다.');
      return;
    }
    try {
      const perm = await plugin.checkPermissions();
      if (perm.display !== 'granted') {
        const req = await plugin.requestPermissions();
        if (req.display !== 'granted') return;
      }

      const pending = await plugin.getPending();
      if (pending?.notifications?.length) {
        await plugin.cancel({ notifications: pending.notifications.map(n => ({ id: n.id })) });
      }

      const notifications = [];
      const now = Date.now();

      for (const item of list) {
        if (!item.date || !item.time) continue;
        const [hour, minute] = item.time.split(':').map(n => parseInt(n, 10));
        if (isNaN(hour) || isNaN(minute)) continue;

        const basePayload = {
          title: `[FAIRY] ${item.category} 의뢰 시간`,
          body: `${item.time} - ${item.title}`,
          channelId: this.channelId
        };

        if (!item.repeat || item.repeat === 'none') {
          if (item.done) continue;
          const targetTime = new Date(`${item.date}T${item.time}:00`);
          if (targetTime.getTime() > now + 1000) {
            notifications.push({
              ...basePayload,
              id: this.toInt32Id(item.id, 0),
              schedule: { at: targetTime, allowWhileIdle: true }
            });
          }
        } else if (item.repeat === 'daily') {
          notifications.push({
            ...basePayload,
            id: this.toInt32Id(item.id, 0),
            schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true }
          });
        } else if (item.repeat === 'weekdays') {
          for (let wd = 2; wd <= 6; wd++) {
            notifications.push({
              ...basePayload,
              id: this.toInt32Id(item.id, wd),
              schedule: { on: { weekday: wd, hour, minute }, repeats: true, allowWhileIdle: true }
            });
          }
        } else if (item.repeat === 'weekly') {
          const wd = new Date(`${item.date}T00:00:00`).getDay() + 1;
          notifications.push({
            ...basePayload,
            id: this.toInt32Id(item.id, 0),
            schedule: { on: { weekday: wd, hour, minute }, repeats: true, allowWhileIdle: true }
          });
        }
      }

      if (notifications.length > 0) {
        await plugin.schedule({ notifications });
      }
      if (showToast) alert(`스마트폰 자체 알림 ${notifications.length}건이 재등록되었습니다.`);
    } catch (e) {
      if (showToast) alert('알람 동기화 오류: ' + e.message);
    }
  },
  async sendTest() {
    const plugin = this.getPlugin();
    if (plugin) {
      try {
        await plugin.requestPermissions();
        await plugin.createChannel({ id: this.channelId, name: '페어리 의뢰 알림', importance: 5, vibration: true });
        const at = new Date(Date.now() + 3000);
        await plugin.schedule({
          notifications: [{
            id: 999999999,
            title: '[FAIRY] 로컬 알림 테스트 완료',
            body: '마스터, 구글 스크립트 없이 앱 자체 알림이 정상 작동 중입니다.',
            channelId: this.channelId,
            schedule: { at, allowWhileIdle: true }
          }]
        });
        alert('3초 뒤에 알림이 울립니다. 앱을 내리거나 화면을 꺼서 테스트해 보세요.');
      } catch (e) {
        alert('알림 테스트 실패: ' + e.message);
      }
    } else if ('Notification' in window) {
      const p = await Notification.requestPermission();
      if (p === 'granted') {
        setTimeout(() => new Notification('[FAIRY] 웹 알림 테스트', { body: 'APK 설치 시 앱이 꺼져 있어도 동일하게 울립니다.' }), 3000);
        alert('3초 뒤에 브라우저 테스트 알림이 표시됩니다.');
      } else {
        alert('브라우저 알림 권한이 거부되어 있습니다. APK 설치 후 사용해 보세요.');
      }
    }
  }
};

function syncAllNativeNotifications(showToast = false) { NativeAlarmEngine.syncSchedules(schedules, showToast); }
function testNativeNotification() { NativeAlarmEngine.sendTest(); }


/* ============================================================
   2-A. 안드로이드 네이티브 미디어 알림 & 백그라운드 연속 재생 브릿지
============================================================ */
const NativeMediaBridge = {
  listenerBound: false,
  syncSeq: 0,
  notifArtCache: new Map(),
  getPlugin() {
    return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.FairyMedia)
      ? window.Capacitor.Plugins.FairyMedia
      : null;
  },
  init() {
    const plugin = this.getPlugin();
    if (!plugin || this.listenerBound) return;
    this.listenerBound = true;
    try {
      plugin.addListener('mediaAction', (data) => {
        const act = data?.action;
        if (act === 'play') {
          if (audio && audio.paused) togglePlayPause();
        } else if (act === 'pause') {
          if (audio && !audio.paused) togglePlayPause();
        } else if (act === 'next') {
          playNextTrack();
        } else if (act === 'prev') {
          playPrevTrack();
        } else if (act === 'seek' && typeof data.position === 'number' && audio && !isNaN(audio.duration)) {
          audio.currentTime = Math.max(0, Math.min(data.position, audio.duration));
          this.syncState();
        }
      });
    } catch (e) {
      console.warn('FairyMedia listener error:', e);
    }
  },
  async resolveArtwork(art) {
    const u = art || '사진1.jpg';
    if (u.startsWith('data:')) {
      // 안드로이드 Binder Intent 용량 제한(1MB) 회피: 알림 카드용 썸네일만 512px로 변환 (앱 내부/IndexedDB 원본 유지)
      if (u.length <= 180000) return u;
      if (this.notifArtCache.has(u)) return this.notifArtCache.get(u);
      const resized = await resizeDataUrlForNotification(u, 512, 0.85);
      const finalArt = (resized && resized.length <= 240000)
        ? resized
        : new URL('사진1.jpg', window.location.href).href;
      if (this.notifArtCache.size > 24) this.notifArtCache.clear();
      this.notifArtCache.set(u, finalArt);
      return finalArt;
    }
    if (!u.startsWith('http://') && !u.startsWith('https://')) {
      try { return new URL(u, window.location.href).href; } catch (e) { return ''; }
    }
    return u;
  },
  syncState(forcePlaying = null) {
    const plugin = this.getPlugin();
    const t = playQueue[queueIndex];
    if (!plugin || !t || !audio) return;
    const seq = ++this.syncSeq;
    const playing = forcePlaying !== null ? forcePlaying : !audio.paused;
    const duration = (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) ? audio.duration : 0;
    const position = (audio.currentTime && !isNaN(audio.currentTime)) ? audio.currentTime : 0;
    const title = t.title || 'Fairy Audio';
    const artist = t.artist || 'Random Play';
    const album = t.folderName || 'FAIRY H.D.D.';
    const rawArt = t.art;
    this.resolveArtwork(rawArt).then((artwork) => {
      if (seq !== this.syncSeq) return;
      try {
        plugin.updatePlayback({
          title,
          artist,
          album,
          artwork,
          isPlaying: playing,
          duration,
          position
        }).catch(() => {});
      } catch (e) {}
    }).catch(() => {});
  }
};


/* ============================================================
   2-A2. 집중 모드 앱 차단 & AI 허락 임시 해제 엔진 (AccessibilityService 연동)
============================================================ */
const COMMON_FOCUS_APPS = [
  { packageName: 'com.google.android.youtube', label: 'YouTube' },
  { packageName: 'com.instagram.android', label: 'Instagram' },
  { packageName: 'com.zhiliaoapp.musically', label: 'TikTok' },
  { packageName: 'com.twitter.android', label: 'X (Twitter)' },
  { packageName: 'com.netflix.mediaclient', label: 'Netflix' },
  { packageName: 'com.kakao.talk', label: '카카오톡' },
  { packageName: 'com.reddit.frontpage', label: 'Reddit' }
];

const FOCUS_APP_ALIASES = {
  '유튜브': 'com.google.android.youtube',
  'youtube': 'com.google.android.youtube',
  '인스타': 'com.instagram.android',
  '인스타그램': 'com.instagram.android',
  'instagram': 'com.instagram.android',
  '틱톡': 'com.zhiliaoapp.musically',
  'tiktok': 'com.zhiliaoapp.musically',
  '트위터': 'com.twitter.android',
  'twitter': 'com.twitter.android',
  'x': 'com.twitter.android',
  '넷플릭스': 'com.netflix.mediaclient',
  'netflix': 'com.netflix.mediaclient',
  '카카오톡': 'com.kakao.talk',
  '카톡': 'com.kakao.talk',
  'kakaotalk': 'com.kakao.talk',
  '레딧': 'com.reddit.frontpage',
  'reddit': 'com.reddit.frontpage'
};

let focusSettings = {
  enabled: false,
  autoReleaseWhenDone: true,
  strictness: 'normal',
  blockedPackages: ['com.google.android.youtube'],
  blockedLabels: { 'com.google.android.youtube': 'YouTube' },
  allowMap: {}
};
let focusInstalledApps = [];
let focusDraftEnabled = false;
let focusDraftBlocked = new Set();
let focusDraftLabels = {};
let lastHandledBlockTs = 0;
let focusPendingNegotiationPkg = '';
let focusCountdownTimer = null;
let focusAutoLaunchTimer = null;

function getTodayPendingTasks() {
  const td = getTodayDateStr();
  return getTasksForDate(td).filter(t => !isTaskDoneOnDate(t, td));
}

const FairyFocusEngine = {
  listenerBound: false,

  getPlugin() {
    return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.FairyFocus)
      ? window.Capacitor.Plugins.FairyFocus
      : null;
  },

  loadFromStorage() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_FOCUS));
      if (saved && typeof saved === 'object') {
        focusSettings.enabled = !!saved.enabled;
        focusSettings.autoReleaseWhenDone = saved.autoReleaseWhenDone !== false;
        focusSettings.strictness = ['strict', 'normal', 'lenient'].includes(saved.strictness) ? saved.strictness : 'normal';
        if (Array.isArray(saved.blockedPackages)) {
          focusSettings.blockedPackages = saved.blockedPackages.filter(Boolean);
        }
        if (saved.blockedLabels && typeof saved.blockedLabels === 'object') {
          focusSettings.blockedLabels = { ...saved.blockedLabels };
        }
        if (saved.allowMap && typeof saved.allowMap === 'object') {
          focusSettings.allowMap = { ...saved.allowMap };
        }
      }
    } catch (e) {}
    this.pruneExpiredAllows();
  },

  saveToStorage() {
    this.pruneExpiredAllows();
    localStorage.setItem(STORAGE_KEY_FOCUS, JSON.stringify(focusSettings));
  },

  pruneExpiredAllows() {
    const now = Date.now();
    let changed = false;
    for (const [pkg, until] of Object.entries(focusSettings.allowMap || {})) {
      if (!until || Number(until) <= now) {
        delete focusSettings.allowMap[pkg];
        changed = true;
      }
    }
    return changed;
  },

  getAppLabel(pkg) {
    if (!pkg) return '';
    if (focusSettings.blockedLabels?.[pkg]) return focusSettings.blockedLabels[pkg];
    const fromInst = focusInstalledApps.find(a => a.packageName === pkg);
    if (fromInst) return fromInst.label;
    const fromCommon = COMMON_FOCUS_APPS.find(a => a.packageName === pkg);
    if (fromCommon) return fromCommon.label;
    return pkg;
  },

  async init() {
    this.loadFromStorage();
    const plugin = this.getPlugin();
    if (plugin && !this.listenerBound) {
      this.listenerBound = true;
      try {
        plugin.addListener('appBlocked', (data) => {
          if (data?.packageName) {
            this.onAppBlocked(data.packageName, data.appName || this.getAppLabel(data.packageName), Number(data.timestamp) || Date.now(), false);
          }
        });
      } catch (e) {
        console.warn('FairyFocus listener error:', e);
      }
    }
    if (plugin) {
      try {
        const nativeState = await plugin.getFocusState();
        if (nativeState?.allowMap && typeof nativeState.allowMap === 'object') {
          const now = Date.now();
          for (const [pkg, until] of Object.entries(nativeState.allowMap)) {
            const uNum = Number(until);
            if (uNum > now) {
              focusSettings.allowMap[pkg] = Math.max(Number(focusSettings.allowMap[pkg]) || 0, uNum);
            }
          }
          this.saveToStorage();
        }
      } catch (e) {}
    }
    await this.syncToNative(false);
    this.startCountdownTicker();
    await this.checkPendingBlock();
  },

  async syncToNative(replaceAllowMap = false) {
    this.pruneExpiredAllows();
    const plugin = this.getPlugin();
    if (plugin) {
      const pending = getTodayPendingTasks();
      try {
        await plugin.syncFocusConfig({
          enabled: !!focusSettings.enabled,
          autoReleaseWhenDone: !!focusSettings.autoReleaseWhenDone,
          blockedPackages: focusSettings.blockedPackages || [],
          pendingCount: pending.length,
          allowMap: focusSettings.allowMap || {},
          replaceAllowMap: !!replaceAllowMap
        });
      } catch (e) {
        console.warn('FairyFocus sync error:', e);
      }
    }
    updateQuestBanner();
    updateMenuFocusBar();
    renderFocusActiveUnlocks();
  },

  async checkPendingBlock() {
    const plugin = this.getPlugin();
    if (!plugin) return;
    try {
      const res = await plugin.consumePendingBlock();
      if (res && res.blocked && res.packageName) {
        await this.onAppBlocked(res.packageName, res.appName || this.getAppLabel(res.packageName), Number(res.timestamp) || Date.now(), false);
      }
    } catch (e) {}
  },

  async onAppBlocked(pkg, appName, ts, isTest = false) {
    const eventTs = Number(ts) || Date.now();
    if (!isTest && eventTs <= lastHandledBlockTs) return;
    lastHandledBlockTs = eventTs;
    focusPendingNegotiationPkg = pkg;
    const displayName = appName || this.getAppLabel(pkg);

    // 모달/음악 화면/프리 채팅 정리 후 터미널로 즉시 복귀
    const musicScr = document.getElementById('music-screen');
    if (musicScr && musicScr.style.display === 'flex') closeMusicScreen();
    closeFocusModal();
    closeHddMenu();
    closeSchedule();
    if (currentRoom === 'free') exitFreeChatMode();
    if (currentRoom !== 'daily') switchChatRoom('daily');
    setBackgroundByTag('한심');

    await triggerFocusInterceptReply(pkg, displayName, isTest);
  },

  async grantUnlock(pkg, minutes = 10, autoLaunch = true) {
    const cleanPkg = (pkg || '').trim();
    if (!cleanPkg) return null;
    const clampedMin = Math.max(1, Math.min(180, Math.round(Number(minutes) || 10)));
    const allowUntil = Date.now() + clampedMin * 60000;
    focusSettings.allowMap[cleanPkg] = allowUntil;
    this.saveToStorage();
    if (focusPendingNegotiationPkg === cleanPkg) focusPendingNegotiationPkg = '';

    const plugin = this.getPlugin();
    if (plugin) {
      try {
        const res = await plugin.grantTempUnlock({
          packageName: cleanPkg,
          minutes: clampedMin,
          launchApp: false
        });
        if (res && res.allowUntil) {
          focusSettings.allowMap[cleanPkg] = Number(res.allowUntil);
          this.saveToStorage();
        }
      } catch (e) {}
    }

    await this.syncToNative(false);

    if (autoLaunch && plugin) {
      if (focusAutoLaunchTimer) clearTimeout(focusAutoLaunchTimer);
      focusAutoLaunchTimer = setTimeout(() => {
        plugin.openApp({ packageName: cleanPkg }).catch(() => {});
      }, 1800);
    }

    return { packageName: cleanPkg, minutes: clampedMin, allowUntil: focusSettings.allowMap[cleanPkg] };
  },

  async revokeUnlock(pkg = 'ALL') {
    if (!pkg || pkg === 'ALL') {
      focusSettings.allowMap = {};
    } else {
      delete focusSettings.allowMap[pkg];
    }
    this.saveToStorage();
    const plugin = this.getPlugin();
    if (plugin) {
      try { await plugin.revokeTempUnlock({ packageName: pkg || 'ALL' }); } catch (e) {}
    }
    await this.syncToNative(true);
  },

  async openApp(pkg) {
    const plugin = this.getPlugin();
    if (!plugin) {
      alert(`웹 모드에서는 [${this.getAppLabel(pkg)}] 앱을 직접 실행할 수 없습니다. APK에서 실행됩니다.`);
      return;
    }
    try {
      const res = await plugin.openApp({ packageName: pkg });
      if (!res?.ok) alert(`앱(${pkg})을 실행할 수 없습니다. 설치 여부를 확인해 주세요.`);
    } catch (e) {
      alert('앱 실행 오류: ' + e.message);
    }
  },

  startCountdownTicker() {
    if (focusCountdownTimer) clearInterval(focusCountdownTimer);
    focusCountdownTimer = setInterval(() => {
      const hadEntries = Object.keys(focusSettings.allowMap || {}).length > 0;
      if (!hadEntries) return;
      const expired = this.pruneExpiredAllows();
      if (expired) {
        this.saveToStorage();
        this.syncToNative(true);
      } else {
        updateQuestBanner();
        const modal = document.getElementById('focus-modal');
        if (modal && modal.style.display === 'flex') renderFocusActiveUnlocks();
      }
    }, 1000);
  }
};

function formatRemainingMs(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function resolveBlockedPackage(token) {
  const raw = (token || '').trim();
  if (!raw) return focusPendingNegotiationPkg || focusSettings.blockedPackages[0] || 'com.google.android.youtube';
  const low = raw.toLowerCase();
  if (FOCUS_APP_ALIASES[low]) return FOCUS_APP_ALIASES[low];
  if (raw.includes('.')) return raw;

  for (const pkg of focusSettings.blockedPackages) {
    const lbl = (focusSettings.blockedLabels?.[pkg] || '').toLowerCase();
    if (lbl && (lbl === low || lbl.includes(low) || low.includes(lbl))) return pkg;
  }
  const instHit = focusInstalledApps.find(a => (a.label || '').toLowerCase().includes(low) || (a.packageName || '').toLowerCase().includes(low));
  if (instHit) return instHit.packageName;
  const commonHit = COMMON_FOCUS_APPS.find(a => (a.label || '').toLowerCase().includes(low));
  if (commonHit) return commonHit.packageName;
  return focusPendingNegotiationPkg || raw;
}

function buildFocusSystemPromptSection() {
  const pending = getTodayPendingTasks();
  const blockedLines = (focusSettings.blockedPackages || []).map(pkg => {
    const label = FairyFocusEngine.getAppLabel(pkg);
    const until = Number(focusSettings.allowMap?.[pkg]) || 0;
    const statusStr = until > Date.now()
      ? `임시허용 중 (${formatRemainingMs(until - Date.now())} 남음)`
      : (pending.length === 0 && focusSettings.autoReleaseWhenDone ? '자동해제됨(잔여0)' : '잠김');
    return `  * ${label} (${pkg}) - ${statusStr}`;
  }).join('\n') || '  * (지정된 앱 없음)';

  const strictGuide = {
    strict: '매우 엄격 — 학습·필수 연락 등 극히 타당한 이유가 아니면 단호히 거절하고 [감정:한심]으로 일침. 허락하더라도 최대 10분.',
    normal: '보통 — 강의 시청, 필수 확인, 짧은 휴식 약속 등 구체적이고 타당한 이유라면 5~20분 임시 허용.',
    lenient: '유연 — 일정 복귀 약속만 받아내면 10~30분 임시 허용.'
  }[focusSettings.strictness || 'normal'];

  const recentLine = focusPendingNegotiationPkg
    ? `\n- 방금 차단되어 터미널로 복귀한 앱: ${FairyFocusEngine.getAppLabel(focusPendingNegotiationPkg)} (${focusPendingNegotiationPkg})`
    : '';

  return `\n\n[★ 집중 모드 앱 차단 & AI 허락 프로토콜]
- 집중 모드 상태: ${focusSettings.enabled ? 'ON' : 'OFF'}
- 오늘 미완료 의뢰 수: ${pending.length}건
- 자동 해제(의뢰 0건 시): ${focusSettings.autoReleaseWhenDone ? 'ON' : 'OFF'}
- 허락 엄격도: ${strictGuide}${recentLine}
- 차단 관리 대상 앱:\n${blockedLines}
[규칙]
1. 미완료 의뢰가 남아 있을 때 마스터가 차단 앱을 열어 달라고 하면 엄격도에 따라 심사하십시오.
2. 거절할 때는 [FOCUS_ACTION:...] 태그를 출력하지 말고 [감정:한심]과 함께 남은 의뢰를 먼저 처리하도록 일침을 가하십시오.
3. 허락하기로 결정했다면 [감정:기본]으로 응답하고 답변 맨 끝에 반드시 아래 태그를 출력하십시오:
   - 임시 허용 + 앱 자동 실행: [FOCUS_ACTION:ALLOW|패키지명|허용분] (예: [FOCUS_ACTION:ALLOW|com.google.android.youtube|15])
4. 마스터가 다시 잠그고 싶다고 하면: [FOCUS_ACTION:LOCK|패키지명] 또는 [FOCUS_ACTION:LOCK|ALL]
5. 마스터가 집중 모드 ON/OFF를 명확히 지시하면: [FOCUS_ACTION:ON] 또는 [FOCUS_ACTION:OFF]`;
}

function executeAiFocusActions(rawText) {
  const re = /\[FOCUS_ACTION:([^\]]+)\]/g;
  const logs = [];
  let m;
  while ((m = re.exec(rawText)) !== null) {
    const parts = m[1].split('|').map(s => s.trim());
    const cmd = (parts[0] || '').toUpperCase();
    if (cmd === 'ALLOW' && parts[1]) {
      const pkg = resolveBlockedPackage(parts[1]);
      const mins = Math.max(1, Math.min(180, Math.round(Number(parts[2]) || 10)));
      const label = FairyFocusEngine.getAppLabel(pkg);
      FairyFocusEngine.grantUnlock(pkg, mins, true);
      logs.push({
        text: `UNLOCK // ${label} (${mins}분 임시 허용 · 잠시 후 실행)`,
        className: 'focus-action-chip unlocked',
        launchPkg: pkg
      });
    } else if (cmd === 'LOCK') {
      const target = (parts[1] || 'ALL').trim();
      const resolved = target.toUpperCase() === 'ALL' ? 'ALL' : resolveBlockedPackage(target);
      FairyFocusEngine.revokeUnlock(resolved);
      logs.push({
        text: resolved === 'ALL'
          ? 'LOCK // 모든 앱 임시 허용을 회수했습니다.'
          : `LOCK // [${FairyFocusEngine.getAppLabel(resolved)}] 다시 잠금 완료`,
        className: 'focus-action-chip'
      });
    } else if (cmd === 'ON') {
      focusSettings.enabled = true;
      FairyFocusEngine.saveToStorage();
      FairyFocusEngine.syncToNative(false);
      logs.push({ text: 'FOCUS ON // 집중 모드가 활성화되었습니다.', className: 'focus-action-chip' });
    } else if (cmd === 'OFF') {
      focusSettings.enabled = false;
      FairyFocusEngine.saveToStorage();
      FairyFocusEngine.syncToNative(false);
      logs.push({ text: 'FOCUS OFF // 집중 모드가 비활성화되었습니다.', className: 'focus-action-chip unlocked' });
    }
  }
  return logs;
}

async function triggerFocusInterceptReply(pkg, appName, isTest = false) {
  const pending = getTodayPendingTasks();
  const displayApp = appName || pkg;
  const detectMsg = `[집중감지] ${displayApp}|${pkg}|${isTest ? 'TEST' : 'BLOCK'}`;

  const box = document.getElementById('chat-box');
  box.appendChild(renderMessage('user', detectMsg));
  box.scrollTop = box.scrollHeight;

  dailyHistory.push({ role: 'user', parts: [{ text: detectMsg }] });

  const fallbackReply = pending.length > 0
    ? `[감정:한심] *붉은 보안 경고창이 시야를 가로막는다.* "마스터, 아직 오늘 의뢰가 ${pending.length}건(${pending.slice(0, 2).map(t => t.title).join(', ')}${pending.length > 2 ? ' 외' : ''}) 남아 있는데 [${displayApp}]을 여시려 하다니, 전력 낭비도 정도가 있습니다. 끝내고 오시거나 타당한 이유를 말씀하십시오."`
    : `[감정:한심] *집중 모드 테스트 차단 파형이 점멸한다.* "마스터, [${displayApp}] 실행 시도가 감지되었습니다. 현재 테스트 모드이며, 실제 집중 모드에서 남은 의뢰가 있으면 지금처럼 즉시 차단해 복귀시킵니다."`;

  if (!settings.apiKey) {
    await playAiMessageSequence(fallbackReply, [{
      text: `BLOCKED // ${displayApp} (잔여 의뢰 ${pending.length}건 · API 키 필요)`,
      className: 'focus-action-chip'
    }]);
    dailyHistory.push({ role: 'model', parts: [{ text: fallbackReply }] });
    localStorage.setItem(STORAGE_KEY_DAILY, JSON.stringify(dailyHistory));
    return;
  }

  const typing = document.createElement('div');
  typing.className = 'msg-group ai-group';
  typing.id = 'ai-typing-temp';
  typing.innerHTML = `<div class="ai-avatar-anchor"><img class="ai-avatar-img" src="${getAvatarSrc()}"><div class="ai-sys-badge">AI</div></div><div><span class="ai-sender-name">${settings.name||'FAIRY'}</span></div><div class="narration">[INTERCEPT] ${displayApp} 접근 차단 분석 중<span class="thinking-dots">...</span></div>`;
  box.appendChild(typing);
  box.scrollTop = box.scrollHeight;

  const taskSummary = pending.length
    ? pending.map(t => `- [${t.category}] ${t.time} ${t.title}`).join('\n')
    : '- (현재 오늘 미완료 의뢰 0건 — 차단 시뮬레이션 테스트 중)';

  const interceptPrompt = `[시스템 이벤트] 마스터가 집중 모드 도중 차단 앱 [${displayApp}] (${pkg})을 실행하려다 페어리에 의해 강제 차단되어 터미널로 복귀했습니다.
[오늘 미완료 의뢰]
${taskSummary}

[응답 지침]
1. 반드시 맨 앞에 [감정:한심]을 붙이십시오.
2. 별표(*...*) 지문으로 차단/경고 연출을 짧게 넣고, 따옴표("...")로 남은 의뢰를 구체적으로 언급하며 차갑고 재치 있게 한마디 일침을 가하십시오.
3. "정말 열어야 한다면 타당한 이유를 말씀하십시오"라는 여지를 남겨 자연스럽게 협상으로 이어지게 하십시오.
4. 아직 허락하지 않았으므로 [FOCUS_ACTION:...] 태그는 절대 출력하지 마십시오.`;

  try {
    const sysPrompt = `${settings.prompt || DEFAULT_PROMPT}${buildFocusSystemPromptSection()}`;
    const { text: reply } = await callGeminiWithResilience({
      sysPrompt,
      contents: [{ role: 'user', parts: [{ text: interceptPrompt }] }],
      temperature: 0.85,
      timeoutMs: 15000,
      allowFallback: true
    });
    document.getElementById('ai-typing-temp')?.remove();
    await playAiMessageSequence(reply, [{
      text: `BLOCKED // ${displayApp} 실행 차단됨 (잔여 의뢰 ${pending.length}건)`,
      className: 'focus-action-chip'
    }]);
    dailyHistory.push({ role: 'model', parts: [{ text: reply }] });
    localStorage.setItem(STORAGE_KEY_DAILY, JSON.stringify(dailyHistory));
  } catch (e) {
    document.getElementById('ai-typing-temp')?.remove();
    await playAiMessageSequence(fallbackReply, [{
      text: `BLOCKED // ${displayApp} (${formatGeminiErrorKorean(e)})`,
      className: 'focus-action-chip'
    }]);
    dailyHistory.push({ role: 'model', parts: [{ text: fallbackReply }] });
    localStorage.setItem(STORAGE_KEY_DAILY, JSON.stringify(dailyHistory));
  }
}

/* 집중 모드 UI / 모달 제어 */
function updateMenuFocusBar() {
  const bar = document.getElementById('menu-focus-bar');
  const title = document.getElementById('menu-focus-title');
  const sub = document.getElementById('menu-focus-sub');
  const btn = document.getElementById('menu-focus-toggle-btn');
  if (!bar || !title || !sub || !btn) return;
  const pending = getTodayPendingTasks().length;
  const isOn = !!focusSettings.enabled;
  bar.classList.toggle('focus-on', isOn);
  btn.classList.toggle('on', isOn);
  btn.innerText = isOn ? 'ON' : 'OFF';
  if (isOn) {
    title.innerText = pending > 0 || !focusSettings.autoReleaseWhenDone
      ? `FOCUS MODE // ON (${focusSettings.blockedPackages.length})`
      : `FOCUS MODE // CLEAR`;
    sub.innerText = pending > 0
      ? `오늘 미완료 ${pending}건 · 터치해 권한/앱 관리`
      : `오늘 의뢰 완수 · 차단 자동 해제됨`;
  } else {
    title.innerText = 'FOCUS MODE // OFF';
    sub.innerText = '터치하여 차단 앱·권한 설정';
  }
}

function toggleFocusQuickFromMenu() {
  focusSettings.enabled = !focusSettings.enabled;
  FairyFocusEngine.saveToStorage();
  FairyFocusEngine.syncToNative(false);
  if (focusSettings.enabled) {
    const plugin = FairyFocusEngine.getPlugin();
    if (plugin) {
      plugin.getPermissionStatus().then(st => {
        if (!st?.accessibilityEnabled) {
          alert('집중 모드가 켜졌습니다. 실제 앱 차단을 작동시키려면 [접근성 서비스] 권한을 켜 주세요.');
          closeHddMenu();
          openFocusModal();
        }
      }).catch(() => {});
    }
  }
}

async function openFocusModal() {
  FairyFocusEngine.pruneExpiredAllows();
  focusDraftEnabled = !!focusSettings.enabled;
  focusDraftBlocked = new Set(focusSettings.blockedPackages || []);
  focusDraftLabels = { ...(focusSettings.blockedLabels || {}) };

  document.getElementById('focus-auto-release').checked = focusSettings.autoReleaseWhenDone !== false;
  document.getElementById('focus-strictness').value = focusSettings.strictness || 'normal';
  document.getElementById('focus-app-search').value = '';
  document.getElementById('focus-custom-pkg').value = '';
  syncFocusDraftToggleUI();
  renderFocusActiveUnlocks();
  renderFocusAppList();
  document.getElementById('focus-modal').style.display = 'flex';

  await refreshFocusPermissionStatus();
  if (FairyFocusEngine.getPlugin() && focusInstalledApps.length === 0) {
    loadInstalledAppsForFocus(true);
  }
}

function closeFocusModal() {
  const el = document.getElementById('focus-modal');
  if (el) el.style.display = 'none';
}

function toggleFocusEnabledInModal() {
  focusDraftEnabled = !focusDraftEnabled;
  syncFocusDraftToggleUI();
}

function syncFocusDraftToggleUI() {
  const row = document.getElementById('focus-enabled-row');
  const pill = document.getElementById('focus-enabled-pill');
  if (row) row.classList.toggle('on', focusDraftEnabled);
  if (pill) {
    pill.classList.toggle('on', focusDraftEnabled);
    pill.innerText = focusDraftEnabled ? 'ON' : 'OFF';
  }
}

async function refreshFocusPermissionStatus() {
  const plugin = FairyFocusEngine.getPlugin();
  const webNotice = document.getElementById('focus-perm-web-notice');
  const rowsWrap = document.getElementById('focus-perm-rows-wrap');
  if (!plugin) {
    if (webNotice) webNotice.style.display = 'block';
    if (rowsWrap) rowsWrap.style.opacity = '0.55';
    ['perm-status-accessibility', 'perm-status-overlay', 'perm-status-battery'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.innerText = 'APK 설치 후 확인 가능'; el.className = 'focus-perm-status'; }
    });
    return;
  }
  if (webNotice) webNotice.style.display = 'none';
  if (rowsWrap) rowsWrap.style.opacity = '1';
  try {
    const st = await plugin.getPermissionStatus();
    const setEl = (id, ok, okTxt, warnTxt) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.innerText = ok ? `OK // ${okTxt}` : `WARN // ${warnTxt}`;
      el.className = `focus-perm-status ${ok ? 'ok' : 'warn'}`;
    };
    setEl('perm-status-accessibility', !!st.accessibilityEnabled, '허용됨 (실시간 감지 작동)', '미허용 — [열기] → 설치된 앱 → Fairy HDD ON');
    setEl('perm-status-overlay', !!st.overlayEnabled, '허용됨 (백그라운드 화면 복귀 OK)', '미허용 — 권장 설정');
    setEl('perm-status-battery', !!st.batteryUnrestricted, '제한 없음 (안정 유지)', '최적화 중 — 제한 없음 권장');
  } catch (e) {}
}

function openFocusPermSetting(type) {
  const plugin = FairyFocusEngine.getPlugin();
  if (!plugin) {
    alert('현재 웹 브라우저 환경입니다. 새 APK를 설치한 뒤 눌러 주세요.');
    return;
  }
  plugin.openPermissionSettings({ type }).catch(() => {});
}

function renderFocusActiveUnlocks() {
  const card = document.getElementById('focus-active-unlocks-card');
  const listEl = document.getElementById('focus-active-unlocks-list');
  if (!card || !listEl) return;
  const now = Date.now();
  const entries = Object.entries(focusSettings.allowMap || {}).filter(([, until]) => Number(until) > now);
  if (!entries.length) {
    card.style.display = 'none';
    return;
  }
  card.style.display = 'flex';
  listEl.innerHTML = '';
  entries.forEach(([pkg, until]) => {
    const row = document.createElement('div');
    row.className = 'focus-unlock-row';
    const label = FairyFocusEngine.getAppLabel(pkg);
    row.innerHTML = `
      <div style="min-width:0; flex:1;">
        <b style="color:var(--cyan);">${label}</b>
        <span style="font-family:monospace; color:#CBD5E1; margin-left:4px;">${formatRemainingMs(Number(until) - now)} 남음</span>
      </div>
      <div style="display:flex; gap:4px; flex-shrink:0;">
        <button type="button" class="mini-action-btn" style="border-color:var(--lime); color:var(--lime);" onclick="FairyFocusEngine.openApp('${pkg.replace(/'/g, "\\'")}')">열기</button>
        <button type="button" class="mini-action-btn" style="border-color:var(--danger); color:#FF8BA0;" onclick="revokeFocusUnlock('${pkg.replace(/'/g, "\\'")}')">잠금</button>
      </div>
    `;
    listEl.appendChild(row);
  });
}

function revokeFocusUnlock(pkg) {
  FairyFocusEngine.revokeUnlock(pkg);
}

async function loadInstalledAppsForFocus(silent = false) {
  const plugin = FairyFocusEngine.getPlugin();
  const btn = document.getElementById('btn-load-installed-apps');
  if (!plugin) {
    if (!silent) alert('웹 모드에서는 대표 앱 목록만 표시됩니다. APK 설치 시 폰의 모든 설치 앱이 자동으로 불러와집니다.');
    renderFocusAppList();
    return;
  }
  if (btn) { btn.disabled = true; btn.innerText = '로딩...'; }
  try {
    const res = await plugin.getInstalledApps();
    if (Array.isArray(res?.apps) && res.apps.length > 0) {
      focusInstalledApps = res.apps;
      res.apps.forEach(a => {
        if (focusDraftBlocked.has(a.packageName)) focusDraftLabels[a.packageName] = a.label;
      });
      renderFocusAppList();
      if (!silent) alert(`설치된 앱 ${res.apps.length}개를 불러왔습니다.`);
    }
  } catch (e) {
    if (!silent) alert('앱 목록 불러오기 오류: ' + e.message);
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = '설치 앱 불러오기'; }
  }
}

function getMergedFocusAppCatalog() {
  const map = new Map();
  COMMON_FOCUS_APPS.forEach(a => map.set(a.packageName, a.label));
  focusInstalledApps.forEach(a => map.set(a.packageName, a.label));
  focusDraftBlocked.forEach(pkg => {
    if (!map.has(pkg)) map.set(pkg, focusDraftLabels[pkg] || pkg);
  });
  return Array.from(map.entries()).map(([packageName, label]) => ({ packageName, label }));
}

function renderFocusAppList() {
  const listEl = document.getElementById('focus-app-list');
  const cntEl = document.getElementById('focus-blocked-count');
  if (cntEl) cntEl.innerText = focusDraftBlocked.size;
  if (!listEl) return;
  const kw = (document.getElementById('focus-app-search')?.value || '').trim().toLowerCase();
  let apps = getMergedFocusAppCatalog();
  if (kw) {
    apps = apps.filter(a => (a.label || '').toLowerCase().includes(kw) || (a.packageName || '').toLowerCase().includes(kw));
  }
  apps.sort((a, b) => {
    const aBlk = focusDraftBlocked.has(a.packageName) ? 0 : 1;
    const bBlk = focusDraftBlocked.has(b.packageName) ? 0 : 1;
    if (aBlk !== bBlk) return aBlk - bBlk;
    return (a.label || '').localeCompare(b.label || '', 'ko');
  });

  listEl.innerHTML = '';
  if (!apps.length) {
    listEl.innerHTML = '<div style="color:#64748B; font-size:0.75rem; text-align:center; padding:12px 0;">일치하는 앱이 없습니다.</div>';
    return;
  }
  apps.forEach(a => {
    const checked = focusDraftBlocked.has(a.packageName);
    const row = document.createElement('label');
    row.className = `focus-app-item ${checked ? 'blocked' : ''}`;
    const safePkg = a.packageName.replace(/'/g, "\\'");
    const safeLbl = a.label.replace(/'/g, "\\'").replace(/"/g, '&quot;');
    row.innerHTML = `
      <input type="checkbox" ${checked ? 'checked' : ''} style="width:16px; height:16px; accent-color:var(--danger); flex-shrink:0;" onchange="toggleDraftBlockedApp('${safePkg}', '${safeLbl}', this.checked)">
      <div class="focus-app-info">
        <div class="focus-app-name">${a.label}</div>
        <div class="focus-app-pkg">${a.packageName}</div>
      </div>
    `;
    listEl.appendChild(row);
  });
}

function toggleDraftBlockedApp(pkg, label, checked) {
  if (checked) {
    focusDraftBlocked.add(pkg);
    focusDraftLabels[pkg] = label || pkg;
  } else {
    focusDraftBlocked.delete(pkg);
  }
  renderFocusAppList();
}

function addCustomBlockedPackage() {
  const inp = document.getElementById('focus-custom-pkg');
  const raw = (inp?.value || '').trim();
  if (!raw || !raw.includes('.')) {
    return alert('올바른 안드로이드 패키지명을 입력해 주세요. (예: com.google.android.youtube)');
  }
  focusDraftBlocked.add(raw);
  focusDraftLabels[raw] = focusDraftLabels[raw] || raw;
  inp.value = '';
  renderFocusAppList();
}

async function saveFocusSettings() {
  focusSettings.enabled = !!focusDraftEnabled;
  focusSettings.autoReleaseWhenDone = !!document.getElementById('focus-auto-release').checked;
  focusSettings.strictness = document.getElementById('focus-strictness').value || 'normal';
  focusSettings.blockedPackages = Array.from(focusDraftBlocked);
  focusSettings.blockedLabels = { ...focusDraftLabels };
  FairyFocusEngine.saveToStorage();
  await FairyFocusEngine.syncToNative(false);
  closeFocusModal();
  alert(`집중 모드 설정이 저장되었습니다. (${focusSettings.enabled ? 'ON' : 'OFF'}, 차단 앱 ${focusSettings.blockedPackages.length}개)`);
}

function simulateFocusBlockTest() {
  const pkg = focusDraftBlocked.values().next().value || focusSettings.blockedPackages[0] || 'com.google.android.youtube';
  const label = focusDraftLabels[pkg] || FairyFocusEngine.getAppLabel(pkg);
  FairyFocusEngine.onAppBlocked(pkg, label, Date.now(), true);
}

/* ============================================================
   2-B. 3중 하이브리드 한국어 TTS 엔진
   1순위: Capacitor 네이티브 Android TTS (@capacitor-community/text-to-speech)
   2순위: 브라우저 Web Speech API (speechSynthesis)
   3순위: WebView/구버전 APK 즉시 호환 오디오 스트림 TTS (재빌드 전에도 즉시 작동)
============================================================ */
const FairyTtsEngine = {
  isSpeaking: false,
  queue: [],
  processing: false,
  currentAudio: null,
  nativeVoices: [],

  getNativePlugin() {
    return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech)
      ? window.Capacitor.Plugins.TextToSpeech
      : null;
  },

  async initVoices() {
    const sel = document.getElementById('setting-tts-voice');
    if (!sel) return;
    const currentVal = settings.ttsVoiceURI || '';
    const nativePlugin = this.getNativePlugin();

    if (nativePlugin) {
      try {
        const res = await nativePlugin.getSupportedVoices();
        const voices = res?.voices || [];
        this.nativeVoices = voices;
        sel.innerHTML = '<option value="">안드로이드 기본 한국어 성우 (자동)</option>';
        voices.forEach((v, idx) => {
          if (v.lang && v.lang.toLowerCase().includes('ko')) {
            const opt = document.createElement('option');
            opt.value = `native:${idx}`;
            opt.textContent = `${v.name || '한국어 성우'} (${v.lang})`;
            if (opt.value === currentVal) opt.selected = true;
            sel.appendChild(opt);
          }
        });
        return;
      } catch (e) {}
    }

    if ('speechSynthesis' in window) {
      const populate = () => {
        const voices = window.speechSynthesis.getVoices() || [];
        const koVoices = voices.filter(v => v.lang && v.lang.toLowerCase().includes('ko'));
        sel.innerHTML = '<option value="">기본 한국어 성우 (자동)</option>';
        koVoices.forEach(v => {
          const opt = document.createElement('option');
          opt.value = v.voiceURI;
          opt.textContent = `${v.name} (${v.lang})`;
          if (v.voiceURI === currentVal) opt.selected = true;
          sel.appendChild(opt);
        });
      };
      populate();
      window.speechSynthesis.onvoiceschanged = populate;
    } else {
      sel.innerHTML = '<option value="">페어리 기본 한국어 음성 (자동 스트림)</option>';
    }
  },

  updateHeaderBadge() {
    const btn = document.getElementById('header-tts-btn');
    const txt = document.getElementById('header-tts-status');
    if (!btn || !txt) return;
    const isOn = settings.ttsEnabled === true;
    btn.classList.toggle('active', isOn);
    btn.classList.toggle('speaking', this.isSpeaking);
    if (!isOn) txt.innerText = 'TTS';
    else if (this.isSpeaking) txt.innerText = 'LIVE';
    else txt.innerText = 'TTS';
  },

  setBgmDucking(duck) {
    if (!audio || audio.paused) return;
    audio.volume = duck ? 0.2 : 1.0;
  },

  stopAll() {
    this.queue = [];
    this.processing = false;
    const nativePlugin = this.getNativePlugin();
    if (nativePlugin) {
      try { nativePlugin.stop().catch(() => {}); } catch (e) {}
    }
    if (this.currentAudio) {
      try { this.currentAudio.pause(); this.currentAudio.src = ''; } catch (e) {}
      this.currentAudio = null;
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    this.isSpeaking = false;
    this.setBgmDucking(false);
    this.updateHeaderBadge();
  },

  cleanTextForSpeech(raw) {
    return (raw || '')
      .replace(/\[감정:[^\]]+\]/g, '')
      .replace(/\[ACTION:[^\]]+\]/g, '')
      .replace(/\[MUSIC_ACTION:[^\]]+\]/g, '')
      .replace(/\[FOCUS_ACTION:[^\]]+\]/g, '')
      .replace(/\*[^*]+\*/g, '')
      .replace(/「[^」]+」/g, '')
      .replace(/["“”]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  },

  enqueueDialogue(text) {
    if (!settings.ttsEnabled) return;
    const cleaned = this.cleanTextForSpeech(text);
    if (!cleaned) return;
    this.queue.push(cleaned);
    if (!this.processing) this.processQueue();
  },

  async processQueue() {
    if (this.processing) return;
    this.processing = true;
    while (this.queue.length > 0) {
      if (!settings.ttsEnabled) { this.queue = []; break; }
      const line = this.queue.shift();
      this.isSpeaking = true;
      this.setBgmDucking(true);
      this.updateHeaderBadge();
      try {
        await this.speakLine(line);
      } catch (e) {}
    }
    this.isSpeaking = false;
    this.setBgmDucking(false);
    this.updateHeaderBadge();
    this.processing = false;
  },

  splitTextChunks(text, maxLen = 140) {
    const rawParts = text.split(/(?<=[.!?。！？])\s+/);
    const chunks = [];
    for (const part of rawParts) {
      const s = part.trim();
      if (!s) continue;
      if (s.length <= maxLen) {
        chunks.push(s);
      } else {
        let cur = '';
        for (const word of s.split(' ')) {
          if ((cur + ' ' + word).trim().length > maxLen) {
            if (cur) chunks.push(cur.trim());
            cur = word;
          } else {
            cur = (cur + ' ' + word).trim();
          }
        }
        if (cur) chunks.push(cur.trim());
      }
    }
    return chunks.length ? chunks : [text.slice(0, maxLen)];
  },

  async speakViaAudioStream(text, rate) {
    const chunks = this.splitTextChunks(text, 140);
    for (const chunk of chunks) {
      const urls = [
        `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=ko&q=${encodeURIComponent(chunk)}`,
        `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ko&q=${encodeURIComponent(chunk)}`
      ];
      let played = false;
      for (const u of urls) {
        if (played) break;
        played = await new Promise((resolve) => {
          const snd = new Audio(u);
          this.currentAudio = snd;
          snd.playbackRate = Math.min(1.6, Math.max(0.6, rate));
          const timer = setTimeout(() => {
            this.currentAudio = null;
            resolve(true);
          }, Math.max(4500, chunk.length * 240));
          snd.onended = () => { clearTimeout(timer); this.currentAudio = null; resolve(true); };
          snd.onerror = () => { clearTimeout(timer); this.currentAudio = null; resolve(false); };
          snd.play().catch(() => { clearTimeout(timer); this.currentAudio = null; resolve(false); });
        });
      }
    }
  },

  async speakLine(text, customPitch = null, customRate = null, customVoiceURI = null) {
    const pitch = customPitch !== null ? customPitch : (Number(settings.ttsPitch) || 1.08);
    const rate = customRate !== null ? customRate : (Number(settings.ttsRate) || 1.03);
    const targetURI = customVoiceURI !== null ? customVoiceURI : (settings.ttsVoiceURI || '');

    // 1순위: Capacitor 네이티브 Android TTS 플러그인
    const nativePlugin = this.getNativePlugin();
    if (nativePlugin) {
      try {
        const opts = {
          text,
          lang: 'ko-KR',
          rate,
          pitch,
          volume: 1.0,
          queueStrategy: 1
        };
        if (targetURI && targetURI.startsWith('native:')) {
          const vIdx = parseInt(targetURI.split(':')[1], 10);
          if (!isNaN(vIdx)) opts.voice = vIdx;
        }
        await nativePlugin.speak(opts);
        return;
      } catch (e) {
        console.warn('Native TTS fallback:', e);
      }
    }

    // 2순위: 브라우저 Web Speech API (speechSynthesis)
    if ('speechSynthesis' in window) {
      await new Promise((resolve) => {
        try {
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = 'ko-KR';
          utter.pitch = pitch;
          utter.rate = rate;

          const voices = window.speechSynthesis.getVoices() || [];
          let chosen = targetURI ? voices.find(v => v.voiceURI === targetURI) : null;
          if (!chosen) {
            chosen = voices.find(v => v.lang.toLowerCase().includes('ko') && (v.name.includes('Female') || v.name.includes('여성') || v.name.includes('Heami') || v.name.includes('Google')))
              || voices.find(v => v.lang.toLowerCase().includes('ko'));
          }
          if (chosen) utter.voice = chosen;

          const safetyMs = Math.max(4000, text.length * 240);
          const timer = setTimeout(() => resolve(), safetyMs);
          utter.onend = () => { clearTimeout(timer); resolve(); };
          utter.onerror = () => { clearTimeout(timer); resolve(); };
          window.speechSynthesis.speak(utter);
        } catch (e) {
          resolve();
        }
      });
      return;
    }

    // 3순위: Android WebView 즉시 호환 오디오 스트림 TTS
    await this.speakViaAudioStream(text, rate);
  }
};

function toggleTtsQuickMode() {
  if (FairyTtsEngine.isSpeaking) {
    FairyTtsEngine.stopAll();
    return;
  }
  settings.ttsEnabled = !settings.ttsEnabled;
  localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
  FairyTtsEngine.updateHeaderBadge();
  const txtEl = document.getElementById('header-tts-status');
  if (txtEl) {
    txtEl.innerText = settings.ttsEnabled ? 'ON' : 'OFF';
    setTimeout(() => FairyTtsEngine.updateHeaderBadge(), 900);
  }
}

async function testTtsVoice() {
  const pitch = parseFloat(document.getElementById('setting-tts-pitch').value) || 1.08;
  const rate = parseFloat(document.getElementById('setting-tts-rate').value) || 1.03;
  const voiceURI = document.getElementById('setting-tts-voice').value || '';
  FairyTtsEngine.stopAll();
  FairyTtsEngine.isSpeaking = true;
  FairyTtsEngine.updateHeaderBadge();
  try {
    await FairyTtsEngine.speakLine('음성 합성 프로토콜 테스트입니다, 마스터. 전력 소모는 마스터의 전기세로 청구됩니다.', pitch, rate, voiceURI);
  } finally {
    FairyTtsEngine.isSpeaking = false;
    FairyTtsEngine.updateHeaderBadge();
  }
}

/* ============================================================
   2-C. 안드로이드 뒤로가기 레이어 내비게이션 & 종료 확인 토스트
   - 모든 모달 / 오디오 데크 / 폴더 상세 / 홀로그램 / 프리·오디오 채널 → 터미널 순서로 복귀
   - 터미널에서 첫 뒤로가기 → 종료 안내 토스트, 2.2초 내 한 번 더 → 앱 종료
   - 기존 APK(WebView history/popstate) + 재빌드 APK(MainActivity OnBackPressedCallback) 이중 지원
============================================================ */
const FairyBackNav = {
  exitArmedUntil: 0,
  exitTimer: null,
  guardActive: false,
  initialized: false,

  isVisible(id) {
    const el = document.getElementById(id);
    if (!el) return false;
    return window.getComputedStyle(el).display !== 'none';
  },

  init() {
    if (this.initialized) return;
    this.initialized = true;

    try {
      window.history.replaceState({ fairyRoot: true }, '');
    } catch (e) {}

    window.addEventListener('popstate', () => {
      this.guardActive = false;
      const result = this.handleBack(false);
      // 터미널 첫 뒤로가기(종료 대기 상태)가 아닐 때만 다시 guard를 쌓아 다음 뒤로가기를 가로챔
      if (result === 'handled' && Date.now() > this.exitArmedUntil) {
        this.armGuard();
      }
    });

    // Chromium History Manipulation Intervention 회피: 실제 사용자 터치 이후 guard 생성
    document.addEventListener('pointerdown', (e) => {
      const target = e.target;
      const isInteractive = target && target.closest && target.closest('button, input, select, textarea, .mcb-info, .mp-info, .hdd-app-item, .live-lyric-card, .folder-card, .track-info-col');
      if (isInteractive && Date.now() <= this.exitArmedUntil) {
        this.cancelExitArm(true);
        return;
      }
      if (!this.guardActive && Date.now() > this.exitArmedUntil) {
        this.armGuard();
      }
    }, { passive: true, capture: true });

    window.__fairyHandleBackButton = (fromNative = false) => this.handleBack(fromNative);
  },

  armGuard() {
    if (this.guardActive) return;
    try {
      window.history.pushState({ fairyGuard: true }, '');
      this.guardActive = true;
    } catch (e) {}
  },

  showExitToast() {
    const toast = document.getElementById('exit-confirm-toast');
    if (toast) toast.classList.add('show');
  },

  hideExitToast() {
    const toast = document.getElementById('exit-confirm-toast');
    if (toast) toast.classList.remove('show');
  },

  cancelExitArm(rearm = true) {
    if (this.exitTimer) {
      clearTimeout(this.exitTimer);
      this.exitTimer = null;
    }
    this.exitArmedUntil = 0;
    this.hideExitToast();
    if (rearm && !this.guardActive) {
      this.armGuard();
    }
  },

  closeTopLayer() {
    // 최상단 모달부터 차례로 닫기
    if (this.isVisible('code-io-modal')) { closeCodeIoModal(); return true; }
    if (this.isVisible('fullscreen-prompt-modal')) { closeFullscreenPromptEditor(); return true; }
    if (this.isVisible('playlist-picker-modal')) { closePlaylistTracksPicker(); return true; }
    if (this.isVisible('edit-track-modal')) { closeEditTrackMetaModal(); return true; }
    if (this.isVisible('full-lyrics-modal')) { closeFullLyricsModal(); return true; }
    if (this.isVisible('focus-modal')) { closeFocusModal(); return true; }
    if (this.isVisible('schedule-modal')) { closeSchedule(); return true; }
    if (this.isVisible('ui-studio-modal')) { closeUiStudio(true); return true; }
    if (this.isVisible('free-settings-modal')) { closeFreeSettingsModal(); return true; }
    if (this.isVisible('settings-modal')) { closeSettings(); return true; }
    if (this.isVisible('hdd-menu-modal')) { closeHddMenu(); return true; }

    // 오디오 데크: 폴더 상세 -> 목록 -> 오디오 데크 닫기
    if (this.isVisible('music-screen')) {
      if (isFolderDetailOpen) {
        closeFolderDetail();
      } else {
        closeMusicScreen();
      }
      return true;
    }

    // 홀로그램 단독 감상 모드 해제
    if (document.body.classList.contains('clean-mode')) {
      document.body.classList.remove('clean-mode');
      return true;
    }

    // 서브 채팅방 -> 터미널
    if (currentRoom === 'free') {
      exitFreeChatMode();
      return true;
    }
    if (currentRoom === 'music') {
      switchChatRoom('daily');
      return true;
    }

    return false;
  },

  handleBack(fromNative = false) {
    if (this.closeTopLayer()) {
      this.cancelExitArm(false);
      return 'handled';
    }

    const now = Date.now();
    if (now <= this.exitArmedUntil) {
      if (this.exitTimer) {
        clearTimeout(this.exitTimer);
        this.exitTimer = null;
      }
      this.exitArmedUntil = 0;
      this.hideExitToast();
      return 'exit';
    }

    this.exitArmedUntil = now + 2200;
    this.showExitToast();
    if (this.exitTimer) clearTimeout(this.exitTimer);
    this.exitTimer = setTimeout(() => {
      this.exitTimer = null;
      this.exitArmedUntil = 0;
      this.hideExitToast();
      if (!fromNative && !this.guardActive) {
        this.armGuard();
      }
    }, 2200);
    return 'handled';
  }
};

/* ============================================================
   2-D. 긴 코드 입력·복사 전용 모달 (안드로이드 WebView prompt 화면 잘림 방지)
============================================================ */
let codeIoState = {
  mode: 'import',
  onSubmit: null
};

function updateCodeIoLength() {
  const ta = document.getElementById('code-io-textarea');
  const lenEl = document.getElementById('code-io-len');
  if (lenEl) lenEl.innerText = `${(ta?.value || '').length.toLocaleString()}자`;
}

function openCodeIoModal({ title, desc, initialValue = '', placeholder = '여기에 코드를 붙여넣으세요...', confirmLabel = '적용', mode = 'import', onSubmit = null }) {
  codeIoState.mode = mode;
  codeIoState.onSubmit = typeof onSubmit === 'function' ? onSubmit : null;

  const isExport = mode === 'export';
  const titleEl = document.getElementById('code-io-title');
  const descEl = document.getElementById('code-io-desc');
  const ta = document.getElementById('code-io-textarea');
  const hint = document.getElementById('code-io-hint');
  const pasteBtn = document.getElementById('code-io-paste-btn');
  const clearBtn = document.getElementById('code-io-clear-btn');
  const confirmBtn = document.getElementById('code-io-confirm-btn');

  if (titleEl) titleEl.innerText = title || 'CODE I/O';
  if (descEl) descEl.innerText = desc || '';
  if (ta) {
    ta.value = initialValue || '';
    ta.readOnly = isExport;
    ta.placeholder = placeholder;
  }
  if (hint) hint.innerText = '';
  if (pasteBtn) pasteBtn.style.display = isExport ? 'none' : 'inline-block';
  if (clearBtn) clearBtn.style.display = isExport ? 'none' : 'inline-block';
  if (confirmBtn) {
    confirmBtn.style.display = isExport ? 'none' : 'inline-block';
    confirmBtn.innerText = confirmLabel || '적용';
  }
  updateCodeIoLength();

  const modal = document.getElementById('code-io-modal');
  if (modal) modal.style.display = 'flex';
  if (ta) {
    setTimeout(() => {
      ta.focus();
      if (isExport) ta.select();
    }, 60);
  }
}

function closeCodeIoModal() {
  const modal = document.getElementById('code-io-modal');
  if (modal) modal.style.display = 'none';
  codeIoState.onSubmit = null;
}

async function pasteIntoCodeIoModal() {
  const ta = document.getElementById('code-io-textarea');
  const hint = document.getElementById('code-io-hint');
  if (!ta) return;
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      const text = await navigator.clipboard.readText();
      if (text) {
        ta.value = text;
        updateCodeIoLength();
        if (hint) hint.innerText = 'OK // 클립보드에서 붙여넣었습니다.';
        return;
      }
      if (hint) hint.innerText = 'WARN // 클립보드가 비어 있습니다.';
      return;
    }
  } catch (e) {}
  if (hint) hint.innerText = '입력칸을 길게 눌러 직접 붙여넣으세요.';
  ta.focus();
}

async function copyFromCodeIoModal() {
  const ta = document.getElementById('code-io-textarea');
  const hint = document.getElementById('code-io-hint');
  if (!ta || !ta.value) {
    if (hint) hint.innerText = 'WARN // 복사할 내용이 없습니다.';
    return;
  }
  try {
    await navigator.clipboard.writeText(ta.value);
    if (hint) hint.innerText = 'OK // 클립보드에 복사되었습니다.';
    return;
  } catch (e) {}
  try {
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    const ok = document.execCommand('copy');
    if (hint) hint.innerText = ok ? 'OK // 클립보드에 복사되었습니다.' : '전체 선택됨 — 길게 눌러 복사하세요.';
  } catch (e) {
    if (hint) hint.innerText = '전체 선택됨 — 길게 눌러 복사하세요.';
  }
}

function clearCodeIoModal() {
  const ta = document.getElementById('code-io-textarea');
  const hint = document.getElementById('code-io-hint');
  if (ta) {
    ta.value = '';
    updateCodeIoLength();
    ta.focus();
  }
  if (hint) hint.innerText = '';
}

async function submitCodeIoModal() {
  const ta = document.getElementById('code-io-textarea');
  const hint = document.getElementById('code-io-hint');
  const raw = ta ? ta.value : '';
  if (!raw.trim()) {
    if (hint) hint.innerText = 'WARN // 코드를 먼저 입력하거나 붙여넣으세요.';
    return;
  }
  const cb = codeIoState.onSubmit;
  if (!cb) {
    closeCodeIoModal();
    return;
  }
  const ok = await cb(raw);
  if (ok) closeCodeIoModal();
}

function decodeBase64JsonSafe(rawCode) {
  const sanitized = (rawCode || '').replace(/\s+/g, '');
  if (!sanitized) throw new Error('빈 코드');
  return JSON.parse(
    decodeURIComponent(
      Array.prototype.map.call(atob(sanitized), c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
    )
  );
}

/* ============================================================
   3. 전역 상태 및 초기화
============================================================ */
let currentRoom = 'daily', lastMainRoom = 'daily';
let dailyHistory = [], schedHistory = [], musicChatHistory = [], freeChatHistory = [];
let schedules = [];
let calViewYear = new Date().getFullYear(), calViewMonth = new Date().getMonth();
let filterScheduleBySelectedDate = false;

let musicCollections = DEFAULT_MUSIC_COLLECTIONS;
let playQueue = [], queueIndex = 0, isShuffle = false, repeatMode = 'all';
let isCrossfade = false, isCrossfadingOut = false, sleepTimerId = null, sleepAfterCurrentTrack = false;
let isSeeking = false, audio = null, userWantsPlaying = false, statsDirty = false, prefetchedCurrentTrack = false;
let selectedFolderIndex = 0, currentDetailSmartTracks = null, currentDetailTitle = '', isFolderDetailOpen = false;
let currentMoodFilter = '전체', coverPickerTarget = null, trackCountedInCurrentPlay = false;

let settings = {
  name: '페어리', apiKey: '', model: 'gemini-3.5-flash-lite',
  githubRepo: 'friedwolf2223-a11y/fairy-hdd', prompt: DEFAULT_PROMPT,
  ttsEnabled: false,
  ttsVoiceURI: '',
  ttsPitch: 1.08,
  ttsRate: 1.03
};
let freeChatSettings = {
  prompt: DEFAULT_FREE_PROMPT,
  videoMap: JSON.parse(JSON.stringify(DEFAULT_FREE_VIDEO_MAP)),
  activePluginId: 'default_h0'
};
let freePlugins = [];
let fullscreenPromptTarget = 'main';
let uiTheme = { ...DEFAULT_UI_THEME };
let uiThemeSnapshot = null;

let activeLayer = 1, currentVideoSrc = '기본.mp4';

window.onload = async function() {
  loadSettings();
  FairyTtsEngine.initVoices();
  loadUiTheme();
  loadFreeSettings();
  initScheduleDateDefault();
  initTimePickerOptions();
  loadSchedules();
  renderMiniCalendar();
  updateQuestBanner();
  loadChatHistories();
  await initMusicSystem();
  NativeMediaBridge.init();
  await NativeAlarmEngine.init();
  await FairyFocusEngine.init();
  NativeAlarmEngine.syncSchedules(schedules, false);
  setupBackgroundLifecycleHandlers();
  initLiveClock();

  currentRoom = '';
  switchChatRoom('daily');
  if (window.location.hash === '#sched') openSchedule();

  FairyBackNav.init();
  startScheduleAlarmChecker();
  document.getElementById('bg-video-1').play().catch(() => {});
};

function setupBackgroundLifecycleHandlers() {
  document.addEventListener('visibilitychange', () => {
    const v1 = document.getElementById('bg-video-1'), v2 = document.getElementById('bg-video-2');
    if (document.hidden) {
      v1.pause(); v2.pause();
      if (statsDirty) { statsDirty = false; saveCollectionsToStorage(); }
      if (userWantsPlaying && audio && !audio.paused && 'mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
    } else {
      (activeLayer === 1 ? v1 : v2).play().catch(() => {});
      FairyFocusEngine.checkPendingBlock();
      const fm = document.getElementById('focus-modal'); if (fm && fm.style.display === 'flex') refreshFocusPermissionStatus();
    }
  });
}

function initLiveClock() {
  setInterval(() => {
    const now = new Date(), el = document.getElementById('hdd-live-clock');
    if (el) el.innerText = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
  }, 1000);
}

function openHddMenu() {
  document.getElementById('hdd-menu-modal').style.display = 'flex';
  document.getElementById('menu-char-name').innerText = `FAIRY // ${settings.name || '페어리'}`;
  NativeAlarmEngine.updateStatusBadge();
  updateMenuFocusBar();
}
function closeHddMenu() { document.getElementById('hdd-menu-modal').style.display = 'none'; }

function launchApp(appId) {
  closeHddMenu();
  if (appId === 'free') enterFreeChatMode();
  else if (appId === 'schedule') openSchedule();
  else if (appId === 'music') openMusicScreen();
  else if (appId === 'uistudio') openUiStudio();
  else if (appId === 'briefing') triggerDailyBriefing();
  else if (appId === 'settings') openSettings();
  else if (appId === 'backup') exportData();
  else if (appId === 'clean') toggleCleanMode();
  else if (appId === 'clear') clearCurrentHistory();
}

/* ============================================================
   4. 실시간 UI 스튜디오 엔진
============================================================ */
function hexToRgbTriplet(hex) {
  const clean = (hex || '#F4F5F0').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (isNaN(num)) return '244, 245, 240';
  return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
}

function getAvatarSrc() {
  return uiTheme.avatar || '사진1.jpg';
}

function applyUiThemeToDom(theme) {
  const root = document.documentElement.style;
  root.setProperty('--lime', theme.lime);
  root.setProperty('--cyan', theme.cyan);
  root.setProperty('--ai-bubble-rgb', hexToRgbTriplet(theme.aiBg));
  root.setProperty('--ai-bubble-text', theme.aiTxt);
  root.setProperty('--user-bubble-bg', theme.userBg);
  root.setProperty('--user-bubble-text', theme.userTxt);
  root.setProperty('--bubble-opacity', String(theme.opacity));
  root.setProperty('--bubble-radius', `${theme.radius}px`);
  root.setProperty('--chat-font-size', `${theme.fontSize}px`);
  root.setProperty('--bg-dim', String(theme.bgDim));
  root.setProperty('--scanline-opacity', String(theme.scanline));

  const av = theme.avatar || '사진1.jpg';
  document.querySelectorAll('.ai-avatar-img, #menu-avatar-img').forEach(img => { img.src = av; });
}

function loadUiTheme() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_UI_THEME));
    if (saved) uiTheme = { ...DEFAULT_UI_THEME, ...saved };
  } catch (e) {}
  applyUiThemeToDom(uiTheme);
}

function syncUiStudioInputs(t) {
  document.getElementById('ui-lime').value = t.lime;
  document.getElementById('ui-cyan').value = t.cyan;
  document.getElementById('ui-ai-bg').value = t.aiBg;
  document.getElementById('ui-ai-txt').value = t.aiTxt;
  document.getElementById('ui-user-bg').value = t.userBg;
  document.getElementById('ui-user-txt').value = t.userTxt;
  document.getElementById('ui-opacity').value = t.opacity;
  document.getElementById('ui-radius').value = t.radius;
  document.getElementById('ui-fontsize').value = t.fontSize;
  document.getElementById('ui-bgdim').value = t.bgDim;
  document.getElementById('ui-scanline').value = t.scanline;
  updateUiStudioValueLabels(t);
}

function updateUiStudioValueLabels(t) {
  document.getElementById('val-opacity').innerText = `${Math.round(t.opacity * 100)}%`;
  document.getElementById('val-radius').innerText = `${t.radius}px`;
  document.getElementById('val-fontsize').innerText = `${t.fontSize}px`;
  document.getElementById('val-bgdim').innerText = `${Math.round(t.bgDim * 100)}%`;
  document.getElementById('val-scanline').innerText = `${Math.round(t.scanline * 100)}%`;
}

function openUiStudio() {
  uiThemeSnapshot = { ...uiTheme };
  syncUiStudioInputs(uiTheme);
  document.getElementById('ui-studio-modal').style.display = 'flex';
}

function previewUiStudio() {
  uiTheme = {
    ...uiTheme,
    lime: document.getElementById('ui-lime').value,
    cyan: document.getElementById('ui-cyan').value,
    aiBg: document.getElementById('ui-ai-bg').value,
    aiTxt: document.getElementById('ui-ai-txt').value,
    userBg: document.getElementById('ui-user-bg').value,
    userTxt: document.getElementById('ui-user-txt').value,
    opacity: parseFloat(document.getElementById('ui-opacity').value),
    radius: parseInt(document.getElementById('ui-radius').value, 10),
    fontSize: parseFloat(document.getElementById('ui-fontsize').value),
    bgDim: parseFloat(document.getElementById('ui-bgdim').value),
    scanline: parseFloat(document.getElementById('ui-scanline').value)
  };
  updateUiStudioValueLabels(uiTheme);
  applyUiThemeToDom(uiTheme);
}

function applyUiPreset(name) {
  const p = UI_PRESETS[name]; if (!p) return;
  uiTheme = { ...p, avatar: uiTheme.avatar };
  syncUiStudioInputs(uiTheme);
  applyUiThemeToDom(uiTheme);
}

function handleAvatarImageSelected(event) {
  const f = event.target.files?.[0]; if (!f) return;
  compressImageBlobToDataUrl(f, 256, 0.84).then(url => {
    if (!url) return;
    uiTheme.avatar = url;
    applyUiThemeToDom(uiTheme);
    alert('프로필 사진이 변경되었습니다. [저장 후 닫기]를 눌러 확정하세요.');
  });
  event.target.value = '';
}

function resetUiTheme() {
  if (!confirm('UI 디자인을 기본값으로 초기화할까요?')) return;
  uiTheme = { ...DEFAULT_UI_THEME };
  syncUiStudioInputs(uiTheme);
  applyUiThemeToDom(uiTheme);
}

function saveUiStudio() {
  localStorage.setItem(STORAGE_KEY_UI_THEME, JSON.stringify(uiTheme));
  document.getElementById('ui-studio-modal').style.display = 'none';
  alert('UI 테마가 저장되었습니다.');
}

function closeUiStudio(revert = false) {
  if (revert && uiThemeSnapshot) {
    uiTheme = { ...uiThemeSnapshot };
    applyUiThemeToDom(uiTheme);
  }
  document.getElementById('ui-studio-modal').style.display = 'none';
}

function copyThemeCssCode() {
  const css = `:root {
  --lime: ${uiTheme.lime};
  --cyan: ${uiTheme.cyan};
  --ai-bubble-rgb: ${hexToRgbTriplet(uiTheme.aiBg)};
  --bubble-opacity: ${uiTheme.opacity};
  --ai-bubble-text: ${uiTheme.aiTxt};
  --user-bubble-bg: ${uiTheme.userBg};
  --user-bubble-text: ${uiTheme.userTxt};
  --bubble-radius: ${uiTheme.radius}px;
  --chat-font-size: ${uiTheme.fontSize}px;
  --bg-dim: ${uiTheme.bgDim};
  --scanline-opacity: ${uiTheme.scanline};
}`;
  const fallbackCopyCss = () => openCodeIoModal({
    title: 'THEME CSS // 코드 복사',
    desc: '자동 복사가 차단되어 표시했습니다. [전체 복사] 버튼을 누르세요.',
    initialValue: css,
    mode: 'export'
  });
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(css).then(() => alert('현재 설정의 theme.css 코드가 복사되었습니다.')).catch(fallbackCopyCss);
  } else {
    fallbackCopyCss();
  }
}

/* ============================================================
   5. 프리 채팅 모드 & H-0 영상 감정 태그 커스텀
============================================================ */
function loadFreeSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_FREE_SETTINGS));
    if (saved) {
      if (typeof saved.prompt === 'string') freeChatSettings.prompt = saved.prompt;
      if (Array.isArray(saved.videoMap) && saved.videoMap.length > 0) freeChatSettings.videoMap = saved.videoMap;
      if (saved.activePluginId) freeChatSettings.activePluginId = saved.activePluginId;
    }
  } catch (e) {}
  try {
    const savedPlugs = JSON.parse(localStorage.getItem(STORAGE_KEY_FREE_PLUGINS));
    if (Array.isArray(savedPlugs) && savedPlugs.length > 0) freePlugins = savedPlugs;
  } catch (e) {}
  if (!freePlugins.length) {
    freePlugins = [{
      id: 'default_h0',
      name: '기본 프리 플러그인 (H-0)',
      prompt: freeChatSettings.prompt || DEFAULT_FREE_PROMPT,
      videoMap: JSON.parse(JSON.stringify(freeChatSettings.videoMap || DEFAULT_FREE_VIDEO_MAP))
    }];
    localStorage.setItem(STORAGE_KEY_FREE_PLUGINS, JSON.stringify(freePlugins));
  }
  if (!freePlugins.some(p => p.id === freeChatSettings.activePluginId)) {
    freeChatSettings.activePluginId = freePlugins[0].id;
  }
  renderFreePluginSelectors();
}

function saveFreePluginsStorage() {
  localStorage.setItem(STORAGE_KEY_FREE_PLUGINS, JSON.stringify(freePlugins));
  renderFreePluginSelectors();
}

function renderFreePluginSelectors() {
  const modalSel = document.getElementById('free-plugin-select');
  const quickSel = document.getElementById('free-quick-plugin-select');
  [modalSel, quickSel].forEach(sel => {
    if (!sel) return;
    sel.innerHTML = '';
    freePlugins.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      if (p.id === freeChatSettings.activePluginId) opt.selected = true;
      sel.appendChild(opt);
    });
  });
}

function loadSelectedFreePluginToEditor() {
  const sel = document.getElementById('free-plugin-select');
  if (!sel) return;
  const plugin = freePlugins.find(p => p.id === sel.value);
  if (!plugin) return;
  document.getElementById('free-setting-prompt').value = plugin.prompt || DEFAULT_FREE_PROMPT;
  renderFreeVideoTagRows(plugin.videoMap || DEFAULT_FREE_VIDEO_MAP);
}

function applyPluginById(pluginId, showAlert = false) {
  const plugin = freePlugins.find(p => p.id === pluginId);
  if (!plugin) return;
  freeChatSettings.activePluginId = plugin.id;
  freeChatSettings.prompt = plugin.prompt || DEFAULT_FREE_PROMPT;
  freeChatSettings.videoMap = JSON.parse(JSON.stringify(plugin.videoMap || DEFAULT_FREE_VIDEO_MAP));
  localStorage.setItem(STORAGE_KEY_FREE_SETTINGS, JSON.stringify(freeChatSettings));
  renderFreePluginSelectors();
  if (currentRoom === 'free' && freeChatSettings.videoMap[0]) {
    setBackgroundByTag(freeChatSettings.videoMap[0].tag);
  }
  if (showAlert) alert(`[${plugin.name}] 플러그인이 적용되었습니다.`);
}

function applySelectedFreePlugin() {
  const sel = document.getElementById('free-plugin-select');
  if (!sel) return;
  applyPluginById(sel.value, true);
  closeFreeSettingsModal();
}

function quickSwitchFreePlugin(pluginId) {
  applyPluginById(pluginId, false);
  const plugin = freePlugins.find(p => p.id === pluginId);
  if (plugin && currentRoom === 'free') {
    const box = document.getElementById('chat-box');
    const chip = document.createElement('div');
    chip.className = 'sys-action-chip';
    chip.style.cssText = 'align-self:center; border-color:var(--pink); color:#FF85C0; background:rgba(255,46,147,0.14);';
    chip.textContent = `PLUGIN // 교체됨: ${plugin.name} (감정태그 ${plugin.videoMap.length}개)`;
    box.appendChild(chip);
    box.scrollTop = box.scrollHeight;
  }
}

function saveCurrentAsNewFreePlugin() {
  const name = prompt('새로 저장할 프리 채팅 플러그인 이름을 입력하세요 (예: 다정모드, 츤데레모드):');
  if (!name || !name.trim()) return;
  const promptVal = document.getElementById('free-setting-prompt').value.trim() || DEFAULT_FREE_PROMPT;
  const parsedMap = readFreeVideoRowsFromDom().filter(x => x.tag && x.file);
  const newPlug = {
    id: 'plug_' + Date.now(),
    name: name.trim(),
    prompt: promptVal,
    videoMap: parsedMap.length > 0 ? parsedMap : JSON.parse(JSON.stringify(DEFAULT_FREE_VIDEO_MAP))
  };
  freePlugins.push(newPlug);
  freeChatSettings.activePluginId = newPlug.id;
  freeChatSettings.prompt = newPlug.prompt;
  freeChatSettings.videoMap = JSON.parse(JSON.stringify(newPlug.videoMap));
  localStorage.setItem(STORAGE_KEY_FREE_SETTINGS, JSON.stringify(freeChatSettings));
  saveFreePluginsStorage();
  alert(`[${newPlug.name}] 플러그인이 저장 및 적용되었습니다.`);
}

function overwriteSelectedFreePlugin() {
  const sel = document.getElementById('free-plugin-select');
  if (!sel) return;
  const plugin = freePlugins.find(p => p.id === sel.value);
  if (!plugin) return;
  if (!confirm(`[${plugin.name}] 플러그인을 현재 편집 중인 프롬프트·감정태그로 덮어쓰시겠습니까?`)) return;
  const promptVal = document.getElementById('free-setting-prompt').value.trim() || DEFAULT_FREE_PROMPT;
  const parsedMap = readFreeVideoRowsFromDom().filter(x => x.tag && x.file);
  plugin.prompt = promptVal;
  plugin.videoMap = parsedMap.length > 0 ? parsedMap : JSON.parse(JSON.stringify(DEFAULT_FREE_VIDEO_MAP));
  freeChatSettings.activePluginId = plugin.id;
  freeChatSettings.prompt = plugin.prompt;
  freeChatSettings.videoMap = JSON.parse(JSON.stringify(plugin.videoMap));
  localStorage.setItem(STORAGE_KEY_FREE_SETTINGS, JSON.stringify(freeChatSettings));
  saveFreePluginsStorage();
  alert(`[${plugin.name}] 플러그인이 업데이트되었습니다.`);
}

function deleteSelectedFreePlugin() {
  if (freePlugins.length <= 1) return alert('최소 1개의 플러그인은 남아 있어야 합니다.');
  const sel = document.getElementById('free-plugin-select');
  if (!sel) return;
  const idx = freePlugins.findIndex(p => p.id === sel.value);
  if (idx === -1) return;
  if (!confirm(`[${freePlugins[idx].name}] 플러그인을 삭제하시겠습니까?`)) return;
  freePlugins.splice(idx, 1);
  applyPluginById(freePlugins[0].id, false);
  saveFreePluginsStorage();
  loadSelectedFreePluginToEditor();
}

function exportSingleFreePlugin() {
  const promptVal = document.getElementById('free-setting-prompt').value.trim() || DEFAULT_FREE_PROMPT;
  const parsedMap = readFreeVideoRowsFromDom().filter(x => x.tag && x.file);
  const sel = document.getElementById('free-plugin-select');
  const curPlug = freePlugins.find(p => p.id === sel?.value);
  const payload = {
    type: 'fairy_free_plugin',
    name: curPlug ? curPlug.name : '공유 플러그인',
    prompt: promptVal,
    videoMap: parsedMap.length > 0 ? parsedMap : DEFAULT_FREE_VIDEO_MAP
  };
  try {
    const b64 = btoa(encodeURIComponent(JSON.stringify(payload)).replace(/%([0-9A-F]{2})/g, (m, p1) => String.fromCharCode('0x'+p1)));
    const showModal = () => openCodeIoModal({
      title: 'PLUGIN EXPORT // 플러그인 코드',
      desc: '자동 복사가 차단되어 표시했습니다. [전체 복사] 버튼을 누르세요.',
      initialValue: b64,
      mode: 'export'
    });
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(b64).then(() => alert('플러그인 코드가 클립보드에 복사되었습니다.')).catch(showModal);
    } else {
      showModal();
    }
  } catch (e) { alert('내보내기 오류: ' + e.message); }
}

function importSingleFreePlugin() {
  openCodeIoModal({
    title: 'PLUGIN IMPORT // 플러그인 불러오기',
    desc: '복사한 프리 채팅 플러그인 코드를 붙여넣고 [불러오기 및 적용]을 누르세요.',
    placeholder: '프리 채팅 플러그인 코드(Base64) 붙여넣기...',
    confirmLabel: '불러오기 및 적용',
    mode: 'import',
    onSubmit: (rawCode) => {
      try {
        const d = decodeBase64JsonSafe(rawCode);
        if (!d || typeof d.prompt !== 'string' || !Array.isArray(d.videoMap)) throw new Error('형식 불일치');
        const newPlug = {
          id: 'plug_' + Date.now(),
          name: (d.name || '가져온 플러그인').trim(),
          prompt: d.prompt,
          videoMap: d.videoMap
        };
        freePlugins.push(newPlug);
        applyPluginById(newPlug.id, false);
        saveFreePluginsStorage();
        loadSelectedFreePluginToEditor();
        alert(`[${newPlug.name}] 플러그인을 불러와 적용했습니다.`);
        return true;
      } catch (e) {
        const hint = document.getElementById('code-io-hint');
        if (hint) hint.innerText = 'ERROR // 올바른 플러그인 코드가 아닙니다.';
        return false;
      }
    }
  });
}

function normalizeH0VideoPath(rawFile) {
  let f = (rawFile || '').trim();
  if (!f) return '기본.mp4';
  if (!f.toLowerCase().endsWith('.mp4') && !f.toLowerCase().endsWith('.webm')) f += '.mp4';
  if (!f.includes('/') && !f.startsWith('http')) f = `H-0/${f}`;
  return f;
}

function enterFreeChatMode() {
  if (currentRoom !== 'free') lastMainRoom = currentRoom;
  currentRoom = 'free';
  document.getElementById('main-header').classList.add('free-mode-header');
  document.getElementById('header-logo-badge').classList.add('free-badge');
  document.getElementById('header-logo-text').innerText = 'FREE';
  document.getElementById('main-tab-switch').style.display = 'none';
  document.getElementById('free-chat-banner').style.display = 'flex';
  document.getElementById('quest-status-banner').style.display = 'none';
  document.getElementById('music-chat-banner').style.display = 'none';
  document.getElementById('music-quick-actions').style.display = 'none';
  document.getElementById('user-input').placeholder = '프리 채팅 메시지 입력...';
  renderFreePluginSelectors();
  updateFloatingMiniPlayer();
  renderChatRoom();
  setBackgroundByTag(freeChatSettings.videoMap[0]?.tag || '기본');
}

function exitFreeChatMode() {
  document.getElementById('main-header').classList.remove('free-mode-header');
  document.getElementById('header-logo-badge').classList.remove('free-badge');
  document.getElementById('header-logo-text').innerText = 'FAIRY';
  document.getElementById('main-tab-switch').style.display = 'flex';
  document.getElementById('free-chat-banner').style.display = 'none';
  currentRoom = '';
  switchChatRoom(lastMainRoom || 'daily');
}

function openFreeSettingsModal() {
  renderFreePluginSelectors();
  document.getElementById('free-setting-prompt').value = freeChatSettings.prompt || DEFAULT_FREE_PROMPT;
  renderFreeVideoTagRows(freeChatSettings.videoMap);
  document.getElementById('free-settings-modal').style.display = 'flex';
}
function closeFreeSettingsModal() { document.getElementById('free-settings-modal').style.display = 'none'; }

function renderFreeVideoTagRows(list) {
  const container = document.getElementById('free-video-tags-list');
  container.innerHTML = '';
  list.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'free-tag-row';
    row.innerHTML = `
      <div class="free-tag-top">
        <input type="text" class="ft-tag" value="${(item.tag || '').replace(/"/g, '&quot;')}" placeholder="감정태그">
        <input type="text" class="ft-file" value="${(item.file || '').replace(/"/g, '&quot;')}" placeholder="파일명 (H-1.mp4)">
        <button type="button" class="mini-action-btn" onclick="previewFreeVideoRow(this)" style="border-color:var(--cyan); color:var(--cyan);">▶</button>
        <button type="button" class="mini-action-btn" onclick="removeFreeVideoTagRow(this)" style="border-color:var(--danger); color:var(--danger);">✕</button>
      </div>
      <input type="text" class="ft-desc" value="${(item.desc || '').replace(/"/g, '&quot;')}" placeholder="AI가 이 태그를 출력할 상황 설명" style="font-size:0.78rem; padding:6px 8px;">
    `;
    container.appendChild(row);
  });
}

function addFreeVideoTagRow(tag = '', file = '', desc = '') {
  const currentRows = readFreeVideoRowsFromDom();
  const nextNum = currentRows.length + 1;
  currentRows.push({ tag: tag || `감정${nextNum}`, file: file || `H-${nextNum}.mp4`, desc: desc || '' });
  renderFreeVideoTagRows(currentRows);
}
function removeFreeVideoTagRow(btnEl) { btnEl.closest('.free-tag-row')?.remove(); }
function previewFreeVideoRow(btnEl) {
  const fileVal = btnEl.closest('.free-tag-row')?.querySelector('.ft-file')?.value.trim();
  if (fileVal) playBackgroundVideoFile(normalizeH0VideoPath(fileVal));
}
function readFreeVideoRowsFromDom() {
  return Array.from(document.querySelectorAll('#free-video-tags-list .free-tag-row')).map(r => ({
    tag: r.querySelector('.ft-tag').value.trim(),
    file: r.querySelector('.ft-file').value.trim(),
    desc: r.querySelector('.ft-desc').value.trim()
  })).filter(x => x.tag || x.file);
}
function saveFreeSettings() {
  freeChatSettings.prompt = document.getElementById('free-setting-prompt').value.trim() || DEFAULT_FREE_PROMPT;
  const parsedMap = readFreeVideoRowsFromDom().filter(x => x.tag && x.file);
  freeChatSettings.videoMap = parsedMap.length > 0 ? parsedMap : JSON.parse(JSON.stringify(DEFAULT_FREE_VIDEO_MAP));
  localStorage.setItem(STORAGE_KEY_FREE_SETTINGS, JSON.stringify(freeChatSettings));
  closeFreeSettingsModal();
  if (currentRoom === 'free' && freeChatSettings.videoMap[0]) setBackgroundByTag(freeChatSettings.videoMap[0].tag);
  alert('프리 채팅 설정이 저장되었습니다.');
}

async function syncGithubH0Videos() {
  const repoStr = (settings.githubRepo || 'friedwolf2223-a11y/fairy-hdd').trim();
  const btn = document.getElementById('btn-scan-h0');
  btn.disabled = true; btn.innerText = '스캔 중...';
  try {
    let treeData = null;
    for (const branch of ['main', 'master']) {
      const res = await fetch(`https://api.github.com/repos/${repoStr}/git/trees/${branch}?recursive=1`);
      if (res.ok) { treeData = await res.json(); break; }
    }
    if (!treeData?.tree) throw new Error('저장소를 읽을 수 없습니다.');
    const h0Videos = treeData.tree.filter(i => i.type === 'blob' && i.path.toLowerCase().startsWith('h-0/') && (i.path.toLowerCase().endsWith('.mp4') || i.path.toLowerCase().endsWith('.webm')));
    if (!h0Videos.length) return alert(`저장소(${repoStr})의 H-0/ 폴더에서 영상(.mp4)을 찾지 못했습니다.`);
    const currentRows = readFreeVideoRowsFromDom();
    const existing = new Set(currentRows.map(r => normalizeH0VideoPath(r.file).toLowerCase()));
    let added = 0;
    h0Videos.forEach(i => {
      const shortName = i.path.replace(/^H-0\//i, '');
      if (!existing.has(normalizeH0VideoPath(shortName).toLowerCase())) {
        const baseTag = shortName.replace(/\.(mp4|webm)$/i, '');
        currentRows.push({ tag: baseTag, file: shortName, desc: `${baseTag} 상황일 때 출력` });
        added++;
      }
    });
    renderFreeVideoTagRows(currentRows);
    alert(`H-0 스캔 완료. 신규 ${added}개 영상이 추가되었습니다.`);
  } catch (e) { alert('H-0 스캔 오류: ' + e.message); }
  finally { btn.disabled = false; btn.innerText = 'H-0 스캔'; }
}

function clearFreeChatHistory() {
  if (confirm('프리 채팅 대화 기록을 모두 비우시겠습니까?')) {
    freeChatHistory = [];
    localStorage.removeItem(STORAGE_KEY_FREE_CHAT);
    renderChatRoom();
  }
}

/* 배경 영상 전환 (메인 2종 vs 프리 채팅 H-0) */
function resolveVideoFileForTag(tag) {
  const cleanTag = (tag || '기본').trim();
  if (currentRoom === 'free') {
    const found = freeChatSettings.videoMap.find(m => m.tag.trim() === cleanTag);
    if (found) return normalizeH0VideoPath(found.file);
    return freeChatSettings.videoMap[0] ? normalizeH0VideoPath(freeChatSettings.videoMap[0].file) : '기본.mp4';
  }
  return MAIN_HANSIM_TAGS.has(cleanTag) ? '한심.mp4' : '기본.mp4';
}
function setBackgroundByTag(tag) { playBackgroundVideoFile(resolveVideoFileForTag(tag)); }
function playBackgroundVideoFile(fileName) {
  const encoded = encodeURI(fileName);
  if (encoded === currentVideoSrc) return;
  const v1 = document.getElementById('bg-video-1'), v2 = document.getElementById('bg-video-2');
  const nextVideo = activeLayer === 1 ? v2 : v1, currentVideo = activeLayer === 1 ? v1 : v2;
  nextVideo.src = encoded; nextVideo.load();
  if (!document.hidden) nextVideo.play().catch(() => {});
  nextVideo.oncanplay = () => {
    nextVideo.classList.add('active'); currentVideo.classList.remove('active');
    activeLayer = activeLayer === 1 ? 2 : 1; currentVideoSrc = encoded; nextVideo.oncanplay = null;
  };
  nextVideo.onerror = () => {
    const fb = encodeURI('기본.mp4');
    if (currentVideoSrc !== fb) { nextVideo.src = fb; nextVideo.load(); if (!document.hidden) nextVideo.play().catch(() => {}); currentVideoSrc = fb; }
  };
}

/* ============================================================
   6. 오디오 데크 (동기화, ID3, 플레이리스트, EQ, 가사 점프)
============================================================ */
async function syncGithubMusicLibrary() {
  const repoStr = (settings.githubRepo || '').trim();
  if (!repoStr) { alert('먼저 [SYS -> 시스템 설정]에서 GitHub 저장소를 입력해 주세요.'); openSettings(); return; }
  const btn = document.getElementById('github-sync-btn');
  btn.disabled = true; btn.innerText = '스캔 중...';
  try {
    let treeData = null;
    for (const branch of ['main', 'master']) {
      const res = await fetch(`https://api.github.com/repos/${repoStr}/git/trees/${branch}?recursive=1`);
      if (res.ok) { treeData = await res.json(); break; }
    }
    if (!treeData?.tree) throw new Error('저장소를 읽을 수 없습니다.');
    const mp3Files = treeData.tree.filter(i => i.type === 'blob' && i.path.toLowerCase().endsWith('.mp3'));
    if (!mp3Files.length) return alert('저장소에서 .mp3 파일을 찾지 못했습니다.');

    const validSet = new Set(mp3Files.map(i => i.path));
    const existingByFile = new Map();
    musicCollections.forEach(c => c.tracks.forEach(t => { if (!existingByFile.has(t.file)) existingByFile.set(t.file, t); }));

    let newCount = 0; const analyzed = new Map();
    for (const item of mp3Files) {
      if (existingByFile.has(item.path)) analyzed.set(item.path, existingByFile.get(item.path));
      else { newCount++; btn.innerText = `분석(${newCount})...`; analyzed.set(item.path, await buildTrackMetadataFromUrl(item.path)); }
    }

    const updated = musicCollections.map(c => ({ ...c, tracks: c.tracks.filter(t => validSet.has(t.file)).map(t => analyzed.get(t.file) || t) }));
    for (const item of mp3Files) {
      if (existingByFile.has(item.path)) continue;
      const parts = item.path.split('/');
      const folderName = (parts[0].toLowerCase() === 'music' && parts.length >= 3) ? parts[1] : '기본 플레이리스트';
      let col = updated.find(c => c.name === folderName);
      if (!col) { col = { id: Date.now() + Math.floor(Math.random() * 10000), name: folderName, cover: '사진1.jpg', tracks: [] }; updated.push(col); }
      col.tracks.push(analyzed.get(item.path));
    }

    musicCollections = updated;
    await saveCollectionsToStorage();
    renderLibraryView();
    if (playQueue.length === 0 && musicCollections[0]?.tracks.length > 0) {
      playQueue = musicCollections[0].tracks.map(t => ({ ...t, folderName: musicCollections[0].name }));
      queueIndex = 0; await loadCurrentQueueTrack(false);
    }
    alert(`오디오 동기화 완료 (총 ${mp3Files.length}곡, 신규 ${newCount}곡)`);
  } catch (e) { alert('동기화 오류: ' + e.message); }
  finally { btn.disabled = false; btn.innerText = '동기화'; }
}

async function buildTrackMetadataFromUrl(filePath) {
  const fileName = filePath.split('/').pop().replace(/\.mp3$/i, '');
  let fbArtist = '', fbTitle = fileName;
  if (fileName.includes(' - ')) { const i = fileName.indexOf(' - '); fbArtist = fileName.slice(0, i).trim(); fbTitle = fileName.slice(i + 3).trim(); }
  const id3 = await readId3TagsSafe(new URL(encodeURI(filePath), window.location.href).href);
  const title = id3.title?.trim() || fbTitle, artist = id3.artist?.trim() || fbArtist;
  const art = id3.art || await fetchItunesArtwork(artist, title) || '사진1.jpg';
  const lyricData = await fetchLrclibLyrics(artist, title);
  return {
    id: Date.now() + Math.floor(Math.random() * 100000), addedAt: Date.now(),
    title, artist, file: filePath, mood: inferMoodFromText(`${title} ${lyricData.plainLyrics}`),
    art, lyrics: lyricData.plainLyrics, syncedLyrics: lyricData.syncedLyrics, plays: 0, seconds: 0
  };
}

function blobToOriginalDataUrl(blob) {
  return new Promise((resolve) => {
    if (!blob) return resolve('');
    try {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    } catch (e) {
      resolve('');
    }
  });
}

function compressImageBlobToDataUrl(blob, maxSize = 256, quality = 0.84) {
  return new Promise((resolve) => {
    const u = URL.createObjectURL(blob), img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = maxSize; c.height = maxSize;
        const s = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - s)/2, (img.height - s)/2, s, s, 0, 0, maxSize, maxSize);
        URL.revokeObjectURL(u); resolve(c.toDataURL('image/jpeg', quality));
      } catch (e) { URL.revokeObjectURL(u); resolve(''); }
    };
    img.onerror = () => { URL.revokeObjectURL(u); resolve(''); };
    img.src = u;
  });
}

function resizeDataUrlForNotification(dataUrl, maxSize = 512, quality = 0.85) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const natW = img.naturalWidth || maxSize;
        const natH = img.naturalHeight || maxSize;
        const scale = Math.min(1, maxSize / Math.max(natW, natH));
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', quality));
      } catch (e) { resolve(''); }
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

function probeImageLoadable(url, timeoutMs = 2500) {
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    const timer = setTimeout(() => { if (!settled) { settled = true; resolve(false); } }, timeoutMs);
    img.onload = () => { if (!settled) { settled = true; clearTimeout(timer); resolve(true); } };
    img.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); resolve(false); } };
    img.src = url;
  });
}

function readId3TagsSafe(url) {
  return new Promise((resolve) => {
    if (!window.jsmediatags) return resolve({});
    let done = false; const tm = setTimeout(() => { if (!done) { done = true; resolve({}); } }, 6000);
    window.jsmediatags.read(url, {
      onSuccess: async (tag) => {
        if (done) return; done = true; clearTimeout(tm);
        const t = tag.tags || {}; let art = '';
        if (t.picture?.data) {
          try {
            // IndexedDB 저장용: 리사이즈/재압축 없이 MP3 내장 원본 앨범 커버 화질 유지
            art = await blobToOriginalDataUrl(new Blob([new Uint8Array(t.picture.data)], { type: t.picture.format || 'image/jpeg' }));
          } catch (e) {}
        }
        resolve({ title: t.title || '', artist: t.artist || '', art });
      },
      onError: () => { if (!done) { done = true; clearTimeout(tm); resolve({}); } }
    });
  });
}

async function fetchItunesArtwork(artist, title) {
  try {
    const d = await (await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(`${artist} ${title}`.trim())}&media=music&limit=1`)).json();
    const base = d.results?.[0]?.artworkUrl100;
    if (!base) return null;
    for (const size of ['1200x1200bb', '600x600bb', '300x300bb']) {
      const candidate = base.replace('100x100bb', size);
      if (await probeImageLoadable(candidate, 2200)) return candidate;
    }
    return base.replace('100x100bb', '600x600bb');
  } catch (e) { return null; }
}
async function fetchLrclibLyrics(artist, title) {
  try {
    const list = await (await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(`${artist} ${title}`.trim())}`)).json();
    if (Array.isArray(list) && list.length) {
      const best = list.find(i => i.syncedLyrics) || list[0];
      return { plainLyrics: best.plainLyrics || (best.syncedLyrics ? best.syncedLyrics.replace(/\[\d{2}:\d{2}\.\d{2,3}\]/g, '').trim() : ''), syncedLyrics: best.syncedLyrics ? parseLrcLines(best.syncedLyrics) : [] };
    }
  } catch (e) {}
  return { plainLyrics: '', syncedLyrics: [] };
}
function parseLrcLines(lrc) {
  const res = [], re = /\[(\d{2}):(\d{2})\.(\d{2,3})\](.*)/;
  for (const l of lrc.split('\n')) {
    const m = l.match(re);
    if (m && m[4].trim()) res.push({ time: parseInt(m[1],10)*60 + parseInt(m[2],10) + parseInt(m[3].padEnd(3,'0'),10)/1000, text: m[4].trim() });
  }
  return res.sort((a, b) => a.time - b.time);
}
function inferMoodFromText(text) {
  const lo = text.toLowerCase();
  if (lo.includes('zenless') || lo.includes('hollow') || lo.includes('san-z') || lo.includes('come alive')) return 'ZZZ/게임';
  if (lo.includes('run') || lo.includes('drive') || lo.includes('fire')) return '드라이브/운동';
  if (lo.includes('love') || lo.includes('dance') || lo.includes('party')) return '신남/텐션';
  if (lo.includes('기억') || lo.includes('시간') || lo.includes('추억')) return '추억';
  return '감성/새벽';
}

async function createNewPlaylistPrompt() {
  const name = prompt('새 모음집 이름:'); if (!name?.trim()) return;
  musicCollections.push({ id: Date.now(), name: name.trim(), cover: '사진1.jpg', tracks: [] });
  await saveCollectionsToStorage(); openFolderDetail(musicCollections.length - 1);
}
async function renameCurrentPlaylist() {
  if (currentDetailSmartTracks) return;
  const f = musicCollections[selectedFolderIndex]; if (!f) return;
  const n = prompt('새 이름:', f.name); if (!n?.trim() || n.trim() === f.name) return;
  const old = f.name; f.name = n.trim();
  playQueue.forEach(t => { if (t.folderName === old) t.folderName = f.name; });
  await saveCollectionsToStorage(); renderLibraryView(); renderQueueView();
}
async function deleteCurrentPlaylist() {
  if (currentDetailSmartTracks || musicCollections.length <= 1) return alert('삭제할 수 없습니다.');
  if (!confirm(`[${musicCollections[selectedFolderIndex].name}] 모음집을 삭제하시겠습니까?`)) return;
  musicCollections.splice(selectedFolderIndex, 1); selectedFolderIndex = 0; isFolderDetailOpen = false;
  await saveCollectionsToStorage(); renderLibraryView();
}

let pickerSelectedIds = new Set();
function openPlaylistTracksPicker() {
  if (currentDetailSmartTracks) return;
  const f = musicCollections[selectedFolderIndex]; if (!f) return;
  if (!getAllUniqueTracks().length) return alert('먼저 [동기화]를 실행해 주세요.');
  pickerSelectedIds = new Set(f.tracks.map(t => t.id));
  document.getElementById('playlist-picker-title').innerText = `PLAYLIST // ${f.name}`;
  document.getElementById('playlist-picker-search').value = '';
  renderPlaylistPickerList();
  document.getElementById('playlist-picker-modal').style.display = 'flex';
}
function closePlaylistTracksPicker() { document.getElementById('playlist-picker-modal').style.display = 'none'; }
function renderPlaylistPickerList() {
  const kw = document.getElementById('playlist-picker-search').value.trim().toLowerCase();
  const c = document.getElementById('playlist-picker-list'); c.innerHTML = '';
  getAllUniqueTracks().filter(t => !kw || (t.title||'').toLowerCase().includes(kw) || (t.artist||'').toLowerCase().includes(kw)).forEach(t => {
    const l = document.createElement('label');
    l.style.cssText = 'display:flex; align-items:center; gap:8px; background:#090B10; border:1px solid #2E374A; padding:7px 9px; border-radius:4px; color:#fff;';
    l.innerHTML = `<input type="checkbox" ${pickerSelectedIds.has(t.id)?'checked':''} style="width:17px; height:17px; accent-color:var(--lime);" onchange="togglePickerTrack(${t.id}, this.checked)"><img src="${t.art||'사진1.jpg'}" style="width:34px; height:34px; border-radius:4px; object-fit:cover;"><div style="flex:1; min-width:0;"><div style="font-size:0.82rem; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${t.title}</div><div style="font-size:0.68rem; color:#94A3B8;">${t.artist||'미상'}</div></div>`;
    c.appendChild(l);
  });
}
function togglePickerTrack(id, chk) { chk ? pickerSelectedIds.add(id) : pickerSelectedIds.delete(id); }
async function savePlaylistPickerSelection() {
  const f = musicCollections[selectedFolderIndex]; if (!f) return;
  const kept = f.tracks.filter(t => pickerSelectedIds.has(t.id)), keptIds = new Set(kept.map(t => t.id));
  f.tracks = [...kept, ...getAllUniqueTracks().filter(t => pickerSelectedIds.has(t.id) && !keptIds.has(t.id))];
  await saveCollectionsToStorage(); closePlaylistTracksPicker(); renderFolderDetailTracks();
}

function attachLongPressReorder(containerEl, getArrayFn, onCommitOrderFn) {
  containerEl.querySelectorAll('.track-card').forEach(cardEl => {
    let timer = null, dragging = false, sx = 0, sy = 0;
    const toast = document.getElementById('drag-reorder-toast');
    const startDrag = () => { dragging = true; cardEl.classList.add('dragging-active'); if (toast) toast.style.display = 'block'; if (navigator.vibrate) try { navigator.vibrate(25); } catch(e){} };
    const endDrag = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (dragging) {
        dragging = false; cardEl.classList.remove('dragging-active'); if (toast) toast.style.display = 'none';
        const arr = getArrayFn();
        onCommitOrderFn(Array.from(containerEl.querySelectorAll('.track-card')).map(el => arr[parseInt(el.dataset.index,10)]).filter(Boolean));
      }
    };
    const onStart = (x, y, tgt) => { if (tgt.closest('button')) return; sx = x; sy = y; timer = setTimeout(startDrag, tgt.closest('.drag-handle') ? 100 : 350); };
    const onMove = (x, y, prev) => {
      if (!dragging) { if (timer && (Math.abs(x-sx)>10 || Math.abs(y-sy)>10)) { clearTimeout(timer); timer = null; } return; }
      prev?.();
      for (const sib of containerEl.querySelectorAll('.track-card')) {
        if (sib === cardEl) continue;
        const r = sib.getBoundingClientRect();
        if (y >= r.top && y <= r.bottom) {
          const all = Array.from(containerEl.querySelectorAll('.track-card'));
          all.indexOf(cardEl) < all.indexOf(sib) ? sib.after(cardEl) : sib.before(cardEl);
          break;
        }
      }
    };
    cardEl.addEventListener('touchstart', e => { if (e.touches.length===1) onStart(e.touches[0].clientX, e.touches[0].clientY, e.target); }, { passive: true });
    cardEl.addEventListener('touchmove', e => { if (e.touches.length===1) onMove(e.touches[0].clientX, e.touches[0].clientY, () => e.preventDefault()); }, { passive: false });
    cardEl.addEventListener('touchend', endDrag); cardEl.addEventListener('touchcancel', endDrag);
    cardEl.addEventListener('mousedown', e => {
      if (e.button !== 0) return; onStart(e.clientX, e.clientY, e.target);
      const mm = me => onMove(me.clientX, me.clientY, () => me.preventDefault());
      const mu = () => { window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu); endDrag(); };
      window.addEventListener('mousemove', mm); window.addEventListener('mouseup', mu);
    });
  });
}

function openEditTrackMetaModal() {
  const t = playQueue[queueIndex]; if (!t) return alert('수정할 트랙이 없습니다.');
  document.getElementById('edit-track-title').value = t.title || '';
  document.getElementById('edit-track-artist').value = t.artist || '';
  document.getElementById('edit-track-mood').value = t.mood || '감성/새벽';
  document.getElementById('edit-track-modal').style.display = 'flex';
}
function closeEditTrackMetaModal() { document.getElementById('edit-track-modal').style.display = 'none'; }
async function saveAndAutoFetchTrackMeta() {
  const t = playQueue[queueIndex]; if (!t) return;
  const nt = document.getElementById('edit-track-title').value.trim() || t.title;
  const na = document.getElementById('edit-track-artist').value.trim();
  const nm = document.getElementById('edit-track-mood').value;
  const btn = document.getElementById('btn-auto-fetch-meta'); btn.disabled = true; btn.innerText = '검색 중...';
  const art = await fetchItunesArtwork(na, nt) || t.art || '사진1.jpg';
  const lyr = await fetchLrclibLyrics(na, nt);
  musicCollections.forEach(f => f.tracks.forEach(x => { if (x.id === t.id) Object.assign(x, { title: nt, artist: na, mood: nm, art, lyrics: lyr.plainLyrics, syncedLyrics: lyr.syncedLyrics }); }));
  await saveCollectionsToStorage();
  playQueue[queueIndex] = { ...t, title: nt, artist: na, mood: nm, art, lyrics: lyr.plainLyrics, syncedLyrics: lyr.syncedLyrics };
  await loadCurrentQueueTrack(false);
  btn.disabled = false; btn.innerText = '저장 + 커버·가사 검색'; closeEditTrackMetaModal();
}

function openFullLyricsModal() {
  const t = playQueue[queueIndex]; if (!t) return alert('재생 중인 트랙이 없습니다.');
  document.getElementById('full-lyrics-title').innerText = `LYRICS // ${t.title}${t.artist ? ' - '+t.artist : ''}`;
  const b = document.getElementById('full-lyrics-body'); b.innerHTML = '';
  if (t.syncedLyrics?.length) {
    t.syncedLyrics.forEach(l => {
      const r = document.createElement('div'); r.className = 'lyric-seek-line';
      r.innerHTML = `<span class="lyric-seek-time">[${formatTime(l.time)}]</span><span>${l.text}</span>`;
      r.onclick = () => { if (audio) { audio.currentTime = l.time; if (audio.paused) togglePlayPause(); updateLiveSyncedLyrics(l.time); } };
      b.appendChild(r);
    });
  } else b.textContent = t.lyrics || '등록된 가사가 없습니다.';
  document.getElementById('full-lyrics-modal').style.display = 'flex';
}
function closeFullLyricsModal() { document.getElementById('full-lyrics-modal').style.display = 'none'; }

async function initMusicSystem() {
  audio = document.getElementById('bgm-player');
  try { const s = await MusicStorageDB.get(); if (Array.isArray(s) && s.length) musicCollections = s; } catch(e) {}
  if (musicCollections[0]?.tracks.length) playQueue = musicCollections[0].tracks.map(t => ({ ...t, folderName: musicCollections[0].name }));
  buildChosungIndexBar(); await loadCurrentQueueTrack(false); setupMediaSessionHandlers(); startVisualizerLoop();

  let lastTick = 0;
  audio.addEventListener('timeupdate', () => {
    if (!isSeeking && audio.duration) {
      const rem = audio.duration - audio.currentTime;
      if (isCrossfade && rem <= 3.0 && rem > 0.15 && audio.duration > 10 && repeatMode !== 'one') { isCrossfadingOut = true; audio.volume = Math.max(0.15, rem / 3.0); }
      else if (!isCrossfadingOut && !FairyTtsEngine.isSpeaking && audio.volume < 1) audio.volume = 1;
      if (!document.hidden) {
        const pct = (audio.currentTime / audio.duration) * 100;
        document.getElementById('seek-bar').value = pct;
        const mpFill = document.getElementById('mp-progress-fill');
        if (mpFill) mpFill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
        document.getElementById('current-time-txt').innerText = formatTime(audio.currentTime);
        updateLiveSyncedLyrics(audio.currentTime);
      }
      if (!prefetchedCurrentTrack && audio.currentTime >= 5 && playQueue.length > 1) {
        prefetchedCurrentTrack = true;
        const nt = playQueue[(queueIndex + 1) % playQueue.length]; if (nt?.file) TrackBlobCache.prefetch(nt.file);
      }
    }
    if (!audio.paused && playQueue[queueIndex]) {
      const now = Date.now();
      if (lastTick && now - lastTick < 2000) addListeningSeconds(playQueue[queueIndex].id, (now - lastTick)/1000);
      lastTick = now;
      if (!trackCountedInCurrentPlay && audio.currentTime >= 8) { trackCountedInCurrentPlay = true; incrementTrackPlayCount(playQueue[queueIndex].id); }
    } else lastTick = 0;
  });
  audio.addEventListener('loadedmetadata', () => {
    document.getElementById('total-time-txt').innerText = formatTime(audio.duration);
    updateMediaSessionPosition();
    NativeMediaBridge.syncState();
  });
  audio.addEventListener('seeked', () => {
    updateMediaSessionPosition();
    NativeMediaBridge.syncState();
  });
  audio.addEventListener('play', () => {
    if (AudioDspEngine.currentPreset !== 'flat') AudioDspEngine.init(audio);
    else AudioDspEngine.resumeIfConnected();
    updatePlayStateUI(true);
    updateMediaSessionPosition();
    NativeMediaBridge.syncState(true);
    if (playQueue.length > 1) {
      const nextT = playQueue[(queueIndex + 1) % playQueue.length];
      if (nextT?.file) TrackBlobCache.prefetch(nextT.file);
    }
  });
  audio.addEventListener('pause', () => {
    if (!audio.ended) {
      updatePlayStateUI(false);
      updateMediaSessionPosition();
      NativeMediaBridge.syncState(false);
      if (statsDirty) { statsDirty = false; saveCollectionsToStorage(); }
    }
  });
  audio.addEventListener('stalled', async () => {
    if (userWantsPlaying && playQueue[queueIndex]) {
      const u = await TrackBlobCache.getPlayableUrl(playQueue[queueIndex].file);
      if (u.startsWith('blob:') && audio.src !== u) { const t = audio.currentTime; audio.src = u; audio.currentTime = t; audio.play().catch(() => {}); }
    }
  });
  audio.addEventListener('ended', async () => {
    isCrossfadingOut = false; audio.volume = FairyTtsEngine.isSpeaking ? 0.2 : 1.0;
    if (statsDirty) { statsDirty = false; saveCollectionsToStorage(); }
    if (sleepAfterCurrentTrack) {
      sleepAfterCurrentTrack = false;
      document.getElementById('sleep-timer-select').value = '0';
      userWantsPlaying = false;
      updatePlayStateUI(false);
      NativeMediaBridge.syncState(false);
      return;
    }
    if (repeatMode === 'one') {
      audio.currentTime = 0;
      trackCountedInCurrentPlay = false;
      AudioDspEngine.resumeIfConnected();
      audio.play().catch(() => {});
      NativeMediaBridge.syncState(true);
    } else if (isShuffle && playQueue.length > 1) {
      let n = Math.floor(Math.random()*playQueue.length);
      if (n === queueIndex) n = (queueIndex+1)%playQueue.length;
      queueIndex = n;
      await loadCurrentQueueTrack(true);
    } else if (queueIndex < playQueue.length - 1) {
      queueIndex++;
      await loadCurrentQueueTrack(true);
    } else if (repeatMode === 'all' && playQueue.length) {
      queueIndex = 0;
      await loadCurrentQueueTrack(true);
    } else {
      userWantsPlaying = false;
      updatePlayStateUI(false);
      NativeMediaBridge.syncState(false);
    }
  });
}

function applyEqPreset(p) { AudioDspEngine.currentPreset = p; if (p !== 'flat' || AudioDspEngine.connected) { AudioDspEngine.init(audio); AudioDspEngine.setPreset(p); } }
function toggleCrossfadeMode() { isCrossfade = !isCrossfade; const b = document.getElementById('crossfade-toggle-btn'); b.innerText = isCrossfade ? 'FADE: ON' : 'FADE: OFF'; b.classList.toggle('active', isCrossfade); }
function setSleepTimer(v) {
  if (sleepTimerId) { clearTimeout(sleepTimerId); sleepTimerId = null; }
  sleepAfterCurrentTrack = (v === 'track');
  const m = parseInt(v, 10);
  if (m > 0) sleepTimerId = setTimeout(() => { if (audio && !audio.paused) { userWantsPlaying = false; audio.pause(); updatePlayStateUI(false); } document.getElementById('sleep-timer-select').value = '0'; }, m * 60000);
}

function updateLiveSyncedLyrics(ct) {
  const t = playQueue[queueIndex], p = document.getElementById('lyric-prev-txt'), c = document.getElementById('lyric-curr-txt'), n = document.getElementById('lyric-next-txt'), b = document.getElementById('mcb-lyric-txt');
  if (!t?.syncedLyrics?.length) {
    c.innerText = t?.lyrics ? '일반 가사 보유 (터치해 보기)' : '싱크 가사 없음'; p.innerText = ''; n.innerText = '';
    if (b && t) b.innerText = t.lyrics ? `${t.lyrics.split('\n')[0]}` : '가사 스트림 없음'; return;
  }
  const lines = t.syncedLyrics; let idx = -1;
  for (let i = 0; i < lines.length; i++) { if (ct >= lines[i].time) idx = i; else break; }
  p.innerText = idx > 0 ? lines[idx-1].text : '';
  c.innerText = idx === -1 ? '(전주 진행 중...)' : lines[idx].text;
  n.innerText = lines[idx+1]?.text || '';
  if (b) b.innerText = `${idx === -1 ? (lines[0]?.text || '전주 중...') : lines[idx].text}`;
}

function openMusicScreen() { document.getElementById('app').style.display = 'none'; document.getElementById('music-screen').style.display = 'flex'; renderLibraryView(); renderQueueView(); renderStatsView(); }
function closeMusicScreen() { document.getElementById('music-screen').style.display = 'none'; document.getElementById('app').style.display = 'flex'; updateFloatingMiniPlayer(); }
function switchMusicTab(tab) {
  ['now','library','queue','ai-stats'].forEach(t => { document.getElementById(`ms-tab-${t}`).style.display = t === tab ? 'flex' : 'none'; document.getElementById(`ms-nav-${t}`).classList.toggle('active', t === tab); });
  if (tab === 'library') renderLibraryView(); if (tab === 'queue') renderQueueView(); if (tab === 'ai-stats') renderStatsView();
}
function updateFloatingMiniPlayer() {
  const bar = document.getElementById('mini-player-bar'); if (!bar) return;
  if (!playQueue.length || currentRoom === 'music') { bar.style.display = 'none'; return; }
  const t = playQueue[queueIndex]; bar.style.display = 'flex';
  document.getElementById('mp-disc-img').src = t.art || '사진1.jpg';
  document.getElementById('mp-track-text').innerText = `${t.title}${t.artist ? ' - '+t.artist : ''}`;
}

async function loadCurrentQueueTrack(autoPlay = false) {
  trackCountedInCurrentPlay = false; prefetchedCurrentTrack = false; isCrossfadingOut = false;
  if (audio) audio.volume = FairyTtsEngine.isSpeaking ? 0.2 : 1.0;
  if (!playQueue.length) { updateFloatingMiniPlayer(); return; }
  if (queueIndex >= playQueue.length) queueIndex = 0;
  const t = getSyncedTrackById(playQueue[queueIndex].id) || playQueue[queueIndex];
  playQueue[queueIndex] = { ...playQueue[queueIndex], ...t };
  document.getElementById('current-track-title').innerText = t.title;
  document.getElementById('current-track-artist').innerText = t.artist || '아티스트 미상';
  document.getElementById('np-folder-badge').innerText = t.folderName || '플레이리스트';
  document.getElementById('np-mood-badge').innerText = `#${t.mood || '감성/새벽'}`;
  document.getElementById('np-playcount-badge').innerText = `PLAY ${t.plays || 0}`;
  document.getElementById('np-cover-img').src = t.art || '사진1.jpg';
  document.getElementById('mcb-cover-img').src = t.art || '사진1.jpg';
  document.getElementById('mcb-title-txt').innerText = `${t.title}${t.artist ? ' - '+t.artist : ''}`;
  updateFloatingMiniPlayer();

  const syncUrl = TrackBlobCache.getSyncUrl(t.file);
  const playableUrl = syncUrl || (document.hidden ? encodeURI(t.file) : await TrackBlobCache.getPlayableUrl(t.file));
  if (!syncUrl) TrackBlobCache.prefetch(t.file);
  audio.src = playableUrl;
  audio.load();
  updateMediaSessionMetadata(t);
  updateLiveSyncedLyrics(0);
  if (autoPlay) {
    userWantsPlaying = true;
    if (AudioDspEngine.currentPreset !== 'flat') AudioDspEngine.init(audio);
    else AudioDspEngine.resumeIfConnected();
    NativeMediaBridge.syncState(true);
    const attemptPlay = (retry = 0) => {
      audio.play().then(() => {
        updatePlayStateUI(true);
        NativeMediaBridge.syncState(true);
      }).catch(() => {
        if (retry < 3 && userWantsPlaying) {
          setTimeout(() => attemptPlay(retry + 1), retry === 0 ? 350 : 900);
        } else {
          updatePlayStateUI(false);
          NativeMediaBridge.syncState(false);
        }
      });
    };
    attemptPlay(0);
  } else {
    updatePlayStateUI(!audio.paused);
  }
  renderQueueView();
}

function togglePlayPause() {
  if (!playQueue.length) return alert('재생할 트랙이 없습니다. [동기화]를 실행해 주세요.');
  if (audio.paused) { userWantsPlaying = true; if (AudioDspEngine.currentPreset !== 'flat') AudioDspEngine.init(audio); else AudioDspEngine.resumeIfConnected(); if (!audio.src || audio.src === window.location.href) return loadCurrentQueueTrack(true); audio.play().then(() => { updatePlayStateUI(true); NativeMediaBridge.syncState(true); }).catch(() => {}); }
  else { userWantsPlaying = false; audio.pause(); updatePlayStateUI(false); }
}
function updatePlayStateUI(p) {
  const playSvg = `<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>`;
  const pauseSvg = `<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4.5v16H6V4zm7.5 0H18v16h-4.5V4z"/></svg>`;
  const smPlay = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>`;
  const smPause = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4.5v16H6V4zm7.5 0H18v16h-4.5V4z"/></svg>`;
  document.getElementById('play-pause-btn').innerHTML = p ? pauseSvg : playSvg;
  document.getElementById('mcb-play-btn').innerHTML = p ? smPause : smPlay;
  document.getElementById('mp-play-btn').innerHTML = p ? smPause : smPlay;
  const cas = document.getElementById('mp-cassette-svg');
  if (cas) cas.classList.toggle('spinning', p);
  document.getElementById('mp-disc-img').classList.toggle('spinning', p);
  document.getElementById('turntable-vinyl').classList.toggle('spinning', p);
  document.getElementById('turntable-tonearm').classList.toggle('active', p);
  document.getElementById('header-music-btn').classList.toggle('playing', p);
  document.getElementById('header-music-status').innerText = p ? 'ON' : 'OFF';
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = p ? 'playing' : 'paused';
}
function playNextTrack() { if (!playQueue.length) return; queueIndex = (isShuffle && playQueue.length > 1) ? Math.floor(Math.random()*playQueue.length) : (queueIndex+1)%playQueue.length; loadCurrentQueueTrack(true); }
function playPrevTrack() { if (!playQueue.length) return; if (audio.currentTime > 3) { audio.currentTime = 0; return; } queueIndex = (queueIndex-1+playQueue.length)%playQueue.length; loadCurrentQueueTrack(true); }
function toggleShuffleMode() { isShuffle = !isShuffle; const b = document.getElementById('shuffle-mode-btn'); b.innerText = isShuffle ? 'SHUF ON' : 'SHUF OFF'; b.classList.toggle('active', isShuffle); }
function toggleRepeatMode() { const b = document.getElementById('repeat-mode-btn'); repeatMode = repeatMode==='all'?'one':(repeatMode==='one'?'none':'all'); b.innerText = repeatMode==='one'?'ONE':(repeatMode==='none'?'SEQ':'ALL'); b.classList.toggle('active', repeatMode!=='none'); }
function formatTime(s) { return isNaN(s) ? '0:00' : `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`; }
function handleSeekInput() { isSeeking = true; if (audio.duration) document.getElementById('current-time-txt').innerText = formatTime((document.getElementById('seek-bar').value/100)*audio.duration); }
function handleSeekChange() { if (audio.duration) audio.currentTime = (document.getElementById('seek-bar').value/100)*audio.duration; isSeeking = false; }

function setupMediaSessionHandlers() {
  if (!('mediaSession' in navigator)) return;
  try { navigator.mediaSession.setActionHandler('play', togglePlayPause); navigator.mediaSession.setActionHandler('pause', togglePlayPause); navigator.mediaSession.setActionHandler('previoustrack', playPrevTrack); navigator.mediaSession.setActionHandler('nexttrack', playNextTrack); } catch(e) {}
}
function updateMediaSessionMetadata(t) {
  if (!('mediaSession' in navigator) || !t) return;
  try {
    let u = t.art || '사진1.jpg';
    if (u.startsWith('data:') && u.length > 400000) u = new URL('사진1.jpg', window.location.href).href; else if (!u.startsWith('data:') && !u.startsWith('http')) u = new URL(u, window.location.href).href;
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist || 'Fairy Audio', album: t.folderName || 'RANDOM PLAY', artwork: [{ src: u, sizes: '512x512', type: 'image/jpeg' }] });
  } catch(e) {}
}
function updateMediaSessionPosition() {
  if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
  try { if (audio.duration && !isNaN(audio.duration)) navigator.mediaSession.setPositionState({ duration: audio.duration, playbackRate: audio.playbackRate || 1, position: Math.min(audio.currentTime, audio.duration) }); } catch(e) {}
}
function startVisualizerLoop() {
  const cv = document.getElementById('audio-visualizer'), ctx = cv.getContext('2d'); let ph = 0;
  (function draw() {
    requestAnimationFrame(draw);
    if (document.hidden || document.getElementById('music-screen').style.display !== 'flex') return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    const isPlaying = !!(audio && !audio.paused);
    ph += isPlaying ? 0.15 : 0.035;
    const cols = 30, gapX = 3, gapY = 2, segH = 4, maxRows = Math.floor((cv.height - 2) / (segH + gapY));
    const colW = (cv.width - gapX * (cols + 1)) / cols;
    for (let i = 0; i < cols; i++) {
      const wave = isPlaying
        ? (0.28 + 0.72 * Math.abs(Math.sin(ph + i * 0.42) * Math.cos(ph * 0.65 - i * 0.18)))
        : (0.16 + 0.14 * Math.abs(Math.sin(ph + i * 0.32)));
      const activeRows = Math.max(1, Math.min(maxRows, Math.round(wave * maxRows)));
      const x = gapX + i * (colW + gapX);
      for (let r = 0; r < activeRows; r++) {
        const y = cv.height - 2 - (r + 1) * segH - r * gapY;
        ctx.fillStyle = i < Math.floor(cols * 0.56)
          ? (r >= maxRows - 1 ? '#F4F5F0' : uiTheme.lime)
          : (r >= maxRows - 1 ? '#F4F5F0' : uiTheme.cyan);
        ctx.fillRect(x, y, colW, segH);
      }
    }
  })();
}

function triggerCoverPicker(tgt) { coverPickerTarget = tgt; document.getElementById('cover-file-input').click(); }
function handleCoverImageSelected(e) {
  const f = e.target.files?.[0]; if (!f) return;
  blobToOriginalDataUrl(f).then(u => {
    if (!u) return;
    if (coverPickerTarget === 'track' && playQueue[queueIndex]) {
      updateTrackProperty(playQueue[queueIndex].id, 'art', u); playQueue[queueIndex].art = u;
      document.getElementById('np-cover-img').src = u; document.getElementById('mcb-cover-img').src = u; document.getElementById('mp-disc-img').src = u;
      updateMediaSessionMetadata(playQueue[queueIndex]);
      NativeMediaBridge.syncState();
    } else if (coverPickerTarget === 'folder' && musicCollections[selectedFolderIndex]) {
      musicCollections[selectedFolderIndex].cover = u; saveCollectionsToStorage(); renderLibraryView();
    }
  }); e.target.value = '';
}

function switchLibrarySubMode(m) {
  const f = m === 'folders';
  document.getElementById('lib-btn-folders').classList.toggle('active', f); document.getElementById('lib-btn-all').classList.toggle('active', !f);
  document.getElementById('lib-folders-section').style.display = f ? 'flex' : 'none'; document.getElementById('lib-all-section').style.display = f ? 'none' : 'flex';
  renderLibraryView();
}
function getSmartPlaylists() {
  const all = getAllUniqueTracks();
  return [
    { key: 'top10', name: 'TOP 10 최애곡 (자동)', tracks: [...all].filter(t => t.plays > 0).sort((a,b) => b.plays - a.plays).slice(0, 10) },
    { key: 'recent', name: '최근 동기화 트랙 (자동)', tracks: [...all].sort((a,b) => (b.addedAt||b.id)-(a.addedAt||a.id)).slice(0, 12) },
    { key: 'unplayed', name: '미청취 아카이브 (자동)', tracks: all.filter(t => !(t.plays > 0)) }
  ];
}
function renderLibraryView() {
  if (document.getElementById('lib-btn-folders').classList.contains('active')) isFolderDetailOpen ? renderFolderDetailTracks() : renderFoldersGrid();
  else renderAllTracksFiltered();
}
function renderFoldersGrid() {
  document.getElementById('folders-top-bar').style.display = 'flex';
  document.getElementById('folder-detail-header').style.display = 'none';
  document.getElementById('folder-tracks-container').style.display = 'none';
  const c = document.getElementById('folders-list-container'); c.style.display = 'flex'; c.innerHTML = '';
  getSmartPlaylists().forEach(sp => {
    c.innerHTML += `<div class="folder-card smart-folder"><div style="display:flex; align-items:center; gap:10px; flex:1; cursor:pointer;" onclick="openSmartFolderDetail('${sp.key}')"><div style="width:44px; height:44px; background:#0C0E14; border:2px solid var(--cyan); display:flex; align-items:center; justify-content:center; color:var(--cyan); flex-shrink:0;"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z"/></svg></div><div><div style="font-weight:800; font-size:0.86rem; color:var(--cyan);">${sp.name}</div><div style="font-size:0.7rem; color:#8E99AD; font-family:var(--font-mono);">${sp.tracks.length} TRACKS</div></div></div><button class="mini-action-btn" onclick="playSmartFolder('${sp.key}')" style="border-color:var(--lime); color:var(--lime);">재생</button></div>`;
  });
  musicCollections.forEach((f, idx) => {
    c.innerHTML += `<div class="folder-card"><div style="display:flex; align-items:center; gap:10px; flex:1; cursor:pointer;" onclick="openFolderDetail(${idx})"><img class="folder-thumb" src="${f.cover||'사진1.jpg'}"><div><div style="font-weight:900; font-size:0.88rem;">${f.name}</div><div style="font-size:0.7rem; color:var(--lime); font-family:var(--font-mono);">${f.tracks.length} TRACKS</div></div></div><button class="mini-action-btn" onclick="playEntireFolder(${idx})" style="border-color:var(--cyan); color:var(--cyan);">재생</button></div>`;
  });
}
function openFolderDetail(i) { selectedFolderIndex = i; currentDetailSmartTracks = null; isFolderDetailOpen = true; renderFolderDetailTracks(); }
function openSmartFolderDetail(k) { const sp = getSmartPlaylists().find(s => s.key === k); if (!sp) return; currentDetailSmartTracks = sp.tracks; currentDetailTitle = sp.name; isFolderDetailOpen = true; renderFolderDetailTracks(); }
function closeFolderDetail() { isFolderDetailOpen = false; currentDetailSmartTracks = null; renderFoldersGrid(); }
function playSmartFolder(k) { const sp = getSmartPlaylists().find(s => s.key === k); if (!sp?.tracks.length) return; playQueue = sp.tracks.map(t => ({ ...t, folderName: sp.name })); queueIndex = 0; loadCurrentQueueTrack(true); switchMusicTab('now'); }
function playCurrentDetailFolder() {
  if (currentDetailSmartTracks) { if (!currentDetailSmartTracks.length) return; playQueue = currentDetailSmartTracks.map(t => ({ ...t, folderName: currentDetailTitle })); queueIndex = 0; loadCurrentQueueTrack(true); switchMusicTab('now'); }
  else playEntireFolder(selectedFolderIndex);
}
function renderFolderDetailTracks() {
  const isSmart = !!currentDetailSmartTracks;
  const folder = isSmart ? { name: currentDetailTitle, tracks: currentDetailSmartTracks, cover: '사진1.jpg' } : musicCollections[selectedFolderIndex];
  if (!folder) return closeFolderDetail();
  document.getElementById('folders-top-bar').style.display = 'none';
  document.getElementById('folders-list-container').style.display = 'none';
  document.getElementById('folder-detail-header').style.display = 'flex';
  document.getElementById('folder-detail-title').innerText = `${folder.name} (${folder.tracks.length}곡)`;
  ['btn-folder-edit-tracks','btn-folder-rename','btn-folder-cover','btn-folder-delete'].forEach(id => document.getElementById(id).style.display = isSmart ? 'none' : 'inline-block');
  const c = document.getElementById('folder-tracks-container'); c.style.display = 'flex'; c.innerHTML = '';
  if (!folder.tracks.length) { c.innerHTML = '<div style="color:#64748B; font-size:0.8rem; text-align:center; padding:24px 0;">수록곡이 없습니다.</div>'; return; }
  const curId = playQueue[queueIndex]?.id;
  folder.tracks.forEach((t, idx) => {
    const d = document.createElement('div'); d.className = `track-card ${t.id===curId?'playing':''}`; d.dataset.index = idx;
    d.innerHTML = `${!isSmart?'<span class="drag-handle" aria-label="순서 이동"><svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor"><rect x="1" y="2.2" width="12" height="1.8"/><rect x="1" y="6.1" width="12" height="1.8"/><rect x="1" y="10" width="12" height="1.8"/></svg></span>':''}<img class="track-thumb" src="${t.art||folder.cover||'사진1.jpg'}"><div class="track-info-col" onclick="playDetailTrackAt(${idx})"><div class="track-name-txt">${t.title}</div><div class="track-sub-txt">${t.artist||'미상'}</div></div><button class="mini-action-btn" onclick="enqueueTrackNext(${t.id})">+대기열</button>${!isSmart?`<button onclick="removeTrackFromFolder(${selectedFolderIndex},${idx})" style="background:none; border:none; color:var(--danger); font-weight:900; cursor:pointer; padding:2px 4px;">✕</button>`:''}`;
    c.appendChild(d);
  });
  if (!isSmart) attachLongPressReorder(c, () => musicCollections[selectedFolderIndex].tracks, async r => { musicCollections[selectedFolderIndex].tracks = r; await saveCollectionsToStorage(); renderFolderDetailTracks(); });
}
function playDetailTrackAt(idx) {
  if (currentDetailSmartTracks) { playQueue = currentDetailSmartTracks.map(t => ({ ...t, folderName: currentDetailTitle })); queueIndex = idx; loadCurrentQueueTrack(true); switchMusicTab('now'); }
  else playFromFolderAt(selectedFolderIndex, idx);
}
async function removeTrackFromFolder(fi, ti) { musicCollections[fi].tracks.splice(ti, 1); await saveCollectionsToStorage(); renderFolderDetailTracks(); }
function playEntireFolder(fi) { const f = musicCollections[fi]; if (!f?.tracks.length) return; playQueue = f.tracks.map(t => ({ ...t, folderName: f.name })); queueIndex = 0; loadCurrentQueueTrack(true); switchMusicTab('now'); }
function playFromFolderAt(fi, ti) { const f = musicCollections[fi]; playQueue = f.tracks.map(t => ({ ...t, folderName: f.name })); queueIndex = ti; loadCurrentQueueTrack(true); switchMusicTab('now'); }

const CHOSUNG_LIST = ['ㄱ','ㄴ','ㄷ','ㄹ','ㅁ','ㅂ','ㅅ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ','A','C','H','O','R','S','#'];
function getInitialChosung(s) {
  if (!s) return '#'; const ch = s.trim()[0], code = ch.charCodeAt(0);
  if (code >= 0xAC00 && code <= 0xD7A3) return ['ㄱ','ㄱ','ㄴ','ㄷ','ㄷ','ㄹ','ㅁ','ㅂ','ㅂ','ㅅ','ㅅ','ㅇ','ㅈ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'][Math.floor((code-0xAC00)/588)];
  const u = ch.toUpperCase(); return (u >= 'A' && u <= 'Z') ? u : '#';
}
function buildChosungIndexBar() {
  const b = document.getElementById('chosung-bar'); b.innerHTML = '';
  CHOSUNG_LIST.forEach(c => { const s = document.createElement('span'); s.className = 'chosung-char'; s.innerText = c; s.onclick = () => document.querySelector(`[data-chosung="${c}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); b.appendChild(s); });
}
function setMoodFilter(m) { currentMoodFilter = m; document.querySelectorAll('.mood-chip').forEach(b => b.classList.toggle('active', b.innerText === `#${m}`)); renderAllTracksFiltered(); }
function getAllUniqueTracks() { const m = new Map(); musicCollections.forEach(f => f.tracks.forEach(t => { if (!m.has(t.id)) m.set(t.id, { ...t, folderName: f.name }); })); return Array.from(m.values()); }
function renderAllTracksFiltered() {
  const c = document.getElementById('all-tracks-list'); c.innerHTML = '';
  const kw = (document.getElementById('all-tracks-search')?.value || '').trim().toLowerCase();
  let tracks = getAllUniqueTracks();
  if (currentMoodFilter !== '전체') tracks = tracks.filter(t => (t.mood || '감성/새벽') === currentMoodFilter);
  if (kw) tracks = tracks.filter(t => (t.title||'').toLowerCase().includes(kw) || (t.artist||'').toLowerCase().includes(kw) || (t.lyrics||'').toLowerCase().includes(kw));
  tracks.sort((a,b) => a.title.localeCompare(b.title, 'ko'));
  if (!tracks.length) { c.innerHTML = '<div style="color:#64748B; font-size:0.8rem; text-align:center; padding:24px 0;">일치하는 트랙이 없습니다.</div>'; return; }
  const curId = playQueue[queueIndex]?.id, seen = new Set();
  tracks.forEach((t, idx) => {
    const ch = getInitialChosung(t.title), d = document.createElement('div'); d.className = `track-card ${t.id===curId?'playing':''}`;
    if (!seen.has(ch)) { d.setAttribute('data-chosung', ch); seen.add(ch); }
    d.innerHTML = `<img class="track-thumb" src="${t.art||'사진1.jpg'}"><div class="track-info-col" onclick="playFilteredListAt(${idx})"><div class="track-name-txt">${t.title}</div><div class="track-sub-txt">${t.artist||'미상'} · #${t.mood||'감성'}</div></div><button class="mini-action-btn" onclick="enqueueTrackNext(${t.id})">+대기열</button>`;
    c.appendChild(d);
  });
  window._currentFilteredTracks = tracks;
}
function playFilteredListAt(i) { if (!window._currentFilteredTracks) return; playQueue = window._currentFilteredTracks.map(t => ({ ...t })); queueIndex = i; loadCurrentQueueTrack(true); switchMusicTab('now'); }
function enqueueTrackNext(id) { const t = getSyncedTrackById(id); if (!t) return; playQueue.splice(playQueue.length ? queueIndex+1 : 0, 0, { ...t }); TrackBlobCache.prefetch(t.file); if (playQueue.length===1) loadCurrentQueueTrack(true); renderQueueView(); alert(`[${t.title}] 대기열 추가 완료`); }
function renderQueueView() {
  const c = document.getElementById('queue-list-container'); document.getElementById('queue-count-txt').innerText = playQueue.length; c.innerHTML = '';
  if (!playQueue.length) { c.innerHTML = '<div style="color:#64748B; font-size:0.8rem; text-align:center; padding:24px 0;">대기열이 비어 있습니다.</div>'; return; }
  playQueue.forEach((t, idx) => {
    const isCur = idx === queueIndex, d = document.createElement('div'); d.className = `track-card ${isCur?'playing':''}`; d.dataset.index = idx;
    d.innerHTML = `<span class="drag-handle" aria-label="순서 이동"><svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor"><rect x="1" y="2.2" width="12" height="1.8"/><rect x="1" y="6.1" width="12" height="1.8"/><rect x="1" y="10" width="12" height="1.8"/></svg></span><span style="font-size:0.7rem; font-family:var(--font-mono); font-weight:700; color:${isCur?'var(--lime)':'#64748B'}; width:20px; text-align:center;">${isCur?'NOW':String(idx+1).padStart(2,'0')}</span><div class="track-info-col" onclick="queueIndex=${idx}; loadCurrentQueueTrack(true);"><div class="track-name-txt">${t.title}</div><div class="track-sub-txt">${t.artist||t.folderName||''}</div></div><button onclick="removeFromQueue(${idx})" style="background:none; border:none; color:var(--danger); font-weight:900; cursor:pointer; padding:2px 4px;">✕</button>`;
    c.appendChild(d);
  });
  attachLongPressReorder(c, () => playQueue, r => { const cur = playQueue[queueIndex]; playQueue = r; if (cur) { const ni = playQueue.findIndex(x => x === cur || x.id === cur.id); if (ni !== -1) queueIndex = ni; } renderQueueView(); });
}
function removeFromQueue(i) { playQueue.splice(i, 1); if (i < queueIndex) queueIndex--; else if (queueIndex >= playQueue.length) queueIndex = Math.max(0, playQueue.length-1); renderQueueView(); }
function resetQueueToCurrentFolder() { const f = musicCollections[selectedFolderIndex] || musicCollections[0]; if (!f) return; playQueue = f.tracks.map(t => ({ ...t, folderName: f.name })); queueIndex = 0; loadCurrentQueueTrack(true); }

function getSyncedTrackById(id) { for (const f of musicCollections) { const x = f.tracks.find(t => t.id === id); if (x) return { ...x, folderName: f.name }; } return null; }
function updateTrackProperty(id, k, v) { musicCollections.forEach(f => f.tracks.forEach(t => { if (t.id === id) t[k] = v; })); saveCollectionsToStorage(); }
function incrementTrackPlayCount(id) { musicCollections.forEach(f => f.tracks.forEach(t => { if (t.id === id) t.plays = (t.plays||0)+1; })); statsDirty = true; const c = getSyncedTrackById(id); if (c) document.getElementById('np-playcount-badge').innerText = `PLAY ${c.plays}`; }
function addListeningSeconds(id, s) { musicCollections.forEach(f => f.tracks.forEach(t => { if (t.id === id) t.seconds = (t.seconds||0)+s; })); statsDirty = true; }
function renderStatsView() {
  const tracks = getAllUniqueTracks(); let tp = 0, ts = 0;
  tracks.forEach(t => { tp += (t.plays||0); ts += (t.seconds||0); });
  document.getElementById('stat-total-plays').innerText = `${tp}회`; document.getElementById('stat-total-mins').innerText = `${Math.floor(ts/60)}분`;
  const sorted = [...tracks].sort((a,b) => (b.plays||0)-(a.plays||0)).slice(0, 10); window._topFavoriteTracks = sorted;
  const maxP = Math.max(1, sorted[0]?.plays || 1), c = document.getElementById('top-tracks-container'); c.innerHTML = '';
  if (!sorted.length) { c.innerHTML = '<div style="color:#64748B; font-size:0.78rem; text-align:center; padding:12px 0;">동기화된 트랙 없음</div>'; return; }
  sorted.forEach((t, idx) => { c.innerHTML += `<div class="stat-row"><span class="stat-rank">${idx+1}</span><div style="flex:1; min-width:0; cursor:pointer;" onclick="playQueue=[getSyncedTrackById(${t.id})]; queueIndex=0; loadCurrentQueueTrack(true); switchMusicTab('now');"><div style="display:flex; justify-content:space-between; font-size:0.8rem; font-weight:700;"><span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${t.title}</span><span style="color:var(--cyan);">${t.plays||0}회</span></div><div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${Math.round(((t.plays||0)/maxP)*100)}%;"></div></div></div></div>`; });
}
function playTopFavoriteTracks() { if (!window._topFavoriteTracks?.length) return; playQueue = window._topFavoriteTracks.map(t => ({ ...t })); queueIndex = 0; loadCurrentQueueTrack(true); switchMusicTab('now'); }

function sendAiDjToAudioChat(promptText) {
  closeMusicScreen();
  if (currentRoom === 'free') exitFreeChatMode();
  switchChatRoom('music');
  document.getElementById('user-input').value = promptText;
  sendMessage();
}
async function saveCollectionsToStorage() { try { await MusicStorageDB.set(musicCollections); } catch(e) {} }

/* ============================================================
   7. 채팅방 전환 & Gemini 메시지 송수신
============================================================ */
function switchChatRoom(room) {
  if (room === 'sched') room = 'daily';
  if (currentRoom === room) return;
  currentRoom = room;
  if (room !== 'free') lastMainRoom = room;
  document.getElementById('tab-btn-daily').classList.toggle('active', room === 'daily');
  document.getElementById('tab-btn-music').classList.toggle('active', room === 'music');
  document.getElementById('music-chat-banner').style.display = room === 'music' ? 'flex' : 'none';
  document.getElementById('music-quick-actions').style.display = room === 'music' ? 'flex' : 'none';
  document.getElementById('quest-status-banner').style.display = room === 'daily' ? 'flex' : 'none';
  updateFloatingMiniPlayer();

  const inp = document.getElementById('user-input');
  inp.placeholder = room === 'daily'
    ? '마스터, 대화나 일정(의뢰)을 입력하십시오...'
    : '예: 신나는 노래 틀어줘 / 지금 곡 가사 번역해줘';
  renderChatRoom();
  if (room === 'daily') updateQuestBanner();
  setBackgroundByTag('기본');
}

function triggerMusicChatAction(type) {
  if (type === 'dj') {
    if (!getAllUniqueTracks().length) return alert('먼저 오디오 데크에서 [동기화]로 음원을 불러와 주세요.');
    document.getElementById('user-input').value = '지금 시간대와 분위기에 어울리는 곡 3~5개 추천해서 대기열에 추가하고 틀어줘.';
    sendMessage();
    return;
  }
  const t = playQueue[queueIndex]; if (!t) return alert('먼저 재생할 트랙을 선택하거나 페어리에게 노래를 틀어달라고 말씀해 주세요.');
  const map = {
    translate: `[${t.title}${t.artist?' - '+t.artist:''}]의 가사를 자연스럽게 번역하고 핵심 맥락을 분석해 주십시오.`,
    react: `[${t.title}]의 가사와 분위기에 대한 페어리의 솔직한 감상평을 브리핑해 주십시오.`,
    prescribe: `[${t.title}] 가사 중 오늘 마스터에게 가장 유용한 한 구절을 뽑아 브리핑해 주십시오.`,
    quiz: `[${t.title}] 가사 일부를 빈칸(OOO)으로 뚫어 퀴즈를 출제해 주십시오.`
  };
  document.getElementById('user-input').value = map[type] || '';
  sendMessage();
}

function triggerDailyBriefing() {
  if (currentRoom === 'free') exitFreeChatMode();
  switchChatRoom('daily');
  const todayStr = getTodayDateStr(), tasks = getTasksForDate(todayStr), ddays = schedules.filter(s => s.isDday && !s.done);
  document.getElementById('user-input').value = `오늘(${todayStr}) 의뢰 현황(${tasks.length}건)과 주요 D-Day(${ddays.length}건)를 종합 브리핑해 주십시오.`;
  sendMessage();
}

function loadChatHistories() {
  try { dailyHistory = JSON.parse(localStorage.getItem(STORAGE_KEY_DAILY)) || []; } catch(e) { dailyHistory = []; }
  try { schedHistory = JSON.parse(localStorage.getItem(STORAGE_KEY_SCHED_CHAT)) || []; } catch(e) { schedHistory = []; }
  try { musicChatHistory = JSON.parse(localStorage.getItem(STORAGE_KEY_MUSIC_CHAT)) || []; } catch(e) { musicChatHistory = []; }
  try { freeChatHistory = JSON.parse(localStorage.getItem(STORAGE_KEY_FREE_CHAT)) || []; } catch(e) { freeChatHistory = []; }
}
function getActiveHistoryArray() {
  if (currentRoom === 'free') return freeChatHistory;
  if (currentRoom === 'music') return musicChatHistory;
  return dailyHistory;
}
function clearCurrentHistory() {
  if (currentRoom === 'free') return clearFreeChatHistory();
  const names = { daily: '터미널', music: '오디오' };
  if (!confirm(`[${names[currentRoom] || '터미널'}] 대화 기록을 비우시겠습니까?`)) return;
  if (currentRoom === 'daily') { dailyHistory = []; localStorage.removeItem(STORAGE_KEY_DAILY); }
  else { musicChatHistory = []; localStorage.removeItem(STORAGE_KEY_MUSIC_CHAT); }
  renderChatRoom();
}

function renderChatRoom() {
  const box = document.getElementById('chat-box'); box.innerHTML = '';
  const list = getActiveHistoryArray();
  if (!list.length) {
    const firstFreeTag = freeChatSettings.videoMap[0]?.tag || '기본';
    const welcomes = {
      daily: `[감정:기본] *H.D.D. 통합 메인 터미널이 활성화된다.* "접속을 환영합니다, 마스터. 일반 대화는 물론 일정(의뢰) 등록·완료 및 정각 로컬 알림까지 이곳 터미널에서 일괄 처리해 드립니다."`,
      music: `[감정:기본] *Random Play 오디오 데크 및 AI DJ 모듈을 동기화한다.* "오디오 라운지입니다. 원하는 분위기나 노래를 말씀하시면 대기열에 추가해 재생해 드리며, 현재 곡의 가사 번역·분석도 가능합니다."`,
      free: `[감정:${firstFreeTag}] *보안 격리 채널 H-0이 열렸다.* "프리 채팅 모드입니다, 마스터. 상단 [설정]에서 전용 프롬프트와 H-0 배경 영상 감정 태그를 자유롭게 구성하십시오."`
    };
    box.appendChild(renderMessage('ai', welcomes[currentRoom] || welcomes.daily));
  } else {
    list.forEach(m => box.appendChild(renderMessage(m.role === 'user' ? 'user' : 'ai', m.parts[0].text)));
  }
  box.scrollTop = box.scrollHeight;
}

function executeAiScheduleActions(rawText) {
  const re = /\[ACTION:([^\]]+)\]/g, logs = []; let m, changed = false;
  while ((m = re.exec(rawText)) !== null) {
    const p = m[1].split('|').map(s => s.trim()), cmd = (p[0]||'').toUpperCase();
    if (cmd === 'ADD' && p.length >= 5) {
      schedules.push({ id: Date.now()+Math.floor(Math.random()*1000), date: p[1], time: p[2], category: p[3]||'의뢰', title: p[4], repeat: ['none','daily','weekdays','weekly'].includes(p[5])?p[5]:'none', isDday: false, done: false, lastCompletedDate: '' });
      schedules.sort((a,b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
      changed = true; logs.push(`QUEST ADD // [${p[3]}] ${p[1]} ${p[2]} ${p[4]}`);
    } else if (cmd === 'DONE' && p[1]) {
      const kw = p[1].toLowerCase(), td = getTodayDateStr(); let ft = '';
      schedules = schedules.map(i => { if (!ft && i.title.toLowerCase().includes(kw)) { ft = i.title; return (i.repeat && i.repeat!=='none') ? { ...i, lastCompletedDate: td } : { ...i, done: true }; } return i; });
      if (ft) { changed = true; logs.push(`QUEST DONE // ${ft}`); }
    } else if (cmd === 'DELETE' && p[1]) {
      const kw = p[1].toLowerCase(); let rt = '';
      schedules = schedules.filter(i => { if (!rt && i.title.toLowerCase().includes(kw)) { rt = i.title; return false; } return true; });
      if (rt) { changed = true; logs.push(`QUEST DEL // ${rt}`); }
    }
  }
  if (changed) { saveSchedules(); renderMiniCalendar(); updateQuestBanner(); }
  return logs;
}

function resolveTrackByIdOrKeyword(token) {
  const clean = (token || '').trim();
  if (!clean) return null;
  const numId = Number(clean);
  if (!isNaN(numId) && numId > 0) {
    const byId = getSyncedTrackById(numId);
    if (byId) return byId;
  }
  const kw = clean.toLowerCase();
  const all = getAllUniqueTracks();
  return all.find(t => (t.title || '').toLowerCase() === kw)
    || all.find(t => (t.title || '').toLowerCase().includes(kw) || (t.artist || '').toLowerCase().includes(kw))
    || null;
}

function executeAiMusicActions(rawText) {
  const re = /\[MUSIC_ACTION:([^\]]+)\]/g;
  const logs = [];
  let m;
  while ((m = re.exec(rawText)) !== null) {
    const parts = m[1].split('|').map(s => s.trim());
    const cmd = (parts[0] || '').toUpperCase();
    if ((cmd === 'PLAY' || cmd === 'QUEUE') && parts[1]) {
      const tokens = parts[1].split(',').map(s => s.trim()).filter(Boolean);
      const picked = [];
      const seenIds = new Set();
      for (const tok of tokens) {
        const tr = resolveTrackByIdOrKeyword(tok);
        if (tr && !seenIds.has(tr.id)) {
          seenIds.add(tr.id);
          picked.push({ ...tr, folderName: 'FAIRY AI DJ' });
        }
      }
      if (picked.length > 0) {
        const titlesPreview = picked.slice(0, 3).map(t => t.title).join(', ') + (picked.length > 3 ? ` 외 ${picked.length - 3}곡` : '');
        if (cmd === 'PLAY') {
          playQueue = picked;
          queueIndex = 0;
          loadCurrentQueueTrack(true);
          logs.push(`DJ PLAY // (${picked.length}곡) ${titlesPreview}`);
        } else {
          const wasEmpty = playQueue.length === 0;
          const insertAt = wasEmpty ? 0 : queueIndex + 1;
          playQueue.splice(insertAt, 0, ...picked);
          renderQueueView();
          if (wasEmpty || (audio && audio.paused)) {
            queueIndex = insertAt;
            loadCurrentQueueTrack(true);
          } else {
            TrackBlobCache.prefetch(picked[0].file);
          }
          logs.push(`DJ QUEUE // (${picked.length}곡) ${titlesPreview}`);
        }
      }
    } else if (cmd === 'NEXT') {
      playNextTrack();
      logs.push('AUDIO // 다음 트랙으로 이동');
    } else if (cmd === 'PREV') {
      playPrevTrack();
      logs.push('AUDIO // 이전 트랙으로 이동');
    } else if (cmd === 'PAUSE') {
      if (audio && !audio.paused) togglePlayPause();
      logs.push('AUDIO // 일시정지');
    } else if (cmd === 'RESUME') {
      if (audio && audio.paused) togglePlayPause();
      logs.push('AUDIO // 재생 재개');
    }
  }
  return logs;
}


function renderMessage(role, text) {
  if (role === 'user' && typeof text === 'string' && text.startsWith('[집중감지]')) {
    const info = text.replace('[집중감지]', '').trim().split('|');
    const appLabel = (info[0] || '앱').trim();
    const isTest = (info[2] || '').trim() === 'TEST';
    const g = document.createElement('div');
    g.className = 'msg-group user-group';
    g.innerHTML = `<div class="focus-action-chip">FOCUS LOCK // ${isTest ? '[TEST] ' : ''}[${appLabel}] 실행 차단 → 복귀</div>`;
    return g;
  }
  const g = document.createElement('div'); g.className = `msg-group ${role}-group`;
  let clean = text;
  const tm = text.match(/\[감정:([^\]]+)\]/);
  if (tm) { if (role === 'ai') setBackgroundByTag(tm[1].trim()); clean = text.replace(/\[감정:[^\]]+\]/g, '').trim(); }
  clean = clean.replace(/\[ACTION:[^\]]+\]/g, '')
      .replace(/\[MUSIC_ACTION:[^\]]+\]/g, '')
      .replace(/\[FOCUS_ACTION:[^\]]+\]/g, '').trim();
  if (role === 'ai') {
    g.innerHTML += `<div class="ai-avatar-anchor"><img class="ai-avatar-img" src="${getAvatarSrc()}"><div class="ai-sys-badge">${currentRoom==='free'?'H-0':'AI'}</div></div><div><span class="ai-sender-name" style="${currentRoom==='free'?'color:var(--pink); border-color:var(--pink);':''}">${settings.name||'FAIRY'}</span></div>`;
  }
  clean.split(/((?:\*|\*\*|「)[\s\S]*?(?:\*|\*\*|」))/g).forEach(part => {
    const tr = (part||'').trim(); if (!tr) return;
    if ((tr.startsWith('*') && tr.endsWith('*')) || (tr.startsWith('「') && tr.endsWith('」'))) {
      const n = document.createElement('div'); n.className = 'narration'; n.textContent = `[SCAN] ${tr.replace(/^(\*+|「)/,'').replace(/(\*+|」)$/,'').trim()}`; g.appendChild(n);
    } else {
      const d = tr.replace(/^"+|"+$/g, '').trim();
      if (d) { const b = document.createElement('div'); b.className = `hdd-bubble ${role}-bubble ${role==='ai'&&currentRoom==='free'?'free-bubble':''}`; b.innerHTML = `<span class="bubble-inner-text">${d}</span>`; g.appendChild(b); }
    }
  });
  return g;
}

function parseAiResponse(fullText) {
  let clean = fullText, emotion = '기본';
  const tm = fullText.match(/\[감정:([^\]]+)\]/);
  if (tm) { emotion = tm[1].trim(); clean = fullText.replace(/\[감정:[^\]]+\]/g, '').trim(); }
  clean = clean.replace(/\[ACTION:[^\]]+\]/g, '')
      .replace(/\[MUSIC_ACTION:[^\]]+\]/g, '')
      .replace(/\[FOCUS_ACTION:[^\]]+\]/g, '').trim();
  const items = [];
  clean.split(/((?:\*|\*\*|「)[\s\S]*?(?:\*|\*\*|」))/g).forEach(part => {
    const tr = (part||'').trim(); if (!tr) return;
    if ((tr.startsWith('*') && tr.endsWith('*')) || (tr.startsWith('「') && tr.endsWith('」'))) {
      const raw = tr.replace(/^(\*+|「)/,'').replace(/(\*+|」)$/,'').trim();
      if (raw) items.push({ type: 'narration', text: `[SCAN] ${raw}` });
    } else {
      const dm = tr.match(/"([^"]+)"/g);
      if (dm) { dm.forEach(x => { const c = x.replace(/^"+|"+$/g,'').trim(); if (c) items.push({ type: 'dialogue', text: c }); }); const r = tr.replace(/"[^"]+"/g,'').trim(); if (r.length > 1) items.push({ type: 'dialogue', text: r }); }
      else { const d = tr.replace(/^"+|"+$/g,'').trim(); if (d) items.push({ type: 'dialogue', text: d }); }
    }
  });
  return { emotion, items };
}

async function playAiMessageSequence(fullText, actionLogs = []) {
  const box = document.getElementById('chat-box'), { emotion, items } = parseAiResponse(fullText);
  setBackgroundByTag(emotion);
  const g = document.createElement('div'); g.className = 'msg-group ai-group';
  g.innerHTML += `<div class="ai-avatar-anchor"><img class="ai-avatar-img" src="${getAvatarSrc()}"><div class="ai-sys-badge">${currentRoom==='free'?'H-0':'AI'}</div></div><div><span class="ai-sender-name" style="${currentRoom==='free'?'color:var(--pink); border-color:var(--pink);':''}">${settings.name||'FAIRY'}</span></div>`;
  box.appendChild(g); box.scrollTop = box.scrollHeight;
  for (const it of items) {
    if (it.type === 'narration') {
      const n = document.createElement('div'); n.className = 'narration'; g.appendChild(n);
      for (let i = 0; i < it.text.length; i++) { n.textContent += it.text[i]; box.scrollTop = box.scrollHeight; await new Promise(r => setTimeout(r, 15)); }
      await new Promise(r => setTimeout(r, 150));
    } else {
      const b = document.createElement('div'); b.className = `hdd-bubble ai-bubble ${currentRoom==='free'?'free-bubble':''}`; b.innerHTML = `<span class="bubble-inner-text">${it.text}</span>`; g.appendChild(b);
      FairyTtsEngine.enqueueDialogue(it.text);
      box.scrollTop = box.scrollHeight; await new Promise(r => setTimeout(r, Math.min(550, 300 + it.text.length * 7)));
    }
  }
  actionLogs.forEach(log => {
    const c = document.createElement('div');
    if (log && typeof log === 'object') {
      c.className = log.className || 'sys-action-chip';
      c.style.display = 'flex';
      c.style.alignItems = 'center';
      c.style.justifyContent = 'space-between';
      c.style.gap = '8px';
      const span = document.createElement('span');
      span.textContent = log.text || '';
      c.appendChild(span);
      if (log.launchPkg) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mini-action-btn';
        b.style.cssText = 'border-color:var(--lime); color:var(--lime); flex-shrink:0;';
        b.textContent = '지금 열기';
        b.onclick = () => FairyFocusEngine.openApp(log.launchPkg);
        c.appendChild(b);
      }
    } else {
      c.className = 'sys-action-chip';
      c.textContent = log;
    }
    g.appendChild(c);
  });
  box.scrollTop = box.scrollHeight;
}

async function sendMessage() {
  if (isSendingChat) return;
  const inp = document.getElementById('user-input'), btn = document.getElementById('send-btn'), text = inp.value.trim();
  if (!text) return;
  if (!settings.apiKey) { alert('[SYS -> 시스템 설정]에서 API 키를 입력해 주십시오.'); openSettings(); return; }

  const targetRoom = currentRoom;
  const box = document.getElementById('chat-box');
  const userBubbleEl = renderMessage('user', text);
  box.appendChild(userBubbleEl); box.scrollTop = box.scrollHeight;
  inp.value = ''; btn.disabled = true; isSendingChat = true;

  const hist = getActiveHistoryArray();
  hist.push({ role: 'user', parts: [{ text }] });
  let userTurnKept = false;

  const typing = document.createElement('div'); typing.className = 'msg-group ai-group'; typing.id = 'ai-typing-temp';
  typing.innerHTML = `<div class="ai-avatar-anchor"><img class="ai-avatar-img" src="${getAvatarSrc()}"><div class="ai-sys-badge">${targetRoom==='free'?'H-0':'AI'}</div></div><div><span class="ai-sender-name">${settings.name||'FAIRY'}</span></div><div class="narration">[PROCESSING] 연산 중<span class="thinking-dots">...</span></div>`;
  box.appendChild(typing); box.scrollTop = box.scrollHeight;
  const setTypingStatus = (msg) => {
    const nar = typing.querySelector('.narration');
    if (nar) nar.textContent = msg;
  };

  let sysPrompt = '';
  if (targetRoom === 'free') {
    const tagLines = freeChatSettings.videoMap.map(m => `- [감정:${m.tag}] : ${m.desc || m.tag + ' 상황'}`).join('\n');
    sysPrompt = `${freeChatSettings.prompt || DEFAULT_FREE_PROMPT}

[★ 사용 가능한 커스텀 감정 태그 - 반드시 아래 중 1개를 문장 맨 앞에 출력]
${tagLines}`;
  } else {
    const now = new Date(), days = ['일','월','화','수','목','금','토'];
    const schedStr = schedules.length ? '\n[등록된 의뢰 목록]:\n' + schedules.map(s => `- [${s.category}] ${s.date} ${s.time} | ${s.title} | 반복:${s.repeat||'none'} | 상태:${isTaskDoneOnDate(s, getTodayDateStr())?'완료':'미완료'}`).join('\n') : '\n[등록된 의뢰 없음]';
    sysPrompt = `${settings.prompt || DEFAULT_PROMPT}

[현재 시각: ${getTodayDateStr()} (${days[now.getDay()]}) ${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}]${schedStr}
[자동 일정 제어 프로토콜]
일정 추가/완료/삭제 요청 시 답변 맨 끝에 태그 출력:
- 추가: [ACTION:ADD|YYYY-MM-DD|HH:MM|공부/운동/의뢰/건강/일상|제목|none/daily/weekdays/weekly]
- 완료: [ACTION:DONE|핵심단어]
- 삭제: [ACTION:DELETE|핵심단어]
[메인 감정 태그 제한: 반드시 [감정:기본] 또는 [감정:한심] 중 하나만 문장 맨 앞에 출력]`;
    if (focusSettings.enabled || focusPendingNegotiationPkg) { sysPrompt += buildFocusSystemPromptSection(); }
    if (targetRoom === 'music') {
      const ct = playQueue[queueIndex];
      const allTracks = getAllUniqueTracks();
      const catalogStr = allTracks.length
        ? allTracks.slice(0, 120).map(t => `${t.id}|${t.title}|${t.artist||'?'}|${t.mood||'감성'}`).join('\n')
        : '(동기화된 음원 없음)';
      const needsFullLyrics = /가사|번역|분석|해석|퀴즈|구절|뜻|의미/.test(text);
      const lyricsLimit = needsFullLyrics ? 2200 : 800;
      sysPrompt += ct ? `

[현재 재생 트랙]
곡명:${ct.title} | 가수:${ct.artist||'미상'}
가사:
${(ct.lyrics||'가사 없음').slice(0, lyricsLimit)}` : '\n\n[현재 재생 트랙 없음]';
      sysPrompt += `

[보유 음원 목록 (ID|제목|가수|무드)]
${catalogStr}

[★ AI DJ 오디오 자동 제어 프로토콜]
마스터가 노래를 틀어달라거나 분위기·가수·곡명 추천/선곡/대기열 추가를 요청하면, 위 [보유 음원 목록]에서 어울리는 곡 1~6개의 숫자 ID를 골라 답변 맨 끝에 아래 태그 중 하나를 출력하세요:
- 바로 선곡 재생: [MUSIC_ACTION:PLAY|ID1,ID2,ID3]
- 현재 대기열에 추가: [MUSIC_ACTION:QUEUE|ID1,ID2,ID3]
- 재생 제어: [MUSIC_ACTION:NEXT] / [MUSIC_ACTION:PREV] / [MUSIC_ACTION:PAUSE] / [MUSIC_ACTION:RESUME]`;
    }
  }

  try {
    const safeContents = buildSafeContents(hist, 12);
    const { text: reply, fallbackUsed, retried } = await callGeminiWithResilience({
      sysPrompt,
      contents: safeContents,
      temperature: 0.82,
      timeoutMs: 18000,
      allowFallback: true,
      onStatus: setTypingStatus
    });
    const actionLogs = [];
    if (targetRoom !== 'free') {
      actionLogs.push(...executeAiScheduleActions(reply));
      if (targetRoom === 'music') actionLogs.push(...executeAiMusicActions(reply));
      actionLogs.push(...executeAiFocusActions(reply));
    }
    if (fallbackUsed) {
      actionLogs.push('AUTO FALLBACK // 지연·오류로 Flash-Lite 모델로 전환 응답');
    } else if (retried) {
      actionLogs.push('RETRY OK // 자동 재시도 후 응답 수신');
    }
    document.getElementById('ai-typing-temp')?.remove();
    await playAiMessageSequence(reply, actionLogs);
    hist.push({ role: 'model', parts: [{ text: reply }] });
    userTurnKept = true;
    const keyMap = { daily: STORAGE_KEY_DAILY, sched: STORAGE_KEY_SCHED_CHAT, music: STORAGE_KEY_MUSIC_CHAT, free: STORAGE_KEY_FREE_CHAT };
    localStorage.setItem(keyMap[targetRoom], JSON.stringify(hist));
  } catch (e) {
    document.getElementById('ai-typing-temp')?.remove();
    if (!userTurnKept && hist.length && hist[hist.length - 1].role === 'user' && hist[hist.length - 1].parts?.[0]?.text === text) {
      hist.pop();
    }
    appendChatErrorWithRetry(box, e, text, userBubbleEl);
  } finally {
    isSendingChat = false;
    btn.disabled = false;
    inp.focus();
  }
}

/* ============================================================
   7-A. Gemini API 안정화 엔진 (타임아웃 · 오류코드 표시 · 자동 재시도 · Flash-Lite 폴백)
============================================================ */
let isSendingChat = false;

function buildSafeContents(rawHist, limit = 12) {
  const sliced = (Array.isArray(rawHist) ? rawHist.slice(-limit) : []).filter(
    m => m && (m.role === 'user' || m.role === 'model') && typeof m.parts?.[0]?.text === 'string' && m.parts[0].text.trim()
  );
  const normalized = [];
  for (const m of sliced) {
    const text = m.parts[0].text;
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === m.role) {
      prev.parts[0].text += '\n' + text;
    } else {
      normalized.push({ role: m.role, parts: [{ text }] });
    }
  }
  while (normalized.length > 1 && normalized[0].role !== 'user') {
    normalized.shift();
  }
  return normalized;
}

function isTransientGeminiError(err) {
  if (!err) return false;
  if (err.isTimeout) return true;
  if (err.httpStatus === 429 || err.httpStatus === 500 || err.httpStatus === 502 || err.httpStatus === 503 || err.httpStatus === 504) return true;
  if (err.apiStatus === 'RESOURCE_EXHAUSTED' || err.apiStatus === 'UNAVAILABLE' || err.apiStatus === 'INTERNAL') return true;
  if (err.isNetwork) return true;
  return false;
}

function formatGeminiErrorKorean(err) {
  if (!err) return '알 수 없는 오류입니다.';
  if (err.isTimeout) {
    return `응답 시간 초과 (${Math.round((err.timeoutMs || 18000) / 1000)}초) — 야간 API 혼잡 또는 해외 네트워크 지연일 가능성이 높습니다.`;
  }
  if (err.httpStatus === 429 || err.apiStatus === 'RESOURCE_EXHAUSTED') {
    return '호출 한도 초과 (429) — 분당 또는 일일 사용 한도에 도달했습니다. 잠시 후 다시 보내거나 모델을 확인하세요.';
  }
  if ([500, 502, 503, 504].includes(err.httpStatus) || err.apiStatus === 'UNAVAILABLE' || err.apiStatus === 'INTERNAL') {
    return `구글 API 서버 과부하 (${err.httpStatus || err.apiStatus}) — 일시 지연 상태이니 잠시 후 다시 시도해 보세요.`;
  }
  if (err.httpStatus === 401 || err.httpStatus === 403 || err.apiStatus === 'PERMISSION_DENIED' || err.apiStatus === 'UNAUTHENTICATED') {
    return `API 키 인증 오류 (${err.httpStatus || 403}) — 시스템 설정의 Google AI Studio 키를 확인하세요.`;
  }
  if (err.httpStatus === 404 || err.apiStatus === 'NOT_FOUND') {
    return `모델 오류 (404) — 설정된 CORE MODEL(${err.model || settings.model})을 찾을 수 없습니다.`;
  }
  if (err.httpStatus === 400 || err.apiStatus === 'INVALID_ARGUMENT') {
    return `요청 형식 오류 (400) — ${(err.apiMessage || '대화 기록 또는 API 키를 확인하세요.').slice(0, 100)}`;
  }
  if (err.blockReason) {
    return `응답 차단 (${err.blockReason}) — 필터 또는 정책으로 빈 응답이 돌아왔습니다. 문구를 바꿔 보내 보세요.`;
  }
  if (err.isNetwork) {
    return '네트워크 연결 실패 — 와이파이와 모바일 데이터(5G/LTE) 전환 후 다시 시도해 보세요.';
  }
  return `API 오류${err.httpStatus ? ' (' + err.httpStatus + ')' : ''}: ${(err.message || err.apiMessage || '응답 없음').slice(0, 120)}`;
}

async function fetchGeminiOnce({ model, sysPrompt, contents, temperature, timeoutMs }) {
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey)}`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl ? ctrl.signal : undefined,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents,
        generationConfig: { temperature }
      })
    });
    let data = null;
    try { data = await res.json(); } catch (parseErr) { data = null; }

    if (!res.ok || data?.error) {
      const err = new Error(data?.error?.message || `HTTP ${res.status}`);
      err.httpStatus = res.status;
      err.apiStatus = data?.error?.status || '';
      err.apiMessage = data?.error?.message || '';
      err.model = model;
      throw err;
    }

    const candidate = data?.candidates?.[0];
    const replyText = candidate?.content?.parts?.map(p => p?.text || '').join('').trim() || '';
    if (!replyText) {
      const reason = data?.promptFeedback?.blockReason || candidate?.finishReason || 'EMPTY_RESPONSE';
      const err = new Error(`빈 응답 (${reason})`);
      err.blockReason = reason;
      err.model = model;
      throw err;
    }
    return replyText;
  } catch (e) {
    if (e.name === 'AbortError') {
      const te = new Error('Timeout');
      te.isTimeout = true;
      te.timeoutMs = timeoutMs;
      te.model = model;
      throw te;
    }
    if (!e.httpStatus && !e.blockReason && (e instanceof TypeError || /failed to fetch|networkerror/i.test(e.message || ''))) {
      e.isNetwork = true;
      e.model = model;
    }
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function callGeminiWithResilience({ sysPrompt, contents, temperature = 0.82, timeoutMs = 18000, allowFallback = true, onStatus = null }) {
  const primary = (settings.model || 'gemini-3.5-flash-lite').trim();
  const fallbackModel = 'gemini-3.5-flash-lite';
  const plan = [{ model: primary, timeoutMs, isFallback: false }];
  if (allowFallback && primary !== fallbackModel) {
    plan.push({ model: fallbackModel, timeoutMs: Math.min(timeoutMs, 15000), isFallback: true });
  } else if (allowFallback) {
    plan.push({ model: primary, timeoutMs: Math.min(timeoutMs, 15000), isFallback: false });
  }

  let lastErr = null;
  for (let i = 0; i < plan.length; i++) {
    const step = plan[i];
    try {
      const text = await fetchGeminiOnce({
        model: step.model,
        sysPrompt,
        contents,
        temperature,
        timeoutMs: step.timeoutMs
      });
      return {
        text,
        usedModel: step.model,
        retried: i > 0,
        fallbackUsed: i > 0 && step.isFallback
      };
    } catch (err) {
      lastErr = err;
      const canRetry = (i < plan.length - 1) && isTransientGeminiError(err);
      if (!canRetry) throw err;
      const nextStep = plan[i + 1];
      if (typeof onStatus === 'function') {
        const reasonTag = err.isTimeout ? '시간초과' : (err.httpStatus || err.apiStatus || '지연');
        onStatus(nextStep.isFallback
          ? `[FALLBACK] ${reasonTag} 감지 — Flash-Lite로 전환 재시도 중...`
          : `[RETRY] ${reasonTag} 감지 — 자동 재시도 중...`);
      }
      await new Promise(r => setTimeout(r, err.isTimeout ? 400 : 1200));
    }
  }
  throw lastErr;
}

function appendChatErrorWithRetry(box, err, originalText, failedUserBubbleEl) {
  const g = document.createElement('div');
  g.className = 'msg-group ai-group';

  const anchor = document.createElement('div');
  anchor.className = 'ai-avatar-anchor';
  const img = document.createElement('img');
  img.className = 'ai-avatar-img';
  img.src = getAvatarSrc();
  const badge = document.createElement('div');
  badge.className = 'ai-sys-badge';
  badge.textContent = currentRoom === 'free' ? 'H-0' : 'AI';
  anchor.appendChild(img);
  anchor.appendChild(badge);
  g.appendChild(anchor);

  const nameWrap = document.createElement('div');
  const nameSpan = document.createElement('span');
  nameSpan.className = 'ai-sender-name';
  nameSpan.textContent = settings.name || 'FAIRY';
  if (currentRoom === 'free') {
    nameSpan.style.color = 'var(--pink)';
    nameSpan.style.borderColor = 'var(--pink)';
  }
  nameWrap.appendChild(nameSpan);
  g.appendChild(nameWrap);

  const chip = document.createElement('div');
  chip.className = 'focus-action-chip';
  chip.style.cssText = 'display:flex; flex-direction:column; gap:6px; max-width:96%;';

  const msgSpan = document.createElement('span');
  msgSpan.textContent = `ERR // ${formatGeminiErrorKorean(err)}`;
  chip.appendChild(msgSpan);

  const btnRow = document.createElement('div');
  btnRow.style.cssText = 'display:flex; gap:6px; flex-wrap:wrap;';

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'mini-action-btn';
  retryBtn.style.cssText = 'border-color:var(--lime); color:var(--lime);';
  retryBtn.textContent = '다시 보내기';
  retryBtn.onclick = () => {
    if (isSendingChat) return;
    g.remove();
    if (failedUserBubbleEl && failedUserBubbleEl.parentNode) failedUserBubbleEl.remove();
    const inp = document.getElementById('user-input');
    if (inp) inp.value = originalText;
    sendMessage();
  };
  btnRow.appendChild(retryBtn);

  const cfgBtn = document.createElement('button');
  cfgBtn.type = 'button';
  cfgBtn.className = 'mini-action-btn';
  cfgBtn.style.cssText = 'border-color:var(--cyan); color:var(--cyan);';
  cfgBtn.textContent = '모델/키 설정';
  cfgBtn.onclick = () => openSettings();
  btnRow.appendChild(cfgBtn);

  chip.appendChild(btnRow);
  g.appendChild(chip);
  box.appendChild(g);
  box.scrollTop = box.scrollHeight;
}

/* ============================================================
   8. 의뢰 & 일정 엔진 (미니 캘린더 + 반복 + D-Day + 로컬 알림 연동)
============================================================ */
function getTodayDateStr() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function initScheduleDateDefault() { document.getElementById('sched-date').value = getTodayDateStr(); }
function setQuickDate(plus) {
  const t = new Date(Date.now() + plus*86400000);
  document.getElementById('sched-date').value = `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`;
  calViewYear = t.getFullYear(); calViewMonth = t.getMonth(); renderMiniCalendar(); renderScheduleList();
}
function initTimePickerOptions() {
  const hs = document.getElementById('sched-hour'), ms = document.getElementById('sched-minute');
  hs.innerHTML = ''; ms.innerHTML = '';
  for (let h=0; h<24; h++) { const v = String(h).padStart(2,'0'); hs.innerHTML += `<option value="${v}">${v}시</option>`; }
  for (let m=0; m<60; m++) { const v = String(m).padStart(2,'0'); ms.innerHTML += `<option value="${v}">${v}분</option>`; }
  setQuickTime(5);
}
function setQuickTime(pm) { const t = new Date(Date.now()+pm*60000); document.getElementById('sched-hour').value = String(t.getHours()).padStart(2,'0'); document.getElementById('sched-minute').value = String(t.getMinutes()).padStart(2,'0'); }
function setExactTime(h, m) { document.getElementById('sched-hour').value = String(h).padStart(2,'0'); document.getElementById('sched-minute').value = String(m).padStart(2,'0'); }

function isTaskActiveOnDate(item, ds) {
  if (item.date === ds) return true;
  if (!item.repeat || item.repeat === 'none' || ds < item.date) return false;
  const dow = new Date(ds + 'T00:00:00').getDay();
  if (item.repeat === 'daily') return true;
  if (item.repeat === 'weekdays') return dow >= 1 && dow <= 5;
  if (item.repeat === 'weekly') return dow === new Date(item.date + 'T00:00:00').getDay();
  return false;
}
function isTaskDoneOnDate(item, ds) { return (item.repeat && item.repeat !== 'none') ? item.lastCompletedDate === ds : !!item.done; }
function getTasksForDate(ds) { return schedules.filter(s => isTaskActiveOnDate(s, ds)); }
function calcDdayBadge(ds) { const diff = Math.round((new Date(ds+'T00:00:00') - new Date(getTodayDateStr()+'T00:00:00'))/86400000); return diff===0 ? 'D-DAY' : (diff>0 ? `D-${diff}` : `D+${Math.abs(diff)}`); }

function updateQuestBanner() {
  const td = getTodayDateStr(), tasks = getTasksForDate(td), rem = tasks.filter(t => !isTaskDoneOnDate(t, td)).length;
  const dd = schedules.filter(s => s.isDday && !s.done && s.date >= td).sort((a,b) => a.date.localeCompare(b.date))[0];
  const el = document.getElementById('quest-banner-summary');
  const banner = document.getElementById('quest-status-banner');
  const focusBtn = document.getElementById('banner-focus-btn');
  const now = Date.now();
  const activeUnlocks = Object.entries(focusSettings.allowMap || {}).filter(([, until]) => Number(until) > now);

  if (banner) {
    banner.classList.remove('focus-active', 'focus-cleared');
    if (focusSettings.enabled) {
      if (rem > 0 || !focusSettings.autoReleaseWhenDone) banner.classList.add('focus-active');
      else banner.classList.add('focus-cleared');
    }
  }
  if (focusBtn) {
    focusBtn.classList.remove('focus-on', 'focus-cleared');
    const focusTxt = document.getElementById('banner-focus-text');
    if (focusSettings.enabled) {
      if (rem > 0 || !focusSettings.autoReleaseWhenDone) {
        focusBtn.classList.add('focus-on');
        if (focusTxt) focusTxt.innerText = '집중ON';
      } else {
        focusBtn.classList.add('focus-cleared');
        if (focusTxt) focusTxt.innerText = '해제됨';
      }
    } else {
      if (focusTxt) focusTxt.innerText = '집중';
    }
  }
  if (el) {
    let txt = `잔여 ${rem}/${tasks.length}건`;
    if (dd) txt += ` · [${calcDdayBadge(dd.date)} ${dd.title}]`;
    if (focusSettings.enabled && activeUnlocks.length > 0) {
      const [uPkg, uUntil] = activeUnlocks[0];
      txt += ` // ${FairyFocusEngine.getAppLabel(uPkg)} ${formatRemainingMs(Number(uUntil) - now)}`;
    } else if (focusSettings.enabled && (rem > 0 || !focusSettings.autoReleaseWhenDone)) {
      txt += ` // LOCK ${focusSettings.blockedPackages.length}`;
    }
    el.innerText = txt;
  }
}
function changeCalendarMonth(delta) { calViewMonth += delta; if (calViewMonth < 0) { calViewMonth = 11; calViewYear--; } else if (calViewMonth > 11) { calViewMonth = 0; calViewYear++; } renderMiniCalendar(); }
function renderMiniCalendar() {
  const grid = document.getElementById('mini-cal-grid'); if (!grid) return;
  document.getElementById('mini-cal-title').innerText = `${calViewYear}년 ${calViewMonth+1}월`;
  grid.innerHTML = ['일','월','화','수','목','금','토'].map(d => `<div class="cal-dow">${d}</div>`).join('');
  const first = new Date(calViewYear, calViewMonth, 1).getDay(), last = new Date(calViewYear, calViewMonth+1, 0).getDate();
  const td = getTodayDateStr(), sel = document.getElementById('sched-date').value;
  for (let i=0; i<first; i++) grid.innerHTML += '<div></div>';
  for (let day=1; day<=last; day++) {
    const ds = `${calViewYear}-${String(calViewMonth+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const cell = document.createElement('div');
    cell.className = `cal-day-cell ${ds===td?'today':''} ${ds===sel?'selected':''}`;
    cell.innerHTML = `<span>${day}</span>${getTasksForDate(ds).length?'<div class="cal-day-dot"></div>':''}`;
    cell.onclick = () => { document.getElementById('sched-date').value = ds; renderMiniCalendar(); renderScheduleList(); };
    grid.appendChild(cell);
  }
}
function toggleScheduleFilterMode() { filterScheduleBySelectedDate = !filterScheduleBySelectedDate; document.getElementById('sched-filter-btn').innerText = filterScheduleBySelectedDate ? '보기: 선택 날짜만' : '보기: 전체 일정'; renderScheduleList(); }
function loadSchedules() { try { schedules = JSON.parse(localStorage.getItem(STORAGE_KEY_SCHEDULES)) || []; } catch(e) { schedules = []; } renderScheduleList(); updateQuestBanner(); }
function saveSchedules() {
  localStorage.setItem(STORAGE_KEY_SCHEDULES, JSON.stringify(schedules));
  renderScheduleList();
  renderMiniCalendar();
  updateQuestBanner();
  NativeAlarmEngine.syncSchedules(schedules, false);
  FairyFocusEngine.syncToNative(false);
}
function addSchedule() {
  const dateVal = document.getElementById('sched-date').value, title = document.getElementById('sched-title').value.trim();
  if (!dateVal || !title) return alert('날짜와 의뢰 내용을 입력하세요.');
  schedules.push({ id: Date.now(), date: dateVal, time: `${document.getElementById('sched-hour').value}:${document.getElementById('sched-minute').value}`, category: document.getElementById('sched-category').value, repeat: document.getElementById('sched-repeat').value, isDday: document.getElementById('sched-dday').checked, title, done: false, lastCompletedDate: '' });
  schedules.sort((a,b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  saveSchedules(); document.getElementById('sched-title').value = ''; document.getElementById('sched-dday').checked = false;
}
function toggleSchedule(id) {
  const target = filterScheduleBySelectedDate ? document.getElementById('sched-date').value : getTodayDateStr();
  schedules = schedules.map(i => i.id !== id ? i : ((i.repeat && i.repeat!=='none') ? { ...i, lastCompletedDate: i.lastCompletedDate===target ? '' : target } : { ...i, done: !i.done }));
  saveSchedules();
}
function deleteSchedule(id) { schedules = schedules.filter(i => i.id !== id); saveSchedules(); }
function renderScheduleList() {
  const el = document.getElementById('schedule-list'); el.innerHTML = '';
  const sel = document.getElementById('sched-date').value || getTodayDateStr(), chk = filterScheduleBySelectedDate ? sel : getTodayDateStr();
  const view = filterScheduleBySelectedDate ? getTasksForDate(sel) : schedules;
  if (!view.length) { el.innerHTML = '<div style="color:#64748B; font-size:0.8rem; text-align:center; padding:12px 0;">등록된 의뢰 없음</div>'; return; }
  const rep = { daily: '매일', weekdays: '평일', weekly: '매주' };
  view.forEach(item => {
    const done = isTaskDoneOnDate(item, chk);
    el.innerHTML += `<div class="schedule-item ${done?'done':''}"><div style="display:flex; align-items:center; gap:8px;"><input type="checkbox" ${done?'checked':''} onchange="toggleSchedule(${item.id})" style="width:16px; height:16px; accent-color:var(--lime);"><div><div>${item.isDday?`<span class="dday-tag">${calcDdayBadge(item.date)}</span>`:''}<span class="sched-tag">${item.category}</span><span style="font-size:0.72rem; color:var(--lime); font-family:monospace;">${item.date}</span> <span style="font-size:0.72rem; color:var(--cyan); font-family:monospace;">${item.time}</span>${item.repeat&&item.repeat!=='none'?`<span class="repeat-tag">RPT:${rep[item.repeat]}</span>`:''}</div><div class="sched-text" style="font-size:0.84rem; margin-top:3px; font-weight:700;">${item.title}</div></div></div><button onclick="deleteSchedule(${item.id})" style="background:none; border:none; color:var(--orange); font-weight:900; cursor:pointer; padding:4px;">✕</button></div>`;
  });
}
function openSchedule() { NativeAlarmEngine.updateStatusBadge(); renderMiniCalendar(); renderScheduleList(); document.getElementById('schedule-modal').style.display = 'flex'; }
function closeSchedule() { document.getElementById('schedule-modal').style.display = 'none'; }

function startScheduleAlarmChecker() {
  setInterval(() => {
    const now = new Date(), td = getTodayDateStr(), hm = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`, nk = `${td}_${hm}`;
    let upd = false;
    schedules.forEach(item => {
      if (isTaskActiveOnDate(item, td) && !isTaskDoneOnDate(item, td) && item.time === hm && item.lastNotifiedKey !== nk) {
        item.lastNotifiedKey = nk; upd = true;
        const msg = `[감정:한심] *알람 파형이 울린다.* "마스터, 벌써 ${item.time}입니다. 예약된 의뢰 [${item.title}]를 지금 즉시 실행하십시오."`;
        dailyHistory.push({ role: 'model', parts: [{ text: msg }] });
        localStorage.setItem(STORAGE_KEY_DAILY, JSON.stringify(dailyHistory));
        if (currentRoom === 'daily') playAiMessageSequence(msg);
      }
    });
    if (upd) { localStorage.setItem(STORAGE_KEY_SCHEDULES, JSON.stringify(schedules)); }
  }, 10000);
}

/* ============================================================
   9. 설정, 프롬프트 에디터, 백업/복원
============================================================ */
function openFullscreenPromptEditor(target = 'main') {
  fullscreenPromptTarget = target;
  const isFree = target === 'free';
  const titleEl = document.getElementById('fullscreen-prompt-title');
  if (titleEl) titleEl.innerText = isFree ? 'PROMPT EDITOR // 프리 채팅' : 'PROMPT EDITOR // 메인';
  const srcEl = document.getElementById(isFree ? 'free-setting-prompt' : 'setting-prompt');
  document.getElementById('fullscreen-prompt-textarea').value = srcEl ? srcEl.value : '';
  document.getElementById('fullscreen-prompt-modal').style.display = 'flex';
}
function closeFullscreenPromptEditor() { document.getElementById('fullscreen-prompt-modal').style.display = 'none'; }
function applyFullscreenPrompt() {
  const dstEl = document.getElementById(fullscreenPromptTarget === 'free' ? 'free-setting-prompt' : 'setting-prompt');
  if (dstEl) dstEl.value = document.getElementById('fullscreen-prompt-textarea').value;
  closeFullscreenPromptEditor();
}
function resetPromptToDefaultInEditor() {
  const isFree = fullscreenPromptTarget === 'free';
  if (confirm(`${isFree ? '프리 채팅' : '메인'} 프롬프트를 기본값으로 되돌리시겠습니까?`)) {
    document.getElementById('fullscreen-prompt-textarea').value = isFree ? DEFAULT_FREE_PROMPT : DEFAULT_PROMPT;
  }
}

function exportData() {
  const payload = { version: 60, settings, uiTheme, freeChatSettings, freePlugins, focusSettings, dailyHistory, schedHistory, musicChatHistory, freeChatHistory, schedules, musicCollections };
  try {
    const b64 = btoa(encodeURIComponent(JSON.stringify(payload)).replace(/%([0-9A-F]{2})/g, (m, p1) => String.fromCharCode('0x'+p1)));
    const showModal = () => openCodeIoModal({
      title: 'BACKUP EXPORT // 백업 코드',
      desc: '자동 복사가 차단되어 표시했습니다. [전체 복사] 버튼을 누르세요.',
      initialValue: b64,
      mode: 'export'
    });
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(b64).then(() => alert('전체 백업 코드가 복사되었습니다.')).catch(showModal);
    } else {
      showModal();
    }
  } catch (e) { alert('백업 실패: ' + e.message); }
}
function importData() {
  openCodeIoModal({
    title: 'BACKUP RESTORE // 백업 코드 복원',
    desc: '저장해 둔 전체 백업 코드를 붙여넣고 [복원하기]를 누르세요.',
    placeholder: '전체 백업 코드(Base64) 붙여넣기...',
    confirmLabel: '복원하기',
    mode: 'import',
    onSubmit: async (rawCode) => {
      try {
        const d = decodeBase64JsonSafe(rawCode);
        Object.assign(settings, d.settings || {});
        if (d.uiTheme) { uiTheme = { ...DEFAULT_UI_THEME, ...d.uiTheme }; localStorage.setItem(STORAGE_KEY_UI_THEME, JSON.stringify(uiTheme)); applyUiThemeToDom(uiTheme); }
        if (d.freeChatSettings) Object.assign(freeChatSettings, d.freeChatSettings);
        if (Array.isArray(d.freePlugins) && d.freePlugins.length) { freePlugins = d.freePlugins; localStorage.setItem(STORAGE_KEY_FREE_PLUGINS, JSON.stringify(freePlugins)); }
        if (d.focusSettings && typeof d.focusSettings === 'object') { Object.assign(focusSettings, d.focusSettings); FairyFocusEngine.saveToStorage(); await FairyFocusEngine.syncToNative(true); }
        dailyHistory = d.dailyHistory || []; schedHistory = d.schedHistory || []; musicChatHistory = d.musicChatHistory || []; freeChatHistory = d.freeChatHistory || [];
        schedules = d.schedules || []; musicCollections = d.musicCollections || musicCollections;
        localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
        localStorage.setItem(STORAGE_KEY_FREE_SETTINGS, JSON.stringify(freeChatSettings));
        localStorage.setItem(STORAGE_KEY_DAILY, JSON.stringify(dailyHistory));
        localStorage.setItem(STORAGE_KEY_SCHED_CHAT, JSON.stringify(schedHistory));
        localStorage.setItem(STORAGE_KEY_MUSIC_CHAT, JSON.stringify(musicChatHistory));
        localStorage.setItem(STORAGE_KEY_FREE_CHAT, JSON.stringify(freeChatHistory));
        localStorage.setItem(STORAGE_KEY_SCHEDULES, JSON.stringify(schedules));
        await saveCollectionsToStorage();
        loadSettings(); renderFreePluginSelectors(); renderChatRoom(); updateQuestBanner(); NativeAlarmEngine.syncSchedules(schedules, false); closeSettings();
        alert('복원이 완료되었습니다.');
        return true;
      } catch (e) {
        const hint = document.getElementById('code-io-hint');
        if (hint) hint.innerText = 'ERROR // 올바른 백업 코드가 아닙니다.';
        return false;
      }
    }
  });
}

function toggleCleanMode() { document.body.classList.toggle('clean-mode'); }
function handleBgClick() { if (document.body.classList.contains('clean-mode')) document.body.classList.remove('clean-mode'); }
function loadSettings() {
  try { const s = JSON.parse(localStorage.getItem(STORAGE_KEY_SETTINGS)); if (s) Object.assign(settings, s); } catch(e){}
  document.getElementById('setting-char-name').value = settings.name || '페어리';
  document.getElementById('setting-api-key').value = settings.apiKey || '';
  document.getElementById('setting-model').value = settings.model || 'gemini-3.5-flash-lite';
  document.getElementById('setting-github-repo').value = settings.githubRepo || 'friedwolf2223-a11y/fairy-hdd';
  document.getElementById('setting-prompt').value = settings.prompt || DEFAULT_PROMPT;
  document.getElementById('setting-tts-enabled').value = settings.ttsEnabled ? 'on' : 'off';
  document.getElementById('setting-tts-pitch').value = settings.ttsPitch ?? 1.08;
  document.getElementById('val-tts-pitch').innerText = Number(settings.ttsPitch ?? 1.08).toFixed(2);
  document.getElementById('setting-tts-rate').value = settings.ttsRate ?? 1.03;
  document.getElementById('val-tts-rate').innerText = Number(settings.ttsRate ?? 1.03).toFixed(2) + 'x';
  FairyTtsEngine.updateHeaderBadge();
}
function openSettings() {
  FairyTtsEngine.initVoices();
  document.getElementById('settings-modal').style.display = 'flex';
}
function closeSettings() { document.getElementById('settings-modal').style.display = 'none'; }
function saveSettings() {
  settings.name = document.getElementById('setting-char-name').value.trim() || '페어리';
  settings.apiKey = document.getElementById('setting-api-key').value.trim();
  settings.model = document.getElementById('setting-model').value;
  settings.githubRepo = document.getElementById('setting-github-repo').value.trim() || 'friedwolf2223-a11y/fairy-hdd';
  settings.prompt = document.getElementById('setting-prompt').value.trim() || DEFAULT_PROMPT;
  settings.ttsEnabled = document.getElementById('setting-tts-enabled').value === 'on';
  settings.ttsVoiceURI = document.getElementById('setting-tts-voice').value || '';
  settings.ttsPitch = parseFloat(document.getElementById('setting-tts-pitch').value) || 1.08;
  settings.ttsRate = parseFloat(document.getElementById('setting-tts-rate').value) || 1.03;
  localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
  FairyTtsEngine.updateHeaderBadge();
  closeSettings(); renderChatRoom(); alert('설정이 저장되었습니다.');
}

if ('serviceWorker' in navigator && !NativeAlarmEngine.isAvailable()) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
