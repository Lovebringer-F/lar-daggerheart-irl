// GM configuration menus (QR code and allowed characters).

import {
    MODULE_ID,
    SETTING_ALLOWED_ACTORS,
    FLAG_MOVE_LIMIT,
    FLAG_MOVES_REMAINING,
    DEFAULT_MOVE_LIMIT,
    HUB_RELEASES_URL
} from './constants.js';
import {
    loc,
    getActorMoveLimit,
    getActorMovesRemaining
} from './utils.js';
import { companionBridge } from './bridge.js';

const { ApplicationV2 } = foundry.applications.api;

export class CompanionQRMenu extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: 'lar-daggerheart-irl-qr-menu',
        tag: 'div',
        window: {
            title: 'LAR_DH.Menu.QR.Title',
            resizable: false
        },
        position: { width: 380, height: 'auto' }
    };

    async _renderHTML() {
        const urls = companionBridge.serverUrls.length
            ? companionBridge.serverUrls
            : [`http://${window.location.hostname}:30001`];

        const isConnected = companionBridge.isConnected();
        const hubVer = companionBridge.hubVersion;
        const initialUrl = urls[0];
        const buildQrSrc = (u) => `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent(u)}`;

        const wrapper = document.createElement('div');
        wrapper.style.padding = '14px';
        wrapper.style.textAlign = 'center';

        const connectedLabel = hubVer
            ? loc('LAR_DH.Menu.QR.ConnectedWithVer', { version: hubVer })
            : loc('LAR_DH.Menu.QR.Connected');

        const statusHtml = isConnected
            ? `<div style="color:#4ade80;font-size:12px;margin-bottom:10px;font-weight:bold;">${foundry.utils.escapeHTML(connectedLabel)}</div>`
            : `<div style="margin-bottom:12px;padding:10px;border:1px solid rgba(248,113,113,0.45);border-radius:8px;background:rgba(248,113,113,0.08);">
                    <div style="color:#f87171;font-size:12px;font-weight:bold;margin-bottom:8px;">${foundry.utils.escapeHTML(loc('LAR_DH.Menu.QR.Disconnected'))}</div>
                    <div style="display:flex;gap:6px;justify-content:center;">
                        <a href="${HUB_RELEASES_URL}" target="_blank" rel="noopener noreferrer" style="flex:1;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:6px 8px;border-radius:5px;background:#d4a84f;color:#14151b;font-weight:bold;font-size:11.5px;text-decoration:none;">
                            <i class="fa-solid fa-download"></i> ${foundry.utils.escapeHTML(loc('LAR_DH.Hub.Status.DownloadBtn'))}
                        </a>
                        <button type="button" class="lar-qr-retry" style="flex:1;padding:6px 8px;font-size:11.5px;cursor:pointer;">
                            <i class="fa-solid fa-rotate"></i> ${foundry.utils.escapeHTML(loc('LAR_DH.Hub.Status.RetryBtn'))}
                        </button>
                    </div>
               </div>`;

        const selectorHtml = urls.length > 1
            ? `<div style="margin-bottom:10px;text-align:left;">
                    <label style="display:block;font-size:11px;opacity:0.8;margin-bottom:4px;">${foundry.utils.escapeHTML(loc('LAR_DH.Menu.QR.NetworkLabel'))}</label>
                    <select class="lar-qr-select" style="width:100%;padding:5px;">
                        ${urls.map(u => `<option value="${foundry.utils.escapeHTML(u)}">${foundry.utils.escapeHTML(u)}</option>`).join('')}
                    </select>
               </div>`
            : '';

        wrapper.innerHTML = `
            ${statusHtml}
            ${selectorHtml}
            <div style="display:inline-block;padding:10px;background:#ffffff;border-radius:12px;margin-bottom:10px;">
                <img class="lar-qr-img" src="${buildQrSrc(initialUrl)}" alt="QR" width="220" height="220" style="display:block;" />
            </div>
            <div style="margin-bottom:10px;">
                <input class="lar-qr-url" type="text" readonly value="${foundry.utils.escapeHTML(initialUrl)}" style="width:100%;text-align:center;font-weight:bold;padding:6px;" />
            </div>
            <button type="button" class="lar-qr-copy" style="width:100%;padding:8px;cursor:pointer;">
                <i class="fa-solid fa-copy"></i> ${foundry.utils.escapeHTML(loc('LAR_DH.Menu.QR.CopyBtn'))}
            </button>
        `;

        const selectEl = wrapper.querySelector('.lar-qr-select');
        const imgEl = wrapper.querySelector('.lar-qr-img');
        const inputEl = wrapper.querySelector('.lar-qr-url');
        const copyBtn = wrapper.querySelector('.lar-qr-copy');
        const retryBtn = wrapper.querySelector('.lar-qr-retry');

        if (selectEl) {
            selectEl.addEventListener('change', (e) => {
                const nextUrl = e.target.value;
                inputEl.value = nextUrl;
                imgEl.src = buildQrSrc(nextUrl);
            });
        }

        if (retryBtn) {
            retryBtn.addEventListener('click', () => {
                companionBridge.connect();
            });
        }

        copyBtn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(inputEl.value);
                ui.notifications?.info(loc('LAR_DH.Menu.QR.Copied'));
            } catch (_) {
                inputEl.select();
                ui.notifications?.info(loc('LAR_DH.Menu.QR.CopyManual'));
            }
        });

        return wrapper;
    }

    _replaceHTML(result, content) {
        content.replaceChildren(result);
    }

    _onRender(context, options) {
        super._onRender?.(context, options);
        if (!this._unsubHubStatus) {
            this._unsubHubStatus = companionBridge.onStatusChange(() => {
                if (this.rendered) this.render({ force: true });
            });
        }
    }

    _onClose(options) {
        super._onClose?.(options);
        if (this._unsubHubStatus) {
            this._unsubHubStatus();
            this._unsubHubStatus = null;
        }
    }
}

export class AllowedCharactersMenu extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: 'lar-daggerheart-irl-allowed-characters',
        tag: 'form',
        window: {
            title: 'LAR_DH.Menu.Characters.Title',
            resizable: true
        },
        position: { width: 500, height: 'auto' },
        form: {
            handler: AllowedCharactersMenu.onSubmit,
            closeOnSubmit: true
        }
    };

    async _renderHTML() {
        const allowed = new Set(game.settings.get(MODULE_ID, SETTING_ALLOWED_ACTORS) || []);
        const characters = game.actors.filter(a => a.type === 'character');

        const rows = characters.length
            ? characters.map(a => {
                const limit = getActorMoveLimit(a);
                const remaining = getActorMovesRemaining(a);
                return `
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid rgba(255,255,255,0.12);border-radius:6px;margin-bottom:6px;">
                        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;flex:1;min-width:0;">
                            <input type="checkbox" name="actorIds" value="${a.id}" ${allowed.has(a.id) ? 'checked' : ''} />
                            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                <strong>${foundry.utils.escapeHTML(a.name)}</strong>
                                <small style="opacity:0.7">(${foundry.utils.escapeHTML(a.system.class?.value?.name ?? loc('LAR_DH.Menu.Characters.NoClass'))})</small>
                            </span>
                        </label>
                        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                            <input
                                type="number"
                                class="lar-move-limit-input"
                                data-actor-id="${a.id}"
                                min="1"
                                max="50"
                                step="1"
                                value="${limit}"
                                title="${foundry.utils.escapeHTML(loc('LAR_DH.Menu.Characters.LimitTitle', { remaining }))}"
                                style="width:54px;text-align:center;padding:3px;"
                            />
                            <small class="lar-move-feet-label" data-actor-id="${a.id}" style="opacity:0.75;min-width:62px;">${foundry.utils.escapeHTML(loc('LAR_DH.Menu.Characters.Feet', { feet: limit * 5 }))}</small>
                        </div>
                    </div>
                `;
            }).join('')
            : `<p style="opacity:0.7;text-align:center;padding:12px;">${foundry.utils.escapeHTML(loc('LAR_DH.Menu.Characters.Empty'))}</p>`;

        const wrapper = document.createElement('div');
        wrapper.style.padding = '12px';
        wrapper.innerHTML = `
            <p style="font-size:12px;opacity:0.85;margin:0 0 10px;line-height:1.4;">
                ${loc('LAR_DH.Menu.Characters.Desc')}<br />
                <span style="opacity:0.75;">${foundry.utils.escapeHTML(loc('LAR_DH.Menu.Characters.DescHint'))}</span>
            </p>
            <div style="max-height:340px;overflow-y:auto;margin-bottom:12px;">${rows}</div>
            <button type="submit" style="width:100%;padding:8px;cursor:pointer;">
                <i class="fa-solid fa-save"></i> ${foundry.utils.escapeHTML(loc('LAR_DH.Menu.Characters.SaveBtn'))}
            </button>
        `;

        wrapper.querySelectorAll('.lar-move-limit-input').forEach(inp => {
            inp.addEventListener('input', (e) => {
                const actorId = e.target.dataset.actorId;
                const val = Math.max(1, Math.min(50, Number.parseInt(e.target.value, 10) || DEFAULT_MOVE_LIMIT));
                const lbl = wrapper.querySelector(`.lar-move-feet-label[data-actor-id="${actorId}"]`);
                if (lbl) lbl.textContent = loc('LAR_DH.Menu.Characters.Feet', { feet: val * 5 });
            });
        });

        return wrapper;
    }

    _replaceHTML(result, content) {
        content.replaceChildren(result);
    }

    static async onSubmit(_event, form) {
        const checked = Array.from(form.querySelectorAll('input[name="actorIds"]:checked')).map(el => el.value);
        await game.settings.set(MODULE_ID, SETTING_ALLOWED_ACTORS, checked);

        const limitInputs = Array.from(form.querySelectorAll('.lar-move-limit-input'));
        for (const inp of limitInputs) {
            const actorId = inp.dataset.actorId;
            const actor = game.actors.get(actorId);
            if (!actor) continue;
            const newLimit = Math.max(1, Math.min(50, Number.parseInt(inp.value, 10) || DEFAULT_MOVE_LIMIT));
            const oldLimit = getActorMoveLimit(actor);
            const curRemaining = getActorMovesRemaining(actor);
            if (newLimit !== oldLimit) {
                await actor.setFlag(MODULE_ID, FLAG_MOVE_LIMIT, newLimit);
                await actor.setFlag(MODULE_ID, FLAG_MOVES_REMAINING, newLimit);
            } else if (curRemaining > newLimit) {
                await actor.setFlag(MODULE_ID, FLAG_MOVES_REMAINING, newLimit);
            }
        }

        companionBridge.pushFullState();
        ui.notifications?.info(loc('LAR_DH.Menu.Characters.Saved', { count: checked.length }));
    }
}
