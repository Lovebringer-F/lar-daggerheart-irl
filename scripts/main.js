// Module entry point: registers settings, menus, and Foundry hooks.

import {
    MODULE_ID,
    SETTING_WS_URL,
    SETTING_ENABLED,
    SETTING_ALLOWED_ACTORS,
    SETTING_AUTO_ROLL_RESOURCES,
    SETTING_ENABLE_JOYSTICK,
    SETTING_AUTO_CONVERT_GOLD,
    SETTING_ENABLE_MINDMAP,
    SETTING_MINDMAP_DISPLAY_USER,
    SETTING_HIDE_HUB_PROMPT,
    MINDMAP_MODULE_ID,
    GOLD_NORMALIZED_OPT,
    PATREON_URL,
    HUB_RELEASES_URL
} from './constants.js';
import {
    loc,
    readActorTotalCoins,
    buildGoldPatchForActor
} from './utils.js';
import {
    rangeOverlays,
    removeRangeOverlay,
    clearAllRangeOverlays,
    syncRangeOverlayPosition
} from './movement.js';
import { companionBridge } from './bridge.js';
import {
    CompanionQRMenu,
    AllowedCharactersMenu
} from './menus.js';
import {
    registerMindmapTableSocket,
    registerMindmapExternalFeedback,
    attachMindmapCloseCardHandlers
} from './mindmap-bridge.js';

function refreshMindmapUserChoices() {
    const setting = game.settings.settings.get(`${MODULE_ID}.${SETTING_MINDMAP_DISPLAY_USER}`);
    if (!setting) return;
    const choices = {
        '': loc('LAR_DH.Settings.MindmapDisplayUser.None')
    };
    const users = Array.from(game.users || []).sort((a, b) => {
        if (a.isGM !== b.isGM) return a.isGM ? 1 : -1;
        return String(a.name || '').localeCompare(String(b.name || ''));
    });
    for (const u of users) {
        choices[u.id] = u.isGM ? `${u.name} (GM)` : u.name;
    }
    setting.choices = choices;
}

Hooks.once('init', () => {
    game.settings.register(MODULE_ID, SETTING_ENABLED, {
        name: 'LAR_DH.Settings.Enabled.Name',
        hint: 'LAR_DH.Settings.Enabled.Hint',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true,
        onChange: () => companionBridge.connect()
    });

    game.settings.register(MODULE_ID, SETTING_WS_URL, {
        name: 'LAR_DH.Settings.WsUrl.Name',
        hint: 'LAR_DH.Settings.WsUrl.Hint',
        scope: 'world',
        config: true,
        type: String,
        default: 'ws://localhost:30001/dh-companion',
        onChange: () => companionBridge.connect()
    });

    game.settings.register(MODULE_ID, SETTING_AUTO_ROLL_RESOURCES, {
        name: 'LAR_DH.Settings.AutoRollResources.Name',
        hint: 'LAR_DH.Settings.AutoRollResources.Hint',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register(MODULE_ID, SETTING_AUTO_CONVERT_GOLD, {
        name: 'LAR_DH.Settings.AutoConvertGold.Name',
        hint: 'LAR_DH.Settings.AutoConvertGold.Hint',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register(MODULE_ID, SETTING_ENABLE_JOYSTICK, {
        name: 'LAR_DH.Settings.EnableJoystick.Name',
        hint: 'LAR_DH.Settings.EnableJoystick.Hint',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true,
        onChange: () => companionBridge.pushClientConfig()
    });

    game.settings.register(MODULE_ID, SETTING_ENABLE_MINDMAP, {
        name: 'LAR_DH.Settings.EnableMindmap.Name',
        hint: 'LAR_DH.Settings.EnableMindmap.Hint',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true,
        onChange: () => {
            companionBridge.pushClientConfig();
            companionBridge.pushMindmapState();
        }
    });

    game.settings.register(MODULE_ID, SETTING_MINDMAP_DISPLAY_USER, {
        name: 'LAR_DH.Settings.MindmapDisplayUser.Name',
        hint: 'LAR_DH.Settings.MindmapDisplayUser.Hint',
        scope: 'world',
        config: true,
        type: String,
        choices: { '': 'LAR_DH.Settings.MindmapDisplayUser.None' },
        default: ''
    });

    game.settings.register(MODULE_ID, SETTING_HIDE_HUB_PROMPT, {
        name: 'LAR_DH.Settings.HideHubPrompt.Name',
        hint: 'LAR_DH.Settings.HideHubPrompt.Hint',
        scope: 'client',
        config: true,
        type: Boolean,
        default: false
    });

    game.settings.register(MODULE_ID, SETTING_ALLOWED_ACTORS, {
        scope: 'world',
        config: false,
        type: Array,
        default: []
    });

    game.settings.registerMenu(MODULE_ID, 'allowedCharactersMenu', {
        name: 'LAR_DH.Settings.AllowedCharacters.Name',
        label: 'LAR_DH.Settings.AllowedCharacters.Label',
        hint: 'LAR_DH.Settings.AllowedCharacters.Hint',
        icon: 'fa-solid fa-users',
        type: AllowedCharactersMenu,
        restricted: true
    });

    game.settings.registerMenu(MODULE_ID, 'qrCodeMenu', {
        name: 'LAR_DH.Settings.QrCode.Name',
        label: 'LAR_DH.Settings.QrCode.Label',
        hint: 'LAR_DH.Settings.QrCode.Hint',
        icon: 'fa-solid fa-qrcode',
        type: CompanionQRMenu,
        restricted: true
    });
});

Hooks.once('ready', () => {
    refreshMindmapUserChoices();
    registerMindmapTableSocket();

    if (!game.user.isGM) return;
    registerMindmapExternalFeedback(companionBridge);
    companionBridge.connect({ promptOnFailure: true });
});

for (const hookName of ['createUser', 'updateUser', 'deleteUser']) {
    Hooks.on(hookName, () => refreshMindmapUserChoices());
}

Hooks.on('updateActor', async (actor, changes, options) => {
    if (!game.user?.isGM) return;
    if (actor.type !== 'character') return;

    if (
        changes?.system?.gold !== undefined &&
        !options?.[GOLD_NORMALIZED_OPT] &&
        game.settings.get(MODULE_ID, SETTING_AUTO_CONVERT_GOLD)
    ) {
        const total = readActorTotalCoins(actor);
        const { patch, split, keys, hasMulti } = buildGoldPatchForActor(actor, total);
        if (hasMulti) {
            const g = actor.system?.gold ?? {};
            const needsNormalize =
                (keys.coins    && Number(g[keys.coins] ?? 0)    !== split.coins) ||
                (keys.handfuls && Number(g[keys.handfuls] ?? 0) !== split.handfuls) ||
                (keys.bags     && Number(g[keys.bags] ?? 0)     !== split.bags) ||
                (keys.chests   && Number(g[keys.chests] ?? 0)   !== split.chests);

            if (needsNormalize) {
                try {
                    await actor.update(patch, { [GOLD_NORMALIZED_OPT]: true });
                    return;
                } catch (err) {
                    console.warn(`[${MODULE_ID}] Failed to auto-convert gold:`, err);
                }
            }
        }
    }

    companionBridge.pushActor(actor);
    if (changes?.flags?.[MINDMAP_MODULE_ID]?.personal_maps !== undefined) {
        companionBridge.pushMindmapState();
    }
});

for (const hookName of ['createItem', 'updateItem', 'deleteItem']) {
    Hooks.on(hookName, (item) => {
        if (!game.user?.isGM) return;
        if (item.parent?.documentName === 'Actor') {
            companionBridge.pushActor(item.parent);
        }
    });
}

for (const hookName of ['createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect']) {
    Hooks.on(hookName, (effect) => {
        if (!game.user?.isGM) return;
        if (effect.parent?.documentName === 'Actor') {
            companionBridge.pushActor(effect.parent);
        }
    });
}

Hooks.on('refreshToken', (token) => {
    if (!game.user?.isGM) return;
    syncRangeOverlayPosition(token);
});

Hooks.on('deleteToken', (tokenDoc) => {
    if (!game.user?.isGM) return;
    const actorId = tokenDoc?.actorId;
    if (actorId && rangeOverlays.has(actorId)) {
        removeRangeOverlay(actorId);
        companionBridge.send({ type: 'ranges_state', actorId, active: false });
    }
});

Hooks.on('canvasReady', () => {
    if (!game.user?.isGM) return;
    clearAllRangeOverlays();
    companionBridge.pushFullState();
});

Hooks.on('updateSetting', (setting) => {
    if (!game.user?.isGM) return;
    const fearKey = CONFIG?.DH?.SETTINGS?.gameSettings?.Resources?.Fear;
    if (setting.key === `${CONFIG.DH.id}.${fearKey}` || setting.key.includes('homebrew')) {
        companionBridge.pushFear();
    }
    if (setting.key.startsWith(`${MINDMAP_MODULE_ID}.`)) {
        companionBridge.pushMindmapState();
    }
});

Hooks.on('renderChatMessageHTML', (message, html) => attachMindmapCloseCardHandlers(message, html));
Hooks.on('renderChatMessage', (message, html) => attachMindmapCloseCardHandlers(message, html));

Hooks.on('renderSettingsConfig', (_app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;

    const section = root.querySelector(`section[data-tab="${MODULE_ID}"], section[data-category="${MODULE_ID}"], [data-category-id="${MODULE_ID}"]`);
    if (!section || section.querySelector('.lar-patreon-banner')) return;

    const banner = document.createElement('div');
    banner.className = 'lar-patreon-banner';
    banner.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;margin:0 0 12px;border:1px solid rgba(212,168,79,0.45);border-radius:6px;background:rgba(20,22,30,0.65);';
    banner.innerHTML = `
        <div style="min-width:0;">
            <div style="font-weight:bold;color:#f0c050;font-size:13px;">${foundry.utils.escapeHTML(loc('LAR_DH.Patreon.Title'))}</div>
            <div style="font-size:11.5px;opacity:0.85;margin-top:2px;">${foundry.utils.escapeHTML(loc('LAR_DH.Patreon.Desc'))}</div>
        </div>
        <a href="${PATREON_URL}" target="_blank" rel="noopener noreferrer" style="flex-shrink:0;display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:5px;background:#d4a84f;color:#14151b;font-weight:bold;font-size:12px;text-decoration:none;">
            <i class="fa-brands fa-patreon"></i> ${foundry.utils.escapeHTML(loc('LAR_DH.Patreon.Btn'))}
        </a>
    `;

    const hubBar = document.createElement('div');
    hubBar.className = 'lar-hub-status-bar';
    hubBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;margin:0 0 12px;border:1px solid rgba(255,255,255,0.14);border-radius:6px;background:rgba(16,18,26,0.65);flex-wrap:wrap;';

    const renderHubBar = () => {
        const connected = companionBridge.isConnected();
        const ver = companionBridge.hubVersion;
        const statusText = connected
            ? (ver ? loc('LAR_DH.Hub.Status.ConnectedWithVer', { version: ver }) : loc('LAR_DH.Hub.Status.Connected'))
            : loc('LAR_DH.Hub.Status.Disconnected');
        const dotColor = connected ? '#4ade80' : '#f87171';

        hubBar.style.borderColor = connected ? 'rgba(74,222,128,0.4)' : 'rgba(248,113,113,0.45)';
        hubBar.innerHTML = `
            <div style="display:flex;align-items:center;gap:8px;min-width:0;font-size:12px;font-weight:bold;color:${dotColor};">
                <span style="width:8px;height:8px;border-radius:50%;background:${dotColor};display:inline-block;flex-shrink:0;"></span>
                <span>${foundry.utils.escapeHTML(statusText)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                ${connected ? '' : `<button type="button" class="lar-hub-retry-btn" style="padding:4px 9px;font-size:11.5px;cursor:pointer;line-height:1.3;"><i class="fa-solid fa-rotate"></i> ${foundry.utils.escapeHTML(loc('LAR_DH.Hub.Status.RetryBtn'))}</button>`}
                <a href="${HUB_RELEASES_URL}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:5px;border:1px solid rgba(212,168,79,0.5);background:rgba(212,168,79,0.14);color:#f3e6c4;font-weight:bold;font-size:11.5px;text-decoration:none;">
                    <i class="fa-solid fa-download"></i> ${foundry.utils.escapeHTML(loc('LAR_DH.Hub.Status.DownloadBtn'))}
                </a>
            </div>
        `;

        const retryBtn = hubBar.querySelector('.lar-hub-retry-btn');
        if (retryBtn) {
            retryBtn.addEventListener('click', () => companionBridge.connect());
        }
    };

    renderHubBar();
    let unsub = null;
    unsub = companionBridge.onStatusChange(() => {
        if (!hubBar.isConnected) {
            unsub?.();
            return;
        }
        renderHubBar();
    });

    const heading = section.querySelector('h2, h3, .module-header');
    if (heading) {
        heading.insertAdjacentElement('afterend', banner);
        banner.insertAdjacentElement('afterend', hubBar);
    } else {
        section.prepend(hubBar);
        section.prepend(banner);
    }
});
