// Client preferences, language switching, connection status, and bootstrap.

function applyClientPrefs() {
    const px = Math.max(11, Math.min(24, Number(appState.prefs.cardFontPx) || 13));
    document.documentElement.style.setProperty('--card-font-size', `${px}px`);
    document.documentElement.style.setProperty('--card-title-size', `${Math.max(13, Math.round(px * 1.1))}px`);

    const valEl = document.getElementById('card-font-val');
    const slider = document.getElementById('card-font-slider');
    const allChk = document.getElementById('pref-font-all');
    const joyChk = document.getElementById('pref-show-joystick');
    if (valEl) valEl.textContent = `${px} px`;
    if (slider) slider.value = px;
    if (allChk) allChk.checked = appState.prefs.applyFontAll;
    if (joyChk) joyChk.checked = appState.prefs.showJoystick;

    document.querySelectorAll('.currency-mode-btn').forEach(btn => {
        const active = btn.dataset.currencyMode === appState.prefs.currencyMode;
        btn.className = `currency-mode-btn py-2 px-2 rounded-md text-[11px] font-semibold transition ${
            active ? 'bg-[#d4a84f]/25 text-[#f3e6c4] border border-[#d4a84f]/50' : 'text-[#8c90a3] border border-transparent hover:text-[#ebe9f2]'
        }`;
    });

    document.querySelectorAll('.seat-btn').forEach(btn => {
        const active = btn.dataset.seat === appState.prefs.seatPosition;
        btn.className = `seat-btn w-full py-1.5 px-1 rounded-lg text-[11px] font-semibold border transition ${
            active ? 'bg-[#d4a84f]/25 border-[#d4a84f] text-[#f3e6c4]' : 'bg-[#1a1c24] border-[#2f3342] text-[#9b9fb2] hover:border-[#d4a84f]/50'
        }`;
    });

    document.querySelectorAll('.lang-btn').forEach(btn => {
        const active = btn.dataset.lang === appState.prefs.lang;
        btn.className = `lang-btn py-2 px-2 rounded-md text-[11px] font-semibold transition ${
            active ? 'bg-[#d4a84f]/25 text-[#f3e6c4] border border-[#d4a84f]/50' : 'text-[#8c90a3] border border-transparent hover:text-[#ebe9f2]'
        }`;
    });

    updateJoystickSeatLabel();
}

function setLanguage(lang) {
    appState.prefs.lang = lang === 'en' ? 'en' : 'ru';
    savePrefsForCurrentActor();
    applyStaticI18n();
    applyClientPrefs();
    updateConnectionUI(appState.connStatus || 'demo');
    renderCharacterSelection();
    renderFearBar();
    const actor = getCurrentActor();
    if (actor) {
        renderActiveCharacter();
    }
    if (!document.getElementById('modal-dice-tray').classList.contains('hidden')) {
        renderDiceTrayUI();
    }
    if (!document.getElementById('modal-roll').classList.contains('hidden')) {
        refreshRollModalUI();
    }
}

function setCurrencyMode(mode) {
    appState.prefs.currencyMode = mode === 'denominations' ? 'denominations' : 'coins';
    savePrefsForCurrentActor();
    applyClientPrefs();
    const actor = getCurrentActor();
    if (actor) renderCurrency(actor);
}

function setSeatPosition(pos) {
    appState.prefs.seatPosition = ['bottom', 'top', 'left', 'right'].includes(pos) ? pos : 'bottom';
    savePrefsForCurrentActor();
    applyClientPrefs();
}

function setCardFontSize(val) {
    const px = Math.max(11, Math.min(24, Number.parseInt(val, 10) || 13));
    appState.prefs.cardFontPx = px;
    savePrefsForCurrentActor();
    applyClientPrefs();
}

function stepCardFontSize(delta) {
    setCardFontSize(appState.prefs.cardFontPx + delta);
}

function toggleApplyFontAll(checked) {
    appState.prefs.applyFontAll = Boolean(checked);
    savePrefsForCurrentActor();
    const actor = getCurrentActor();
    if (actor) renderActiveCharacter();
}

function toggleLocalJoystick(checked) {
    appState.prefs.showJoystick = Boolean(checked);
    savePrefsForCurrentActor();
    updateFloatingControlsVisibility();
}

function openSettingsModal() {
    applyClientPrefs();
    updateFloatingControlsVisibility();
    const sub = document.getElementById('settings-scope-subtitle');
    const actor = getCurrentActor();
    if (sub) {
        sub.textContent = actor
            ? t('settings.subtitleForActor', { name: actor.name })
            : t('settings.subtitle');
    }
    document.getElementById('modal-settings').classList.remove('hidden');
}

function closeSettingsModal() {
    document.getElementById('modal-settings').classList.add('hidden');
}

function updateConnectionUI(status) {
    appState.connStatus = status || 'connecting';
    const selectDot = document.getElementById('select-conn-dot');
    const selectLabel = document.getElementById('select-conn-label');
    const headerDot = document.getElementById('header-conn-dot');
    const badge = document.getElementById('settings-conn-badge');

    const map = {
        demo:         { dot: 'bg-emerald-400', text: t('conn.demo'),         badge: t('badge.demo'),         badgeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
        connecting:   { dot: 'bg-amber-400',   text: t('conn.connecting'),   badge: t('badge.connecting'),   badgeCls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
        connected:    { dot: 'bg-emerald-400', text: t('conn.connected'),    badge: t('badge.connected'),    badgeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
        disconnected: { dot: 'bg-rose-500',    text: t('conn.disconnected'), badge: t('badge.disconnected'), badgeCls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
        error:        { dot: 'bg-rose-500',    text: t('conn.error'),        badge: t('badge.error'),        badgeCls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' }
    };
    const cfg = map[appState.connStatus] || map.connecting;
    if (selectDot) selectDot.className = `w-2 h-2 rounded-full ${cfg.dot}`;
    if (headerDot) headerDot.className = `w-2 h-2 rounded-full ${cfg.dot}`;
    if (selectLabel) selectLabel.textContent = cfg.text;
    if (badge) {
        badge.textContent = cfg.badge;
        badge.className = `text-[10px] font-bold px-2 py-0.5 rounded border ${cfg.badgeCls}`;
    }
}

function pulseSyncIndicator() {
    const dot = document.getElementById('header-conn-dot');
    if (!dot) return;
    dot.classList.remove('sync-pulse');
    void dot.offsetWidth;
    dot.classList.add('sync-pulse');
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    const colors = {
        success: 'border-emerald-500/50 text-emerald-200',
        error:   'border-rose-500/50 text-rose-200',
        info:    'border-[#d4a84f]/50 text-[#f3e6c4]'
    };
    toast.className = `pointer-events-auto bg-[#1a1c24]/95 backdrop-blur border ${colors[type] || colors.info} rounded-xl px-3.5 py-2.5 text-xs font-medium shadow-xl transition-all`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(6px)';
        setTimeout(() => toast.remove(), 220);
    }, 2600);
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

window.addEventListener('DOMContentLoaded', () => {
    applyStaticI18n();
    applyClientPrefs();
    loadDemoState();
    syncResponsiveSlots();

    const isLocalHost = /^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|.*\.local$)/i.test(location.hostname);
    const isServedByRelay = (location.protocol === 'http:' || location.protocol === 'https:') && isLocalHost;
    if (isServedByRelay) {
        const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const autoWsUrl = `${wsProto}//${location.host}/dh-companion`;
        appState.actors = [];
        renderAll();
        bridge.connect(autoWsUrl);
    } else {
        appState.hasSyncedRoster = true;
        updateConnectionUI('demo');
        renderAll();
    }
});
