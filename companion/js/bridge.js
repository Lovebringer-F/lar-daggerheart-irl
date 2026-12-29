// WebSocket client bridge to the local Foundry relay server.

class FoundrySyncBridge {
    constructor() {
        this.socket = null;
        this.reconnectTimer = null;
    }

    connect(url) {
        this.disconnect();
        appState.mode = 'ws';
        appState.wsUrl = url;
        safeStorageSet(STORAGE_KEY_WS, url);
        updateConnectionUI('connecting');

        try {
            this.socket = new WebSocket(url);

            this.socket.onopen = () => {
                appState.wsConnected = true;
                updateConnectionUI('connected');
                showToast(t('toast.wsConnected'), 'success');
                if (appState.selectedActorId) {
                    this.send({ type: 'select_actor', actorId: appState.selectedActorId });
                }
            };

            this.socket.onmessage = (event) => {
                try {
                    const msg = JSON.parse(event.data);
                    this.handleIncomingMessage(msg);
                } catch (err) {
                    console.error('Failed to parse Foundry message:', err);
                }
            };

            this.socket.onerror = () => updateConnectionUI('error');

            this.socket.onclose = () => {
                appState.wsConnected = false;
                if (appState.mode === 'ws') {
                    updateConnectionUI('disconnected');
                    this.reconnectTimer = setTimeout(() => {
                        if (appState.mode === 'ws') this.connect(appState.wsUrl);
                    }, 4000);
                }
            };
        } catch (_) {
            updateConnectionUI('error');
            showToast(t('toast.wsInvalid'), 'error');
        }
    }

    disconnect() {
        clearTimeout(this.reconnectTimer);
        if (this.socket) {
            this.socket.onclose = null;
            this.socket.close();
            this.socket = null;
        }
        appState.wsConnected = false;
    }

    send(payload) {
        if (appState.mode === 'ws' && this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify(payload));
        } else if (appState.mode === 'demo') {
            saveDemoState();
        }
    }

    handleIncomingMessage(msg) {
        if (!msg || !msg.type) return;

        if (msg.type === 'full_state') {
            if (typeof msg.gmFear === 'number') appState.gmFear = msg.gmFear;
            if (typeof msg.gmFearMax === 'number') appState.gmFearMax = msg.gmFearMax;
            if (msg.clientConfig) {
                if (typeof msg.clientConfig.joystickEnabled === 'boolean') {
                    appState.gmJoystickEnabled = msg.clientConfig.joystickEnabled;
                }
                if (typeof msg.clientConfig.mindmapEnabled === 'boolean') {
                    appState.gmMindmapEnabled = msg.clientConfig.mindmapEnabled;
                }
            }
            if (Array.isArray(msg.actors)) {
                appState.actors = msg.actors;
                appState.hasSyncedRoster = true;
            }
            if (appState.selectedActorId) {
                appState.prefs = loadPrefsForActor(appState.selectedActorId);
                applyStaticI18n();
                applyClientPrefs();
                updateConnectionUI(appState.connStatus || 'connected');
            }
            renderAll();
            updateFloatingControlsVisibility();
            pulseSyncIndicator();
        } else if (msg.type === 'client_config' && msg.clientConfig) {
            if (typeof msg.clientConfig.joystickEnabled === 'boolean') {
                appState.gmJoystickEnabled = msg.clientConfig.joystickEnabled;
            }
            if (typeof msg.clientConfig.mindmapEnabled === 'boolean') {
                appState.gmMindmapEnabled = msg.clientConfig.mindmapEnabled;
            }
            updateFloatingControlsVisibility();
        } else if (msg.type === 'ranges_state' && msg.actorId) {
            const target = appState.actors.find(a => a.id === msg.actorId);
            if (target) target.rangesActive = Boolean(msg.active);
            if (appState.selectedActorId === msg.actorId) updateRangesButtonUI();
        } else if (msg.type === 'roster_update' && Array.isArray(msg.actors)) {
            appState.actors = msg.actors;
            appState.hasSyncedRoster = true;
            renderAll();
            pulseSyncIndicator();
        } else if (msg.type === 'fear_sync') {
            appState.gmFear = Math.max(0, Math.min(msg.gmFearMax || appState.gmFearMax, msg.gmFear));
            if (msg.gmFearMax) appState.gmFearMax = msg.gmFearMax;
            renderFearBar();
            pulseSyncIndicator();
        } else if (msg.type === 'actor_sync' && msg.actor?.id) {
            const idx = appState.actors.findIndex(a => a.id === msg.actor.id);
            if (idx !== -1) appState.actors[idx] = { ...appState.actors[idx], ...msg.actor };
            else appState.actors.push(msg.actor);
            if (appState.selectedActorId === msg.actor.id) {
                renderActiveCharacter();
            }
            renderCharacterSelection();
            pulseSyncIndicator();
        } else if (msg.type === 'roll_started' && msg.actorId === appState.selectedActorId) {
            showRollingOverlay(msg.label || 'Бросок...');
        } else if (msg.type === 'roll_done' && msg.actorId === appState.selectedActorId) {
            hideRollingOverlay();
        } else if (msg.type === 'roll_result' && msg.actorId === appState.selectedActorId) {
            hideRollingOverlay();
            showRollResult(msg);
        } else if (msg.type === 'action_feedback' && msg.actorId === appState.selectedActorId) {
            showToast(msg.message, msg.level || 'info');
        }
    }
}

const bridge = new FoundrySyncBridge();
