// Touch and desktop web companion for LAR - MindMap (shared boards, personal maps, and TV mode).

const STORAGE_KEY_ACTOR = 'lar_dh_selected_actor';
const STORAGE_KEY_ACTOR_PREFS = 'lar_dh_actor_prefs_v1';
const STORAGE_KEY_LANG = 'lar_dh_lang';
const STORAGE_KEY_LAST_MM = 'lar_dh_last_mindmap_ref';

const MM_I18N = {
    ru: {
        backSheet: 'Лист',
        newPersonal: '+ Личная',
        searchPlaceholder: 'Поиск...',
        fitView: 'Вписать карту',
        tvMode: 'Режим экрана ТВ',
        connectHint: 'Нажмите на целевую карточку или поле для связи',
        addCard: '🃏 Карточка',
        addText: 'T Текст',
        addGroup: '▢ Поле (группа)',
        actEdit: '✎ Изменить',
        actConnect: '⇢ Связать',
        actNotes: '💬 Заметки',
        actDelete: '🗑 Убрать',
        cancel: 'Отмена',
        save: 'Сохранить',
        create: 'Создать',
        groupShared: 'Общие карты',
        groupPersonal: 'Мои личные карты',
        noMapsTitle: 'Нет доступных карт',
        noMapsSub: 'Попросите Мастера открыть карту в LAR - MindMap или создайте личную карту.',
        disabledTitle: 'MindMap отключён',
        disabledSub: 'Активируйте модуль LAR - MindMap и включите интеграцию в настройках Foundry.',
        labelName: 'Название',
        labelText: 'Текст',
        labelComment: 'Комментарий',
        labelColor: 'Цвет',
        labelDefaultBg: 'Фон по умолчанию',
        labelLineStyle: 'Форма линии',
        labelStroke: 'Тип линии',
        labelArrow: 'Стрелка',
        styleCurve: 'Кривая',
        styleStraight: 'Прямая',
        styleOrtho: 'Ломаная',
        strokeSolid: 'Сплошная',
        strokeDashed: 'Пунктир',
        strokeDotted: 'Точки',
        modalNewCard: 'Новая карточка',
        modalNewText: 'Новый текст',
        modalNewGroup: 'Новое поле',
        modalNewPersonal: 'Новая личная карта',
        modalEditCard: 'Карточка',
        modalEditText: 'Текст',
        modalEditGroup: 'Поле (группа)',
        modalEditConn: 'Связь',
        notesTitle: 'Заметки',
        notesEmpty: 'Заметок пока нет',
        notePlaceholder: 'Новая заметка...',
        confirmDeletePersonal: 'Удалить личную карту «{name}»?',
        confirmRemoveFromMap: 'Убрать этот элемент с карты? (Документы в Foundry не удаляются)',
        lockedToast: 'Поле заблокировано от перемещения',
        connConnected: 'Подключено к Foundry',
        connOffline: 'Нет связи с Foundry',
        tpBadge: 'ТВ Тачпад',
        tpHint: '1 палец — двигать карту на ТВ\n2 пальца — масштаб\nДвойной тап — по центру',
        tpBackToEditor: '✎ К редактированию',
        tpCloseTv: '✕ Закрыть на ТВ',
        tvNoShared: 'Личные карты не выводятся на ТВ — выберите общую карту',
        tvOpenedToast: 'Карта выведена на экран ТВ'
    },
    en: {
        backSheet: 'Sheet',
        newPersonal: '+ Personal',
        searchPlaceholder: 'Search...',
        fitView: 'Fit to screen',
        tvMode: 'TV screen mode',
        connectHint: 'Tap another card or group to connect',
        addCard: '🃏 Card',
        addText: 'T Text',
        addGroup: '▢ Group (Field)',
        actEdit: '✎ Edit',
        actConnect: '⇢ Link',
        actNotes: '💬 Notes',
        actDelete: '🗑 Remove',
        cancel: 'Cancel',
        save: 'Save',
        create: 'Create',
        groupShared: 'Shared Maps',
        groupPersonal: 'My Personal Maps',
        noMapsTitle: 'No maps available',
        noMapsSub: 'Ask the GM to make a map visible in LAR - MindMap or create a personal map.',
        disabledTitle: 'MindMap disabled',
        disabledSub: 'Enable the LAR - MindMap module and integration in Foundry settings.',
        labelName: 'Name',
        labelText: 'Text',
        labelComment: 'Comment',
        labelColor: 'Color',
        labelDefaultBg: 'Default background',
        labelLineStyle: 'Line shape',
        labelStroke: 'Stroke type',
        labelArrow: 'Arrowhead',
        styleCurve: 'Curved',
        styleStraight: 'Straight',
        styleOrtho: 'Orthogonal',
        strokeSolid: 'Solid',
        strokeDashed: 'Dashed',
        strokeDotted: 'Dotted',
        modalNewCard: 'New Card',
        modalNewText: 'New Text',
        modalNewGroup: 'New Group',
        modalNewPersonal: 'New Personal Map',
        modalEditCard: 'Edit Card',
        modalEditText: 'Edit Text',
        modalEditGroup: 'Edit Group',
        modalEditConn: 'Edit Connection',
        notesTitle: 'Notes',
        notesEmpty: 'No notes yet',
        notePlaceholder: 'Write a note...',
        confirmDeletePersonal: 'Delete personal map "{name}"?',
        confirmRemoveFromMap: 'Remove this element from the map? (Foundry documents are never deleted)',
        lockedToast: 'This group is locked',
        connConnected: 'Connected to Foundry',
        connOffline: 'Disconnected from Foundry',
        tpBadge: 'TV Touchpad',
        tpHint: '1 finger — pan TV map\n2 fingers — pinch to zoom\nDouble-tap — fit to screen',
        tpBackToEditor: '✎ Back to Editor',
        tpCloseTv: '✕ Close on TV',
        tvNoShared: 'Personal maps cannot be cast to TV — select a shared map',
        tvOpenedToast: 'Map opened on TV screen'
    }
};

function safeGet(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }

function detectLanguage() {
    const actorId = safeGet(STORAGE_KEY_ACTOR);
    if (actorId) {
        try {
            const map = JSON.parse(safeGet(STORAGE_KEY_ACTOR_PREFS) || '{}');
            if (map[actorId]?.lang === 'en') return 'en';
            if (map[actorId]?.lang === 'ru') return 'ru';
        } catch (_) {}
    }
    return safeGet(STORAGE_KEY_LANG) === 'en' ? 'en' : 'ru';
}

const mmState = {
    lang: detectLanguage(),
    tvMode: new URLSearchParams(location.search).get('mode') === 'tv',
    touchpadMode: false,
    actorId: safeGet(STORAGE_KEY_ACTOR) || '',
    actorName: '',
    ws: null,
    reconnectTimer: null,
    enabled: true,
    allowPlayerEdit: true,
    requireApproval: true,
    allowPersonalMaps: true,
    sharedMaps: [],
    personalMapsByActor: {},
    activeMapRef: safeGet(STORAGE_KEY_LAST_MM) || '',
    openedSharedOnce: false,
    sentCloseNotice: false,
    pan: { x: 40, y: 40 },
    zoom: 1,
    searchTerm: '',
    selected: null,
    connectSourceId: null,
    editCtx: null,
    pointers: new Map(),
    pinchStart: null,
    dragState: null
};

function m(key, vars = null) {
    const dict = MM_I18N[mmState.lang] || MM_I18N.ru;
    let str = dict[key] ?? MM_I18N.ru[key] ?? key;
    if (vars) {
        for (const [k, v] of Object.entries(vars)) str = str.replaceAll(`{${k}}`, String(v ?? ''));
    }
    return str;
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function applyStaticLabels() {
    document.documentElement.lang = mmState.lang;
    document.querySelectorAll('[data-m]').forEach(el => {
        const txt = m(el.dataset.m);
        if (txt.includes('\n')) el.innerHTML = escapeHtml(txt).replace(/\n/g, '<br>');
        else el.textContent = txt;
    });
    document.querySelectorAll('[data-m-title]').forEach(el => { el.title = m(el.dataset.mTitle); });
    const search = document.getElementById('mm-search-input');
    if (search) search.placeholder = m('searchPlaceholder');
    const noteIn = document.getElementById('mm-note-input');
    if (noteIn) noteIn.placeholder = m('notePlaceholder');
}

function showToast(msg, level = 'info') {
    const box = document.getElementById('mm-toast-container');
    if (!box) return;
    const el = document.createElement('div');
    const cls = level === 'error'
        ? 'border-rose-500/60 text-rose-200'
        : level === 'success'
            ? 'border-emerald-500/60 text-emerald-200'
            : 'border-[#d4a84f]/60 text-[#f3e6c4]';
    el.className = `pointer-events-auto bg-[#161822]/95 backdrop-blur border ${cls} rounded-xl px-3.5 py-2 text-xs font-medium shadow-xl`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 2800);
}

function getMyPersonalMaps() {
    if (mmState.tvMode || !mmState.actorId) return [];
    return Array.isArray(mmState.personalMapsByActor[mmState.actorId])
        ? mmState.personalMapsByActor[mmState.actorId]
        : [];
}

function getAllVisibleMaps() {
    return [...mmState.sharedMaps, ...getMyPersonalMaps()];
}

function getActiveMap() {
    return getAllVisibleMaps().find(x => x.ref === mmState.activeMapRef) || null;
}

function canEditActiveMap() {
    if (mmState.tvMode) return false;
    const map = getActiveMap();
    if (!map) return false;
    if (map.scope === 'actor') return true;
    return Boolean(mmState.allowPlayerEdit);
}

function wsSend(payload) {
    if (mmState.ws && mmState.ws.readyState === WebSocket.OPEN) {
        mmState.ws.send(JSON.stringify(payload));
    }
}

function sendMindmapOp(op) {
    const map = getActiveMap();
    if (!map || !canEditActiveMap()) return;
    wsSend({
        type: 'mindmap_op',
        actorId: mmState.actorId,
        actorName: mmState.actorName || 'Player',
        mapRef: map.ref,
        op
    });
}

function notifyTableOpen(map) {
    if (mmState.tvMode || !map || map.scope !== 'shared') return;
    mmState.openedSharedOnce = true;
    mmState.sentCloseNotice = false;
    wsSend({
        type: 'mindmap_open',
        actorId: mmState.actorId,
        actorName: mmState.actorName || 'Player',
        mapRef: map.ref
    });
}

function notifyTableClose() {
    if (mmState.tvMode || !mmState.openedSharedOnce || mmState.sentCloseNotice) return;
    mmState.sentCloseNotice = true;
    wsSend({
        type: 'mindmap_close',
        actorId: mmState.actorId,
        actorName: mmState.actorName || 'Player'
    });
}

function returnToSheet() {
    notifyTableClose();
    setTimeout(() => { window.location.href = '/'; }, 80);
}

function connectWs() {
    clearTimeout(mmState.reconnectTimer);
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/dh-companion`;
    const dot = document.getElementById('mm-conn-dot');
    if (dot) dot.className = 'w-2 h-2 rounded-full bg-amber-400 flex-shrink-0';

    try {
        const ws = new WebSocket(url);
        mmState.ws = ws;

        ws.onopen = () => {
            if (dot) dot.className = 'w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0';
            wsSend({ type: 'mindmap_request_state', actorId: mmState.actorId });
        };

        ws.onmessage = (ev) => {
            try {
                const msg = JSON.parse(ev.data);
                handleWsMessage(msg);
            } catch (_) {}
        };

        ws.onclose = () => {
            if (dot) dot.className = 'w-2 h-2 rounded-full bg-rose-500 flex-shrink-0';
            mmState.reconnectTimer = setTimeout(connectWs, 3500);
        };
    } catch (_) {
        if (dot) dot.className = 'w-2 h-2 rounded-full bg-rose-500 flex-shrink-0';
    }
}

function handleWsMessage(msg) {
    if (!msg || !msg.type) return;

    if (msg.type === 'full_state' && Array.isArray(msg.actors)) {
        const me = msg.actors.find(a => a.id === mmState.actorId);
        if (me) mmState.actorName = me.name;
    } else if (msg.type === 'mindmap_state') {
        const hadMap = Boolean(getActiveMap());
        mmState.enabled = Boolean(msg.enabled);
        mmState.allowPlayerEdit = Boolean(msg.allowPlayerEdit);
        mmState.requireApproval = Boolean(msg.requireApproval);
        mmState.allowPersonalMaps = Boolean(msg.allowPersonalMaps);
        mmState.sharedMaps = Array.isArray(msg.sharedMaps) ? msg.sharedMaps : [];
        mmState.personalMapsByActor = (msg.personalMapsByActor && typeof msg.personalMapsByActor === 'object')
            ? msg.personalMapsByActor
            : {};

        const available = getAllVisibleMaps();
        if (!available.some(x => x.ref === mmState.activeMapRef)) {
            mmState.activeMapRef = available[0]?.ref || '';
        }

        renderTopbar();
        renderCanvas();

        const current = getActiveMap();
        if (!hadMap && current) {
            requestAnimationFrame(() => fitView());
        }
        if (mmState.touchpadMode) renderTouchpadHeader();
    } else if (msg.type === 'mindmap_tv_sync' && mmState.tvMode && msg.mapRef) {
        if (mmState.sharedMaps.some(x => x.ref === msg.mapRef)) {
            mmState.activeMapRef = msg.mapRef;
            renderTopbar();
            renderCanvas();
            requestAnimationFrame(() => fitView());
        }
    } else if (msg.type === 'mindmap_viewport_sync' && mmState.tvMode && msg.viewport) {
        applyLocalViewportCmd(msg.viewport);
    } else if (msg.type === 'mindmap_tv_close' && mmState.tvMode) {
        mmState.activeMapRef = '';
        renderTopbar();
        renderCanvas();
    } else if (msg.type === 'mindmap_personal_created' && msg.actorId === mmState.actorId && msg.mapRef) {
        mmState.activeMapRef = msg.mapRef;
        safeSet(STORAGE_KEY_LAST_MM, msg.mapRef);
        renderTopbar();
        renderCanvas();
        fitView();
    } else if (msg.type === 'mindmap_feedback') {
        if (!msg.actorId || msg.actorId === mmState.actorId) {
            showToast(msg.message, msg.level || 'info');
        }
    }
}

function renderTopbar() {
    const sel = document.getElementById('mm-map-select');
    const newPersonalBtn = document.getElementById('mm-btn-new-personal');
    const delPersonalBtn = document.getElementById('mm-btn-del-personal');
    const fabAdd = document.getElementById('mm-fab-add');
    const tvName = document.getElementById('mm-tv-map-name');

    if (sel) {
        sel.innerHTML = '';
        if (mmState.sharedMaps.length) {
            const og = document.createElement('optgroup');
            og.label = m('groupShared');
            mmState.sharedMaps.forEach(mp => {
                const o = document.createElement('option');
                o.value = mp.ref;
                o.textContent = mp.name;
                if (mp.ref === mmState.activeMapRef) o.selected = true;
                og.appendChild(o);
            });
            sel.appendChild(og);
        }
        const myPersonal = getMyPersonalMaps();
        if (myPersonal.length) {
            const og = document.createElement('optgroup');
            og.label = m('groupPersonal');
            myPersonal.forEach(mp => {
                const o = document.createElement('option');
                o.value = mp.ref;
                o.textContent = mp.name;
                if (mp.ref === mmState.activeMapRef) o.selected = true;
                og.appendChild(o);
            });
            sel.appendChild(og);
        }
    }

    const active = getActiveMap();
    if (tvName) tvName.textContent = active ? active.name : '';
    if (newPersonalBtn) newPersonalBtn.classList.toggle('hidden', mmState.tvMode || !mmState.enabled || !mmState.allowPersonalMaps || !mmState.actorId);
    if (delPersonalBtn) delPersonalBtn.classList.toggle('hidden', mmState.tvMode || !active || active.scope !== 'actor');
    if (fabAdd) fabAdd.classList.toggle('hidden', !canEditActiveMap());
}

function onSelectMap(ref) {
    mmState.activeMapRef = ref;
    safeSet(STORAGE_KEY_LAST_MM, ref);
    mmState.selected = null;
    cancelConnectMode();
    renderTopbar();
    renderCanvas();
    fitView();
    const map = getActiveMap();
    if (mmState.openedSharedOnce && map && map.scope === 'shared') notifyTableOpen(map);
}

function onSearchInput(val) {
    mmState.searchTerm = String(val || '').trim().toLowerCase();
    renderCanvas();
}

function applyLocalViewportCmd(cmd) {
    if (!cmd) return;
    if (cmd.mode === 'fit') {
        fitView();
        return;
    }
    if (cmd.mode === 'delta') {
        const dx = Number(cmd.dx) || 0;
        const dy = Number(cmd.dy) || 0;
        const sf = Number(cmd.scaleFactor) || 1;
        if (dx || dy) {
            mmState.pan.x += dx;
            mmState.pan.y += dy;
        }
        if (sf !== 1 && Number.isFinite(sf) && sf > 0) {
            const stage = document.getElementById('mm-stage');
            const cx = (stage?.clientWidth || window.innerWidth) / 2;
            const cy = (stage?.clientHeight || window.innerHeight) / 2;
            const wx = (cx - mmState.pan.x) / mmState.zoom;
            const wy = (cy - mmState.pan.y) / mmState.zoom;
            mmState.zoom = Math.max(0.15, Math.min(4, mmState.zoom * sf));
            mmState.pan.x = cx - wx * mmState.zoom;
            mmState.pan.y = cy - wy * mmState.zoom;
        }
        updateWorldTransform();
    }
}

function toggleTvMode(enable) {
    const prevActive = getActiveMap();
    mmState.tvMode = Boolean(enable);
    document.body.classList.toggle('tv-mode', mmState.tvMode);
    if (mmState.tvMode) {
        mmState.selected = null;
        cancelConnectMode();
        if (!prevActive || prevActive.scope !== 'shared') {
            mmState.activeMapRef = mmState.sharedMaps[0]?.ref || '';
        } else {
            mmState.activeMapRef = prevActive.ref;
        }
    }
    renderTopbar();
    renderCanvas();
    requestAnimationFrame(() => fitView());
}

function renderTouchpadHeader() {
    const sel = document.getElementById('mm-tp-map-select');
    const titleEl = document.getElementById('mm-tp-map-title');
    const active = getActiveMap();
    if (titleEl) titleEl.textContent = active ? active.name : '';
    if (sel) {
        sel.innerHTML = '';
        mmState.sharedMaps.forEach(mp => {
            const o = document.createElement('option');
            o.value = mp.ref;
            o.textContent = mp.name;
            if (mp.ref === mmState.activeMapRef) o.selected = true;
            sel.appendChild(o);
        });
    }
}

function openTvTouchpad() {
    const active = getActiveMap();
    let targetMap = (active && active.scope === 'shared') ? active : null;
    if (!targetMap) {
        if (!mmState.sharedMaps.length) {
            showToast(m('tvNoShared'), 'info');
            return;
        }
        showToast(m('tvNoShared'), 'info');
        return;
    }

    mmState.selected = null;
    cancelConnectMode();
    mmState.touchpadMode = true;
    notifyTableOpen(targetMap);
    renderTouchpadHeader();
    document.getElementById('mm-touchpad-overlay')?.classList.remove('hidden');
    showToast(m('tvOpenedToast'), 'success');
}

function onTouchpadSelectMap(ref) {
    const map = mmState.sharedMaps.find(x => x.ref === ref);
    if (!map) return;
    mmState.activeMapRef = map.ref;
    safeSet(STORAGE_KEY_LAST_MM, map.ref);
    renderTopbar();
    renderCanvas();
    renderTouchpadHeader();
    notifyTableOpen(map);
}

function exitTouchpadToEditor() {
    mmState.touchpadMode = false;
    document.getElementById('mm-touchpad-overlay')?.classList.add('hidden');
    renderTopbar();
    renderCanvas();
    requestAnimationFrame(() => fitView());
}

function closeTvFromTouchpad() {
    mmState.touchpadMode = false;
    mmState.openedSharedOnce = false;
    mmState.sentCloseNotice = true;
    document.getElementById('mm-touchpad-overlay')?.classList.add('hidden');
    wsSend({
        type: 'mindmap_close',
        force: true,
        actorId: mmState.actorId,
        actorName: mmState.actorName || 'Player'
    });
    renderTopbar();
    renderCanvas();
    requestAnimationFrame(() => fitView());
}

function sendViewportToTv(viewport) {
    wsSend({
        type: 'mindmap_viewport',
        actorId: mmState.actorId,
        viewport
    });
}

function sendTouchpadFit() {
    sendViewportToTv({ mode: 'fit' });
}

function sendTouchpadZoom(scaleFactor) {
    sendViewportToTv({ mode: 'delta', dx: 0, dy: 0, scaleFactor });
}

function setupTouchpadInteractions() {
    const surface = document.getElementById('mm-touchpad-surface');
    const ripplesBox = document.getElementById('mm-tp-ripples');
    if (!surface) return;

    const tpPointers = new Map();
    let lastSingle = null;
    let lastPinchDist = null;
    let lastTapTs = 0;

    let pendingDx = 0;
    let pendingDy = 0;
    let pendingScale = 1;
    let flushTimer = null;

    const scheduleFlush = () => {
        if (flushTimer) return;
        flushTimer = setTimeout(() => {
            flushTimer = null;
            if (Math.abs(pendingDx) >= 0.5 || Math.abs(pendingDy) >= 0.5 || Math.abs(pendingScale - 1) >= 0.004) {
                sendViewportToTv({
                    mode: 'delta',
                    dx: Math.round(pendingDx),
                    dy: Math.round(pendingDy),
                    scaleFactor: Number(pendingScale.toFixed(4))
                });
                pendingDx = 0;
                pendingDy = 0;
                pendingScale = 1;
            }
        }, 32);
    };

    const updateRipples = () => {
        if (!ripplesBox) return;
        const rect = surface.getBoundingClientRect();
        ripplesBox.innerHTML = '';
        tpPointers.forEach(pt => {
            const r = document.createElement('div');
            r.className = 'mm-tp-ripple';
            r.style.left = `${pt.x - rect.left}px`;
            r.style.top = `${pt.y - rect.top}px`;
            ripplesBox.appendChild(r);
        });
    };

    surface.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = Math.exp((e.deltaY < 0 ? 1 : -1) * 0.14);
        pendingScale *= factor;
        scheduleFlush();
    }, { passive: false });

    surface.addEventListener('pointerdown', (e) => {
        surface.setPointerCapture(e.pointerId);
        tpPointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false });
        surface.classList.add('active-drag');

        if (tpPointers.size === 1) {
            lastSingle = { x: e.clientX, y: e.clientY };
            lastPinchDist = null;
        } else if (tpPointers.size === 2) {
            const pts = Array.from(tpPointers.values());
            lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            lastSingle = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        }
        updateRipples();
    });

    surface.addEventListener('pointermove', (e) => {
        const prev = tpPointers.get(e.pointerId);
        if (!prev) return;
        if (Math.hypot(e.clientX - prev.startX, e.clientY - prev.startY) > 6) prev.moved = true;
        prev.x = e.clientX;
        prev.y = e.clientY;

        if (tpPointers.size === 1 && lastSingle) {
            const dx = (e.clientX - lastSingle.x) * 1.65;
            const dy = (e.clientY - lastSingle.y) * 1.65;
            lastSingle = { x: e.clientX, y: e.clientY };
            pendingDx += dx;
            pendingDy += dy;
            scheduleFlush();
        } else if (tpPointers.size === 2) {
            const pts = Array.from(tpPointers.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
            if (lastPinchDist && lastPinchDist > 10 && dist > 10) {
                pendingScale *= (dist / lastPinchDist);
            }
            if (lastSingle) {
                pendingDx += (mid.x - lastSingle.x) * 1.2;
                pendingDy += (mid.y - lastSingle.y) * 1.2;
            }
            lastPinchDist = dist;
            lastSingle = mid;
            scheduleFlush();
        }
        updateRipples();
    });

    const endTp = (e) => {
        const entry = tpPointers.get(e.pointerId);
        tpPointers.delete(e.pointerId);

        if (entry && !entry.moved && tpPointers.size === 0) {
            const now = Date.now();
            if (now - lastTapTs < 320) {
                sendTouchpadFit();
                lastTapTs = 0;
            } else {
                lastTapTs = now;
            }
        }

        if (tpPointers.size === 0) {
            surface.classList.remove('active-drag');
            lastSingle = null;
            lastPinchDist = null;
        } else if (tpPointers.size === 1) {
            const only = Array.from(tpPointers.values())[0];
            lastSingle = { x: only.x, y: only.y };
            lastPinchDist = null;
        }
        updateRipples();
    };

    surface.addEventListener('pointerup', endTp);
    surface.addEventListener('pointercancel', endTp);
}

function updateWorldTransform() {
    const world = document.getElementById('mm-world');
    const stage = document.getElementById('mm-stage');
    if (world) world.style.transform = `translate(${mmState.pan.x}px, ${mmState.pan.y}px) scale(${mmState.zoom})`;
    if (stage) {
        const gs = Math.max(12, 28 * mmState.zoom);
        stage.style.backgroundSize = `${gs}px ${gs}px`;
        stage.style.backgroundPosition = `${mmState.pan.x}px ${mmState.pan.y}px`;
    }
}

function fitView() {
    const map = getActiveMap();
    const stage = document.getElementById('mm-stage');
    if (!map || !stage) return;

    const items = [...(map.nodes || []), ...(map.groups || [])];
    if (!items.length) {
        mmState.pan = { x: stage.clientWidth / 2, y: stage.clientHeight / 2 };
        mmState.zoom = 1;
        updateWorldTransform();
        return;
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    items.forEach(it => {
        const w = it.width || 180;
        const h = it.height || 64;
        minX = Math.min(minX, it.x);
        minY = Math.min(minY, it.y);
        maxX = Math.max(maxX, it.x + w);
        maxY = Math.max(maxY, it.y + h);
    });

    const pad = 60;
    const bw = Math.max(200, maxX - minX + pad * 2);
    const bh = Math.max(160, maxY - minY + pad * 2);
    const zoom = Math.max(0.2, Math.min(1.25, Math.min(stage.clientWidth / bw, stage.clientHeight / bh)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    mmState.zoom = zoom;
    mmState.pan = {
        x: stage.clientWidth / 2 - cx * zoom,
        y: stage.clientHeight / 2 - cy * zoom
    };
    updateWorldTransform();
}

function getEntityBounds(map, id, visited = new Set()) {
    if (visited.has(id)) return { x: 0, y: 0, w: 0, h: 0 };
    visited.add(id);

    const node = (map.nodes || []).find(n => n.id === id);
    if (node) {
        const el = document.querySelector(`.mm-node[data-id="${CSS.escape(node.id)}"]`);
        const w = el ? el.offsetWidth : (node.width || (node.nodeType === 'text' ? 100 : 170));
        const h = el ? el.offsetHeight : (node.height || (node.nodeType === 'text' ? 36 : 54));
        return { x: node.x, y: node.y, w, h };
    }

    const group = (map.groups || []).find(g => g.id === id);
    if (group) return { x: group.x, y: group.y, w: group.width || 220, h: group.height || 200 };

    const conn = (map.connections || []).find(c => c.id === id);
    if (conn) {
        const a = getEntityBounds(map, conn.from, visited);
        const b = getEntityBounds(map, conn.to, visited);
        const cx = (conn.pinned && conn.cx !== undefined) ? conn.cx : (a.x + a.w / 2 + b.x + b.w / 2) / 2;
        const cy = (conn.pinned && conn.cy !== undefined) ? conn.cy : (a.y + a.h / 2 + b.y + b.h / 2) / 2;
        return { x: cx - 7, y: cy - 7, w: 14, h: 14 };
    }

    return { x: 0, y: 0, w: 0, h: 0 };
}

function getEdgePoint(sourcePt, rect) {
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    if (!rect.w && !rect.h) return { x: cx, y: cy };
    const dx = sourcePt.x - cx;
    const dy = sourcePt.y - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    const scale = Math.min((rect.w / 2) / Math.abs(dx || 0.001), (rect.h / 2) / Math.abs(dy || 0.001));
    return { x: cx + dx * scale, y: cy + dy * scale };
}

function buildInlineNotesHtml(notes, boxClass = 'mm-entity-notes') {
    if (!Array.isArray(notes) || !notes.length) return '';
    const rows = notes.map(note => {
        const author = note.author ? `<span class="mm-entity-note-author">— ${escapeHtml(note.author)}</span>` : '';
        return `<div class="mm-entity-note-row">${escapeHtml(note.text || '')}${author}</div>`;
    }).join('');
    return `<div class="${boxClass}">${rows}</div>`;
}

function renderCanvas() {
    const groupsLayer = document.getElementById('mm-groups-layer');
    const nodesLayer = document.getElementById('mm-nodes-layer');
    const emptyState = document.getElementById('mm-empty-state');
    const emptyTitle = document.getElementById('mm-empty-title');
    const emptySub = document.getElementById('mm-empty-sub');

    groupsLayer.innerHTML = '';
    nodesLayer.innerHTML = '';

    const map = getActiveMap();
    if (!mmState.enabled || !map) {
        document.getElementById('mm-svg-layer').innerHTML = '';
        document.getElementById('mm-conns-layer').innerHTML = '';
        emptyState.classList.remove('hidden');
        emptyTitle.textContent = mmState.enabled ? m('noMapsTitle') : m('disabledTitle');
        emptySub.textContent = mmState.enabled ? m('noMapsSub') : m('disabledSub');
        updateActionBar();
        return;
    }

    emptyState.classList.add('hidden');
    const term = mmState.searchTerm;
    const canEdit = canEditActiveMap();

    (map.groups || []).forEach(g => {
        const el = document.createElement('div');
        const isSel = mmState.selected?.kind === 'group' && mmState.selected.id === g.id;
        const dim = term && !(g.name || '').toLowerCase().includes(term);
        const col = g.color || '#333333';
        const alpha = g.alpha !== undefined ? g.alpha : 0.45;
        el.className = `mm-group ${g.locked ? 'locked' : ''} ${isSel ? 'selected' : ''} ${dim ? 'dimmed' : ''}`;
        el.dataset.id = g.id;
        el.style.left = `${g.x}px`;
        el.style.top = `${g.y}px`;
        el.style.width = `${g.width || 220}px`;
        el.style.height = `${g.height || 200}px`;
        el.style.borderColor = col;
        el.style.backgroundColor = hexToRgba(col, alpha);
        if (g.bgImage) {
            el.style.backgroundImage = `url('${g.bgImage}')`;
            el.style.backgroundSize = 'cover';
            el.style.backgroundPosition = 'center';
            el.style.backgroundBlendMode = 'overlay';
        }

        const lockIcon = g.locked ? '<span style="color:#f0c050;font-size:11px;">🔒</span>' : '';
        const groupNotesHtml = buildInlineNotesHtml(g.notes, 'mm-group-notes');

        el.innerHTML = `<div class="mm-group-header" data-group-id="${escapeHtml(g.id)}"><span>${escapeHtml(g.name || 'Group')}</span>${lockIcon}</div>${groupNotesHtml}`;
        groupsLayer.appendChild(el);
    });

    const portsHtml = canEdit
        ? '<div class="mm-port port-top" data-port="top"></div><div class="mm-port port-right" data-port="right"></div><div class="mm-port port-bottom" data-port="bottom"></div><div class="mm-port port-left" data-port="left"></div>'
        : '';

    (map.nodes || []).forEach(n => {
        const el = document.createElement('div');
        const isSel = mmState.selected?.kind === 'node' && mmState.selected.id === n.id;
        const dim = term && !(n.name || '').toLowerCase().includes(term);
        el.className = `mm-node ${n.nodeType === 'text' ? 'node-text' : ''} ${isSel ? 'selected' : ''} ${dim ? 'dimmed' : ''}`;
        el.dataset.id = n.id;
        el.style.left = `${n.x}px`;
        el.style.top = `${n.y}px`;
        if (n.width) el.style.width = `${n.width}px`;

        const nodeNotesHtml = buildInlineNotesHtml(n.notes, 'mm-entity-notes');

        if (n.nodeType === 'text') {
            const st = n.style || {};
            el.style.fontSize = `${st.fontSize || 16}px`;
            el.style.color = st.color || '#ffffff';
            el.style.backgroundColor = n.backgroundColor || 'transparent';
            el.innerHTML = `${portsHtml}<div>${escapeHtml(n.name || '')}</div>${nodeNotesHtml}`;
        } else {
            if (n.backgroundColor) el.style.backgroundColor = n.backgroundColor;
            const imgHtml = n.img
                ? `<img src="${escapeHtml(n.img)}" alt="" class="mm-node-img" onerror="this.remove();" />`
                : '';
            const commentHtml = (!n.showTooltip && n.comment)
                ? `<div class="mm-node-comment">${escapeHtml(n.comment)}</div>`
                : '';
            el.innerHTML = `${portsHtml}<div class="mm-node-row">${imgHtml}<div class="mm-node-title">${escapeHtml(n.name || '')}</div></div>${commentHtml}${nodeNotesHtml}`;
        }

        nodesLayer.appendChild(el);
    });

    renderConnections(map);
    updateActionBar();
    updateWorldTransform();
}

function renderConnections(map, tempTargetPt = null) {
    const svg = document.getElementById('mm-svg-layer');
    const connsLayer = document.getElementById('mm-conns-layer');
    svg.innerHTML = '<defs></defs>';
    connsLayer.innerHTML = '';

    const defs = svg.querySelector('defs');
    const term = mmState.searchTerm;

    const drawOne = (boundsA, boundsB, c, isTemp = false) => {
        const cx1 = boundsA.x + boundsA.w / 2;
        const cy1 = boundsA.y + boundsA.h / 2;
        const cx2 = boundsB.x + boundsB.w / 2;
        const cy2 = boundsB.y + boundsB.h / 2;
        const hx = (c.pinned && c.cx !== undefined) ? c.cx : (cx1 + cx2) / 2;
        const hy = (c.pinned && c.cy !== undefined) ? c.cy : (cy1 + cy2) / 2;
        const p1 = getEdgePoint({ x: hx, y: hy }, boundsA);
        const p2 = getEdgePoint({ x: hx, y: hy }, boundsB);
        const x1 = p1.x, y1 = p1.y, x2 = p2.x, y2 = p2.y;

        const color = c.color || '#aaaaaa';
        const style = c.style || 'curve';
        let d = '';
        let lx = hx, ly = hy;

        if (style === 'straight') {
            if (!c.pinned) { d = `M ${x1} ${y1} L ${x2} ${y2}`; lx = (x1 + x2) / 2; ly = (y1 + y2) / 2; }
            else d = `M ${x1} ${y1} L ${hx} ${hy} L ${x2} ${y2}`;
        } else if (style === 'orthogonal') {
            if (!c.pinned) { const midX = (x1 + x2) / 2; d = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`; lx = midX; ly = (y1 + y2) / 2; }
            else d = `M ${x1} ${y1} L ${hx} ${y1} L ${hx} ${hy} L ${x2} ${hy} L ${x2} ${y2}`;
        } else if (!c.pinned) {
            const midX = (x1 + x2) / 2;
            d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
            lx = 0.125 * x1 + 0.375 * midX + 0.375 * midX + 0.125 * x2;
            ly = 0.125 * y1 + 0.375 * y1 + 0.375 * y2 + 0.125 * y2;
        } else {
            const ctrlX = 2 * hx - 0.5 * (x1 + x2);
            const ctrlY = 2 * hy - 0.5 * (y1 + y2);
            d = `M ${x1} ${y1} Q ${ctrlX} ${ctrlY} ${x2} ${y2}`;
        }

        const dim = !isTemp && term && !(c.text || '').toLowerCase().includes(term);
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        if (dim) g.setAttribute('class', 'dimmed');

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', d);
        path.setAttribute('stroke', color);
        path.setAttribute('stroke-width', isTemp ? '2.5' : '2');
        path.setAttribute('fill', 'none');
        if (isTemp || c.strokeType === 'dashed') path.setAttribute('stroke-dasharray', '8,4');
        else if (c.strokeType === 'dotted') path.setAttribute('stroke-dasharray', '2,4');

        if (c.arrow && !isTemp) {
            const mid = `arrow-${color.replace('#', '')}`;
            if (!defs.querySelector(`#${mid}`)) {
                const mk = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
                mk.setAttribute('id', mid);
                mk.setAttribute('viewBox', '0 0 10 10');
                mk.setAttribute('refX', '10');
                mk.setAttribute('refY', '5');
                mk.setAttribute('markerWidth', '6');
                mk.setAttribute('markerHeight', '6');
                mk.setAttribute('orient', 'auto-start-reverse');
                const mp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                mp.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
                mp.setAttribute('fill', color);
                mk.appendChild(mp);
                defs.appendChild(mk);
            }
            path.setAttribute('marker-end', `url(#${mid})`);
        }
        g.appendChild(path);

        if (!isTemp) {
            const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            hit.setAttribute('d', d);
            hit.setAttribute('stroke', 'transparent');
            hit.setAttribute('stroke-width', '16');
            hit.setAttribute('fill', 'none');
            hit.setAttribute('class', 'mm-conn-hit');
            hit.dataset.connId = c.id;
            g.appendChild(hit);
        }

        const d1 = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        d1.setAttribute('cx', x1); d1.setAttribute('cy', y1); d1.setAttribute('r', '3.5'); d1.setAttribute('fill', color);
        g.appendChild(d1);

        if (!c.arrow || isTemp) {
            const d2 = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            d2.setAttribute('cx', x2); d2.setAttribute('cy', y2); d2.setAttribute('r', '3.5'); d2.setAttribute('fill', color);
            g.appendChild(d2);
        }
        svg.appendChild(g);

        if (!isTemp) {
            const isSel = mmState.selected?.kind === 'conn' && mmState.selected.id === c.id;
            const hasText = Boolean(c.text && c.text.trim());
            const connNotesHtml = buildInlineNotesHtml(c.notes, 'mm-conn-notes');

            const wrap = document.createElement('div');
            wrap.className = `mm-conn-wrap ${dim ? 'dimmed' : ''}`;
            wrap.style.left = `${lx}px`;
            wrap.style.top = `${ly}px`;

            const lbl = document.createElement('div');
            lbl.className = `mm-conn-label ${hasText ? '' : 'empty'} ${isSel ? 'selected' : ''}`;
            lbl.dataset.connId = c.id;
            if (hasText) lbl.textContent = c.text.trim();
            wrap.appendChild(lbl);

            if (connNotesHtml) {
                const tmp = document.createElement('div');
                tmp.innerHTML = connNotesHtml;
                const notesEl = tmp.firstElementChild;
                if (notesEl) {
                    notesEl.dataset.connId = c.id;
                    wrap.appendChild(notesEl);
                }
            }
            connsLayer.appendChild(wrap);
        }
    };

    (map.connections || []).forEach(c => {
        if (c.from === c.to) return;
        drawOne(getEntityBounds(map, c.from), getEntityBounds(map, c.to), c, false);
    });

    if (tempTargetPt && mmState.dragState?.mode === 'port') {
        drawOne(
            getEntityBounds(map, mmState.dragState.sourceId),
            { x: tempTargetPt.x, y: tempTargetPt.y, w: 0, h: 0 },
            { color: '#f0c050', style: 'curve' },
            true
        );
    }
}

function hexToRgba(hex, alpha) {
    let r = 51, g = 51, b = 51;
    if (typeof hex === 'string') {
        if (hex.length === 4) {
            r = parseInt(hex[1] + hex[1], 16);
            g = parseInt(hex[2] + hex[2], 16);
            b = parseInt(hex[3] + hex[3], 16);
        } else if (hex.length === 7) {
            r = parseInt(hex.slice(1, 3), 16);
            g = parseInt(hex.slice(3, 5), 16);
            b = parseInt(hex.slice(5, 7), 16);
        }
    }
    return `rgba(${r},${g},${b},${alpha})`;
}

function updateActionBar() {
    const bar = document.getElementById('mm-action-bar');
    if (!bar) return;
    const map = getActiveMap();
    if (!map || !mmState.selected || !canEditActiveMap()) {
        bar.classList.add('hidden');
        return;
    }

    const { kind, id } = mmState.selected;
    let entity = null;
    if (kind === 'node') entity = (map.nodes || []).find(n => n.id === id);
    else if (kind === 'group') entity = (map.groups || []).find(g => g.id === id);
    else if (kind === 'conn') entity = (map.connections || []).find(c => c.id === id);

    if (!entity) {
        mmState.selected = null;
        bar.classList.add('hidden');
        return;
    }

    document.getElementById('mm-sel-title').textContent = entity.name || entity.text || (kind === 'conn' ? m('modalEditConn') : '');
    document.getElementById('mm-act-connect').classList.toggle('hidden', kind === 'conn');

    const lockBtn = document.getElementById('mm-act-lock');
    if (lockBtn) {
        const showLock = kind === 'group' && map.scope === 'actor';
        lockBtn.classList.toggle('hidden', !showLock);
        lockBtn.textContent = entity.locked ? '🔓' : '🔒';
    }

    bar.classList.remove('hidden');
}

function selectEntity(kind, id) {
    mmState.selected = (kind && id) ? { kind, id } : null;
    renderCanvas();
}

function startConnectFromSelected() {
    if (!mmState.selected || mmState.selected.kind === 'conn') return;
    mmState.connectSourceId = mmState.selected.id;
    document.getElementById('mm-connect-banner').classList.remove('hidden');
}

function cancelConnectMode() {
    mmState.connectSourceId = null;
    document.getElementById('mm-connect-banner')?.classList.add('hidden');
}

function createConnectionBetween(fromId, toId) {
    if (!fromId || !toId || fromId === toId) return;
    sendMindmapOp({
        action: 'add_connection',
        connection: {
            from: fromId,
            to: toId,
            color: '#aaaaaa',
            text: '',
            style: 'curve',
            strokeType: 'solid',
            arrow: false,
            hidden: false
        }
    });
}

function toggleAddMenu() {
    document.getElementById('mm-add-menu')?.classList.toggle('hidden');
}

function clientToWorld(clientX, clientY) {
    const rect = document.getElementById('mm-stage').getBoundingClientRect();
    return {
        x: (clientX - rect.left - mmState.pan.x) / mmState.zoom,
        y: (clientY - rect.top - mmState.pan.y) / mmState.zoom
    };
}

function setupStageInteractions() {
    const stage = document.getElementById('mm-stage');

    stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        const rect = stage.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const wx = (mx - mmState.pan.x) / mmState.zoom;
        const wy = (my - mmState.pan.y) / mmState.zoom;
        const factor = Math.exp((e.deltaY < 0 ? 1 : -1) * 0.12);
        mmState.zoom = Math.max(0.15, Math.min(4, mmState.zoom * factor));
        mmState.pan.x = mx - wx * mmState.zoom;
        mmState.pan.y = my - wy * mmState.zoom;
        updateWorldTransform();
    }, { passive: false });

    stage.addEventListener('pointerdown', (e) => {
        document.getElementById('mm-add-menu')?.classList.add('hidden');
        stage.setPointerCapture(e.pointerId);
        mmState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (mmState.pointers.size === 2) {
            const pts = Array.from(mmState.pointers.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;
            mmState.pinchStart = { dist, zoom: mmState.zoom, midX, midY, panX: mmState.pan.x, panY: mmState.pan.y };
            mmState.dragState = null;
            return;
        }

        const map = getActiveMap();
        if (!map) return;

        const target = e.target;
        const portEl = target.closest('.mm-port');
        const nodeEl = target.closest('.mm-node');
        const groupHeaderEl = target.closest('.mm-group-header');
        const connEl = target.closest('.mm-conn-label, .mm-conn-hit, .mm-conn-notes');
        const groupNotesEl = target.closest('.mm-group-notes');

        if (mmState.connectSourceId) {
            const tid = nodeEl?.dataset.id || groupHeaderEl?.dataset.groupId || null;
            if (tid && tid !== mmState.connectSourceId) {
                createConnectionBetween(mmState.connectSourceId, tid);
            }
            cancelConnectMode();
            return;
        }

        if (portEl && nodeEl && canEditActiveMap()) {
            mmState.dragState = {
                mode: 'port',
                sourceId: nodeEl.dataset.id,
                startX: e.clientX,
                startY: e.clientY,
                moved: false
            };
            return;
        }

        if (connEl) {
            const cid = connEl.dataset.connId;
            if (cid) selectEntity('conn', cid);
            return;
        }

        if (groupNotesEl) {
            const grpEl = groupNotesEl.closest('.mm-group');
            if (grpEl?.dataset.id) selectEntity('group', grpEl.dataset.id);
            return;
        }

        if (nodeEl) {
            const nid = nodeEl.dataset.id;
            const node = (map.nodes || []).find(n => n.id === nid);
            if (!node) return;
            const worldPt = clientToWorld(e.clientX, e.clientY);
            mmState.dragState = {
                mode: canEditActiveMap() ? 'node' : 'tap_node',
                id: nid,
                startX: e.clientX,
                startY: e.clientY,
                offsetX: worldPt.x - node.x,
                offsetY: worldPt.y - node.y,
                moved: false
            };
            return;
        }

        if (groupHeaderEl) {
            const gid = groupHeaderEl.dataset.groupId;
            const grp = (map.groups || []).find(g => g.id === gid);
            if (!grp) return;
            if (grp.locked && canEditActiveMap()) {
                selectEntity('group', gid);
                showToast(m('lockedToast'), 'info');
                return;
            }
            const worldPt = clientToWorld(e.clientX, e.clientY);
            const childNodes = (map.nodes || []).filter(n => {
                const b = getEntityBounds(map, n.id);
                const cx = b.x + b.w / 2;
                const cy = b.y + b.h / 2;
                return cx >= grp.x && cx <= grp.x + grp.width && cy >= grp.y && cy <= grp.y + grp.height;
            });
            mmState.dragState = {
                mode: canEditActiveMap() && !grp.locked ? 'group' : 'tap_group',
                id: gid,
                startX: e.clientX,
                startY: e.clientY,
                lastWorldX: worldPt.x,
                lastWorldY: worldPt.y,
                childNodes,
                moved: false
            };
            return;
        }

        mmState.dragState = {
            mode: 'pan',
            startX: e.clientX,
            startY: e.clientY,
            origPanX: mmState.pan.x,
            origPanY: mmState.pan.y,
            moved: false
        };
        stage.classList.add('panning');
    });

    stage.addEventListener('pointermove', (e) => {
        if (!mmState.pointers.has(e.pointerId)) return;
        mmState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (mmState.pointers.size === 2 && mmState.pinchStart) {
            const pts = Array.from(mmState.pointers.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;
            const rect = stage.getBoundingClientRect();
            const scale = dist / Math.max(1, mmState.pinchStart.dist);
            const nextZoom = Math.max(0.15, Math.min(4, mmState.pinchStart.zoom * scale));
            const startRelX = mmState.pinchStart.midX - rect.left;
            const startRelY = mmState.pinchStart.midY - rect.top;
            const wx = (startRelX - mmState.pinchStart.panX) / mmState.pinchStart.zoom;
            const wy = (startRelY - mmState.pinchStart.panY) / mmState.pinchStart.zoom;
            mmState.zoom = nextZoom;
            mmState.pan.x = (midX - rect.left) - wx * nextZoom;
            mmState.pan.y = (midY - rect.top) - wy * nextZoom;
            updateWorldTransform();
            return;
        }

        const ds = mmState.dragState;
        const map = getActiveMap();
        if (!ds || !map) return;

        if (Math.hypot(e.clientX - ds.startX, e.clientY - ds.startY) > 5) {
            ds.moved = true;
        }
        if (!ds.moved) return;

        if (ds.mode === 'pan') {
            mmState.pan.x = ds.origPanX + (e.clientX - ds.startX);
            mmState.pan.y = ds.origPanY + (e.clientY - ds.startY);
            updateWorldTransform();
        } else if (ds.mode === 'node') {
            const node = (map.nodes || []).find(n => n.id === ds.id);
            if (!node) return;
            const wp = clientToWorld(e.clientX, e.clientY);
            node.x = Math.round(wp.x - ds.offsetX);
            node.y = Math.round(wp.y - ds.offsetY);
            const el = document.querySelector(`.mm-node[data-id="${CSS.escape(node.id)}"]`);
            if (el) { el.style.left = `${node.x}px`; el.style.top = `${node.y}px`; }
            renderConnections(map);
        } else if (ds.mode === 'group') {
            const grp = (map.groups || []).find(g => g.id === ds.id);
            if (!grp) return;
            const wp = clientToWorld(e.clientX, e.clientY);
            const dx = wp.x - ds.lastWorldX;
            const dy = wp.y - ds.lastWorldY;
            ds.lastWorldX = wp.x;
            ds.lastWorldY = wp.y;
            grp.x = Math.round(grp.x + dx);
            grp.y = Math.round(grp.y + dy);
            const gEl = document.querySelector(`.mm-group[data-id="${CSS.escape(grp.id)}"]`);
            if (gEl) { gEl.style.left = `${grp.x}px`; gEl.style.top = `${grp.y}px`; }
            ds.childNodes.forEach(cn => {
                cn.x = Math.round(cn.x + dx);
                cn.y = Math.round(cn.y + dy);
                const nEl = document.querySelector(`.mm-node[data-id="${CSS.escape(cn.id)}"]`);
                if (nEl) { nEl.style.left = `${cn.x}px`; nEl.style.top = `${cn.y}px`; }
            });
            renderConnections(map);
        } else if (ds.mode === 'port') {
            const wp = clientToWorld(e.clientX, e.clientY);
            renderConnections(map, wp);
        }
    });

    const endPointer = (e) => {
        mmState.pointers.delete(e.pointerId);
        if (mmState.pointers.size < 2) mmState.pinchStart = null;
        stage.classList.remove('panning');

        const ds = mmState.dragState;
        mmState.dragState = null;
        const map = getActiveMap();
        if (!ds || !map) return;

        if (ds.mode === 'pan' && !ds.moved) {
            selectEntity(null, null);
        } else if (ds.mode === 'node') {
            if (!ds.moved) {
                const node = (map.nodes || []).find(n => n.id === ds.id);
                if (node?.type === 'map' && node.targetId && mmState.sharedMaps.some(x => x.ref === node.targetId)) {
                    onSelectMap(node.targetId);
                    return;
                }
                selectEntity('node', ds.id);
            } else {
                const node = (map.nodes || []).find(n => n.id === ds.id);
                if (node) sendMindmapOp({ action: 'move_nodes', moves: [{ id: node.id, x: node.x, y: node.y }] });
            }
        } else if (ds.mode === 'tap_node' && !ds.moved) {
            const node = (map.nodes || []).find(n => n.id === ds.id);
            if (node?.type === 'map' && node.targetId && mmState.sharedMaps.some(x => x.ref === node.targetId)) {
                onSelectMap(node.targetId);
                return;
            }
            selectEntity('node', ds.id);
        } else if (ds.mode === 'group') {
            if (!ds.moved) {
                selectEntity('group', ds.id);
            } else {
                const grp = (map.groups || []).find(g => g.id === ds.id);
                if (grp) {
                    sendMindmapOp({
                        action: 'move_group',
                        id: grp.id,
                        x: grp.x,
                        y: grp.y,
                        nodeIds: ds.childNodes.map(n => n.id)
                    });
                }
            }
        } else if (ds.mode === 'tap_group' && !ds.moved) {
            selectEntity('group', ds.id);
        } else if (ds.mode === 'port') {
            renderConnections(map);
            if (!ds.moved) {
                mmState.connectSourceId = ds.sourceId;
                document.getElementById('mm-connect-banner').classList.remove('hidden');
            } else {
                const elUnder = document.elementFromPoint(e.clientX, e.clientY);
                const hitNode = elUnder?.closest?.('.mm-node');
                const hitGroup = elUnder?.closest?.('.mm-group');
                const tid = hitNode?.dataset.id || hitGroup?.dataset.id || null;
                if (tid && tid !== ds.sourceId) createConnectionBetween(ds.sourceId, tid);
            }
        }
    };

    stage.addEventListener('pointerup', endPointer);
    stage.addEventListener('pointercancel', endPointer);
}

function openAddElementModal(kind) {
    document.getElementById('mm-add-menu')?.classList.add('hidden');
    mmState.editCtx = { mode: 'add', kind };
    const title = kind === 'card' ? m('modalNewCard') : (kind === 'text' ? m('modalNewText') : m('modalNewGroup'));
    document.getElementById('mm-edit-title').textContent = title;
    const fields = document.getElementById('mm-edit-fields');

    if (kind === 'card') {
        fields.innerHTML = `
            <div>
                <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelName'))}</label>
                <input id="mm-f-name" type="text" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-3 py-2 text-xs text-[#ebe9f2]" />
            </div>
            <div>
                <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelComment'))}</label>
                <textarea id="mm-f-comment" rows="2" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-3 py-2 text-xs text-[#ebe9f2] resize-none"></textarea>
            </div>
            <div class="flex items-center justify-between gap-3">
                <label class="text-[11px] text-[#9b9fb2]">${escapeHtml(m('labelColor'))}</label>
                <div class="flex items-center gap-2">
                    <input id="mm-f-color" type="color" value="#2b2b2b" class="w-10 h-8 rounded bg-transparent border border-[#2f3342]" />
                    <label class="flex items-center gap-1.5 text-[11px] text-[#cbd5e1]"><input id="mm-f-default-bg" type="checkbox" checked class="accent-[#d4a84f]" /> ${escapeHtml(m('labelDefaultBg'))}</label>
                </div>
            </div>`;
    } else if (kind === 'text') {
        fields.innerHTML = `
            <div>
                <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelText'))}</label>
                <input id="mm-f-name" type="text" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-3 py-2 text-xs text-[#ebe9f2]" />
            </div>
            <div class="flex items-center justify-between gap-3">
                <label class="text-[11px] text-[#9b9fb2]">${escapeHtml(m('labelColor'))}</label>
                <input id="mm-f-color" type="color" value="#f3e6c4" class="w-12 h-8 rounded bg-transparent border border-[#2f3342]" />
            </div>`;
    } else {
        fields.innerHTML = `
            <div>
                <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelName'))}</label>
                <input id="mm-f-name" type="text" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-3 py-2 text-xs text-[#ebe9f2]" />
            </div>
            <div class="flex items-center justify-between gap-3">
                <label class="text-[11px] text-[#9b9fb2]">${escapeHtml(m('labelColor'))}</label>
                <input id="mm-f-color" type="color" value="#3b4252" class="w-12 h-8 rounded bg-transparent border border-[#2f3342]" />
            </div>`;
    }

    document.getElementById('mm-modal-edit').classList.remove('hidden');
    setTimeout(() => document.getElementById('mm-f-name')?.focus(), 40);
}

function openNewPersonalModal() {
    mmState.editCtx = { mode: 'new_personal' };
    document.getElementById('mm-edit-title').textContent = m('modalNewPersonal');
    document.getElementById('mm-edit-fields').innerHTML = `
        <div>
            <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelName'))}</label>
            <input id="mm-f-name" type="text" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-3 py-2 text-xs text-[#ebe9f2]" />
        </div>`;
    document.getElementById('mm-modal-edit').classList.remove('hidden');
    setTimeout(() => document.getElementById('mm-f-name')?.focus(), 40);
}

function openEditSelectedModal() {
    const map = getActiveMap();
    if (!map || !mmState.selected) return;
    const { kind, id } = mmState.selected;
    const fields = document.getElementById('mm-edit-fields');

    if (kind === 'node') {
        const n = (map.nodes || []).find(x => x.id === id);
        if (!n) return;
        mmState.editCtx = { mode: 'edit', kind: n.nodeType === 'text' ? 'text' : 'card', id };
        document.getElementById('mm-edit-title').textContent = n.nodeType === 'text' ? m('modalEditText') : m('modalEditCard');
        if (n.nodeType === 'text') {
            fields.innerHTML = `
                <div>
                    <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelText'))}</label>
                    <input id="mm-f-name" type="text" value="${escapeHtml(n.name || '')}" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-3 py-2 text-xs text-[#ebe9f2]" />
                </div>
                <div class="flex items-center justify-between gap-3">
                    <label class="text-[11px] text-[#9b9fb2]">${escapeHtml(m('labelColor'))}</label>
                    <input id="mm-f-color" type="color" value="${escapeHtml(n.style?.color || '#ffffff')}" class="w-12 h-8 rounded bg-transparent border border-[#2f3342]" />
                </div>`;
        } else {
            fields.innerHTML = `
                <div>
                    <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelName'))}</label>
                    <input id="mm-f-name" type="text" value="${escapeHtml(n.name || '')}" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-3 py-2 text-xs text-[#ebe9f2]" />
                </div>
                <div>
                    <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelComment'))}</label>
                    <textarea id="mm-f-comment" rows="3" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-3 py-2 text-xs text-[#ebe9f2] resize-none">${escapeHtml(n.comment || '')}</textarea>
                </div>
                <div class="flex items-center justify-between gap-3">
                    <label class="text-[11px] text-[#9b9fb2]">${escapeHtml(m('labelColor'))}</label>
                    <div class="flex items-center gap-2">
                        <input id="mm-f-color" type="color" value="${escapeHtml(n.backgroundColor || '#2b2b2b')}" class="w-10 h-8 rounded bg-transparent border border-[#2f3342]" />
                        <label class="flex items-center gap-1.5 text-[11px] text-[#cbd5e1]"><input id="mm-f-default-bg" type="checkbox" ${!n.backgroundColor ? 'checked' : ''} class="accent-[#d4a84f]" /> ${escapeHtml(m('labelDefaultBg'))}</label>
                    </div>
                </div>`;
        }
    } else if (kind === 'group') {
        const g = (map.groups || []).find(x => x.id === id);
        if (!g) return;
        mmState.editCtx = { mode: 'edit', kind: 'group', id };
        document.getElementById('mm-edit-title').textContent = m('modalEditGroup');
        fields.innerHTML = `
            <div>
                <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelName'))}</label>
                <input id="mm-f-name" type="text" value="${escapeHtml(g.name || '')}" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-3 py-2 text-xs text-[#ebe9f2]" />
            </div>
            <div class="flex items-center justify-between gap-3">
                <label class="text-[11px] text-[#9b9fb2]">${escapeHtml(m('labelColor'))}</label>
                <input id="mm-f-color" type="color" value="${escapeHtml(g.color || '#333333')}" class="w-12 h-8 rounded bg-transparent border border-[#2f3342]" />
            </div>`;
    } else if (kind === 'conn') {
        const c = (map.connections || []).find(x => x.id === id);
        if (!c) return;
        mmState.editCtx = { mode: 'edit', kind: 'conn', id };
        document.getElementById('mm-edit-title').textContent = m('modalEditConn');
        fields.innerHTML = `
            <div>
                <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelText'))}</label>
                <input id="mm-f-name" type="text" value="${escapeHtml(c.text || '')}" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-3 py-2 text-xs text-[#ebe9f2]" />
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div>
                    <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelLineStyle'))}</label>
                    <select id="mm-f-style" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-2 py-2 text-xs text-[#ebe9f2]">
                        <option value="curve" ${c.style === 'curve' ? 'selected' : ''}>${escapeHtml(m('styleCurve'))}</option>
                        <option value="straight" ${c.style === 'straight' ? 'selected' : ''}>${escapeHtml(m('styleStraight'))}</option>
                        <option value="orthogonal" ${c.style === 'orthogonal' ? 'selected' : ''}>${escapeHtml(m('styleOrtho'))}</option>
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] text-[#9b9fb2] mb-1">${escapeHtml(m('labelStroke'))}</label>
                    <select id="mm-f-stroke" class="w-full rounded-lg bg-[#101218] border border-[#2f3342] px-2 py-2 text-xs text-[#ebe9f2]">
                        <option value="solid" ${c.strokeType === 'solid' ? 'selected' : ''}>${escapeHtml(m('strokeSolid'))}</option>
                        <option value="dashed" ${c.strokeType === 'dashed' ? 'selected' : ''}>${escapeHtml(m('strokeDashed'))}</option>
                        <option value="dotted" ${c.strokeType === 'dotted' ? 'selected' : ''}>${escapeHtml(m('strokeDotted'))}</option>
                    </select>
                </div>
            </div>
            <div class="flex items-center justify-between gap-3">
                <input id="mm-f-color" type="color" value="${escapeHtml(c.color || '#aaaaaa')}" class="w-12 h-8 rounded bg-transparent border border-[#2f3342]" />
                <label class="flex items-center gap-2 text-xs text-[#cbd5e1]"><input id="mm-f-arrow" type="checkbox" ${c.arrow ? 'checked' : ''} class="accent-[#d4a84f] w-4 h-4" /> ${escapeHtml(m('labelArrow'))}</label>
            </div>`;
    }

    document.getElementById('mm-modal-edit').classList.remove('hidden');
}

function closeEditModal() {
    mmState.editCtx = null;
    document.getElementById('mm-modal-edit').classList.add('hidden');
}

function saveEditModal() {
    const ctx = mmState.editCtx;
    if (!ctx) return;
    const stage = document.getElementById('mm-stage');
    const center = clientToWorld(stage.clientWidth / 2, stage.clientHeight / 2);

    if (ctx.mode === 'new_personal') {
        const name = (document.getElementById('mm-f-name')?.value || '').trim();
        if (!name) return;
        wsSend({ type: 'mindmap_create_personal', actorId: mmState.actorId, name });
        closeEditModal();
        return;
    }

    if (ctx.mode === 'add') {
        const name = (document.getElementById('mm-f-name')?.value || '').trim();
        if (!name) return;
        if (ctx.kind === 'card') {
            const comment = (document.getElementById('mm-f-comment')?.value || '').trim();
            const bg = document.getElementById('mm-f-default-bg')?.checked ? '' : (document.getElementById('mm-f-color')?.value || '');
            sendMindmapOp({
                action: 'add_node',
                node: {
                    nodeType: 'card',
                    docType: 'Note',
                    name,
                    img: 'icons/svg/book.svg',
                    comment,
                    backgroundColor: bg,
                    x: Math.round(center.x - 80),
                    y: Math.round(center.y - 25),
                    hidden: false
                }
            });
        } else if (ctx.kind === 'text') {
            const color = document.getElementById('mm-f-color')?.value || '#f3e6c4';
            sendMindmapOp({
                action: 'add_node',
                node: {
                    nodeType: 'text',
                    name,
                    x: Math.round(center.x - 50),
                    y: Math.round(center.y - 16),
                    backgroundColor: 'transparent',
                    style: { fontSize: 16, fontFamily: 'Signika', color },
                    hidden: false
                }
            });
        } else if (ctx.kind === 'group') {
            const color = document.getElementById('mm-f-color')?.value || '#3b4252';
            sendMindmapOp({
                action: 'add_group',
                group: {
                    name,
                    x: Math.round(center.x - 110),
                    y: Math.round(center.y - 100),
                    width: 220,
                    height: 200,
                    color,
                    alpha: 0.45,
                    hidden: false,
                    locked: false,
                    bgImage: ''
                }
            });
        }
        closeEditModal();
        return;
    }

    if (ctx.mode === 'edit') {
        if (ctx.kind === 'card') {
            const name = (document.getElementById('mm-f-name')?.value || '').trim();
            if (!name) return;
            const comment = (document.getElementById('mm-f-comment')?.value || '').trim();
            const backgroundColor = document.getElementById('mm-f-default-bg')?.checked ? '' : (document.getElementById('mm-f-color')?.value || '');
            sendMindmapOp({ action: 'update_node', id: ctx.id, patch: { name, comment, backgroundColor } });
        } else if (ctx.kind === 'text') {
            const name = (document.getElementById('mm-f-name')?.value || '').trim();
            if (!name) return;
            const color = document.getElementById('mm-f-color')?.value || '#ffffff';
            sendMindmapOp({ action: 'update_node', id: ctx.id, patch: { name, style: { fontSize: 16, fontFamily: 'Signika', color } } });
        } else if (ctx.kind === 'group') {
            const name = (document.getElementById('mm-f-name')?.value || '').trim();
            if (!name) return;
            const color = document.getElementById('mm-f-color')?.value || '#333333';
            sendMindmapOp({ action: 'update_group', id: ctx.id, patch: { name, color } });
        } else if (ctx.kind === 'conn') {
            const text = (document.getElementById('mm-f-name')?.value || '').trim();
            const style = document.getElementById('mm-f-style')?.value || 'curve';
            const strokeType = document.getElementById('mm-f-stroke')?.value || 'solid';
            const color = document.getElementById('mm-f-color')?.value || '#aaaaaa';
            const arrow = Boolean(document.getElementById('mm-f-arrow')?.checked);
            sendMindmapOp({ action: 'update_connection', id: ctx.id, patch: { text, style, strokeType, color, arrow } });
        }
        closeEditModal();
    }
}

function toggleSelectedGroupLock() {
    const map = getActiveMap();
    if (!map || mmState.selected?.kind !== 'group' || map.scope !== 'actor') return;
    const g = (map.groups || []).find(x => x.id === mmState.selected.id);
    if (!g) return;
    sendMindmapOp({ action: 'update_group', id: g.id, patch: { locked: !g.locked } });
}

function deleteSelectedElement() {
    const map = getActiveMap();
    if (!map || !mmState.selected) return;
    if (!confirm(m('confirmRemoveFromMap'))) return;

    const { kind, id } = mmState.selected;
    mmState.selected = null;
    updateActionBar();

    if (kind === 'node') sendMindmapOp({ action: 'delete_nodes', ids: [id] });
    else if (kind === 'group') sendMindmapOp({ action: 'delete_group', id });
    else if (kind === 'conn') sendMindmapOp({ action: 'delete_connection', id });
}

function confirmDeletePersonalMap() {
    const map = getActiveMap();
    if (!map || map.scope !== 'actor') return;
    if (!confirm(m('confirmDeletePersonal', { name: map.name }))) return;
    wsSend({ type: 'mindmap_delete_personal', actorId: mmState.actorId, mapRef: map.ref });
}

function openNotesModal() {
    const map = getActiveMap();
    if (!map || !mmState.selected) return;
    const { kind, id } = mmState.selected;
    const entity = kind === 'node'
        ? (map.nodes || []).find(n => n.id === id)
        : kind === 'group'
            ? (map.groups || []).find(g => g.id === id)
            : (map.connections || []).find(c => c.id === id);
    if (!entity) return;

    document.getElementById('mm-notes-title').textContent = `${m('notesTitle')}: ${entity.name || entity.text || ''}`;
    const listEl = document.getElementById('mm-notes-list');
    const notes = Array.isArray(entity.notes) ? entity.notes : [];
    listEl.innerHTML = '';

    if (!notes.length) {
        listEl.innerHTML = `<div class="text-xs text-[#6d7285] italic text-center py-4">${escapeHtml(m('notesEmpty'))}</div>`;
    } else {
        notes.forEach(note => {
            const row = document.createElement('div');
            row.className = 'p-2.5 rounded-lg bg-[#14161f] border border-[#2a2e3d] flex items-start justify-between gap-2 text-xs';
            row.innerHTML = `
                <div class="min-w-0 flex-1">
                    <div class="text-[#ebe9f2] break-words">${escapeHtml(note.text)}</div>
                    <div class="text-[10px] text-[#8c90a3] mt-0.5">— ${escapeHtml(note.author || '')}</div>
                </div>
                <button type="button" onclick="deleteNoteItem('${escapeHtml(entity.id)}','${escapeHtml(note.id)}')" class="text-rose-400/70 hover:text-rose-300 text-xs px-1">✕</button>
            `;
            listEl.appendChild(row);
        });
    }

    document.getElementById('mm-note-input').value = '';
    document.getElementById('mm-modal-notes').classList.remove('hidden');
}

function closeNotesModal() {
    document.getElementById('mm-modal-notes').classList.add('hidden');
}

function submitNewNote() {
    if (!mmState.selected) return;
    const inp = document.getElementById('mm-note-input');
    const text = (inp?.value || '').trim();
    if (!text) return;
    inp.value = '';
    sendMindmapOp({
        action: 'add_note',
        entityId: mmState.selected.id,
        text,
        author: mmState.actorName || 'Player',
        isGM: false
    });
    closeNotesModal();
}

function deleteNoteItem(entityId, noteId) {
    sendMindmapOp({ action: 'delete_note', entityId, noteId });
    closeNotesModal();
}

window.addEventListener('pagehide', () => notifyTableClose());
window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        cancelConnectMode();
        closeEditModal();
        closeNotesModal();
    }
});

window.addEventListener('DOMContentLoaded', () => {
    applyStaticLabels();
    if (mmState.tvMode) document.body.classList.add('tv-mode');
    setupStageInteractions();
    setupTouchpadInteractions();
    document.getElementById('mm-note-input')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); submitNewNote(); }
    });
    connectWs();
});
