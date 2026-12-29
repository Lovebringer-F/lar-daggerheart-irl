// GM-side WebSocket bridge to the local relay server.

import {
    MODULE_ID,
    SETTING_WS_URL,
    SETTING_ENABLED,
    SETTING_ALLOWED_ACTORS,
    SETTING_ENABLE_JOYSTICK,
    SETTING_HIDE_HUB_PROMPT,
    GOLD_NORMALIZED_OPT,
    HUB_RELEASES_URL,
    MIN_HUB_VERSION
} from './constants.js';
import {
    loc,
    plainTextToHtml,
    buildGoldPatchForActor,
    getFearState
} from './utils.js';
import { serializeCharacter } from './serializer.js';
import {
    executeDualityRoll,
    executeDamageRoll,
    executeItemAction,
    executeCustomRoll,
    executeDeathMove
} from './rolls.js';
import {
    toggleRangeRingsForActor,
    moveActorToken,
    resetActorMovement
} from './movement.js';
import {
    toggleEquipActorItem,
    dropActorItem,
    sellActorItem
} from './inventory.js';
import {
    handleSpecialResourceSet,
    handlePrayerDieRoll,
    handlePrayerDieSet,
    handlePrayerDiceReset
} from './special-resources.js';
import {
    isMindmapAvailable,
    buildMindmapStatePayload,
    handleMindmapMessage
} from './mindmap-bridge.js';

function compareVersions(a, b) {
    const parse = (v) => String(v || '0').trim().replace(/^v/i, '').split('-')[0].split('.').map(n => Number.parseInt(n, 10) || 0);
    const pa = parse(a);
    const pb = parse(b);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
        const va = pa[i] || 0;
        const vb = pb[i] || 0;
        if (va !== vb) return va < vb ? -1 : 1;
    }
    return 0;
}

export class DaggerheartCompanionBridge {
    constructor() {
        this.ws = null;
        this.reconnectTimer = null;
        this.serverUrls = [];
        this.hubName = 'LAR Hub';
        this.hubVersion = null;
        this.connectedOnce = false;
        this._missingPromptTimer = null;
        this._missingPromptShown = false;
        this._outdatedNotified = false;
        this._statusListeners = new Set();
    }

    isConnected() {
        return this.ws?.readyState === WebSocket.OPEN;
    }

    onStatusChange(listener) {
        if (typeof listener !== 'function') return () => {};
        this._statusListeners.add(listener);
        return () => this._statusListeners.delete(listener);
    }

    notifyStatusChange() {
        for (const fn of Array.from(this._statusListeners)) {
            try {
                fn();
            } catch (err) {
                console.warn(`[${MODULE_ID}] Status listener error:`, err);
            }
        }
    }

    collectInstalledModules() {
        const list = [];
        if (!game.modules) return list;
        for (const mod of game.modules.values()) {
            if (!mod?.id) continue;
            list.push({
                id: String(mod.id),
                version: String(mod.version || ''),
                active: Boolean(mod.active),
                title: String(mod.title || mod.id)
            });
        }
        return list;
    }

    getAllowedSet() {
        const list = game.settings.get(MODULE_ID, SETTING_ALLOWED_ACTORS);
        return new Set(Array.isArray(list) ? list : []);
    }

    connect(options = {}) {
        if (!game.user?.isGM) return;
        if (!game.settings.get(MODULE_ID, SETTING_ENABLED)) {
            this.disconnect();
            this.notifyStatusChange();
            return;
        }

        this.disconnect();
        if (options?.promptOnFailure) {
            this.scheduleMissingHubPrompt();
        }

        const baseUrl = String(game.settings.get(MODULE_ID, SETTING_WS_URL) || 'ws://localhost:30001/dh-companion').trim();
        const sep = baseUrl.includes('?') ? '&' : '?';
        const url = `${baseUrl}${sep}role=foundry`;

        try {
            this.ws = new WebSocket(url);

            this.ws.onopen = () => {
                clearTimeout(this._missingPromptTimer);
                this._missingPromptTimer = null;
                this.connectedOnce = true;

                console.log(`[${MODULE_ID}] Connected to LAR Hub: ${baseUrl}`);
                ui.notifications?.info(loc('LAR_DH.Notify.BridgeConnected'));
                this.send({
                    type: 'foundry_info',
                    origin: window.location.origin,
                    moduleVersion: String(game.modules.get(MODULE_ID)?.version || '2.5.0'),
                    installedModules: this.collectInstalledModules()
                });
                this.pushFullState();
                this.notifyStatusChange();
            };

            this.ws.onmessage = async (event) => {
                try {
                    const msg = JSON.parse(event.data);
                    await this.handlePlayerMessage(msg);
                } catch (err) {
                    console.error(`[${MODULE_ID}] Failed to process player message:`, err);
                }
            };

            this.ws.onclose = () => {
                this.hubVersion = null;
                this.notifyStatusChange();
                if (game.settings.get(MODULE_ID, SETTING_ENABLED)) {
                    this.reconnectTimer = setTimeout(() => this.connect(), 4000);
                }
            };

            this.ws.onerror = (err) => {
                console.warn(`[${MODULE_ID}] WebSocket bridge error:`, err);
            };
        } catch (err) {
            console.error(`[${MODULE_ID}] Invalid bridge URL:`, err);
        }
    }

    disconnect() {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
        if (this.ws) {
            this.ws.onclose = null;
            this.ws.close();
            this.ws = null;
        }
        this.hubVersion = null;
    }

    scheduleMissingHubPrompt() {
        clearTimeout(this._missingPromptTimer);
        if (this._missingPromptShown || this.connectedOnce) return;
        try {
            if (game.settings.get(MODULE_ID, SETTING_HIDE_HUB_PROMPT)) return;
        } catch (_) {}

        this._missingPromptTimer = setTimeout(() => {
            this._missingPromptTimer = null;
            if (this.isConnected() || this.connectedOnce) return;
            if (!game.settings.get(MODULE_ID, SETTING_ENABLED)) return;
            if (game.settings.get(MODULE_ID, SETTING_HIDE_HUB_PROMPT)) return;
            this._missingPromptShown = true;
            this.showMissingHubDialog();
        }, 4500);
    }

    async showMissingHubDialog() {
        const DialogV2 = foundry.applications?.api?.DialogV2;
        if (!DialogV2) {
            ui.notifications?.warn(loc('LAR_DH.Hub.Dialog.FallbackWarn'));
            return;
        }

        const persistHideChoice = async (button, dialog) => {
            const cb = dialog?.element?.querySelector?.('[name="hidePrompt"]')
                ?? button?.form?.querySelector?.('[name="hidePrompt"]');
            if (cb?.checked) {
                try {
                    await game.settings.set(MODULE_ID, SETTING_HIDE_HUB_PROMPT, true);
                } catch (_) {}
            }
        };

        const content = `
            <div style="font-size:13px;line-height:1.5;margin-bottom:10px;">
                <p style="margin:0 0 8px;">${loc('LAR_DH.Hub.Dialog.Desc')}</p>
                <p style="margin:0 0 10px;opacity:0.8;font-size:12px;">${foundry.utils.escapeHTML(loc('LAR_DH.Hub.Dialog.Hint'))}</p>
                <label style="display:flex;align-items:center;gap:8px;font-size:12px;opacity:0.9;cursor:pointer;">
                    <input type="checkbox" name="hidePrompt" />
                    <span>${foundry.utils.escapeHTML(loc('LAR_DH.Hub.Dialog.DontShowAgain'))}</span>
                </label>
            </div>
        `;

        try {
            await DialogV2.wait({
                window: {
                    title: loc('LAR_DH.Hub.Dialog.Title'),
                    icon: 'fa-solid fa-server'
                },
                position: { width: 440 },
                content,
                rejectClose: false,
                buttons: [
                    {
                        action: 'download',
                        label: loc('LAR_DH.Hub.Dialog.DownloadBtn'),
                        icon: 'fa-solid fa-download',
                        callback: async (_event, button, dialog) => {
                            await persistHideChoice(button, dialog);
                            window.open(HUB_RELEASES_URL, '_blank', 'noopener,noreferrer');
                        }
                    },
                    {
                        action: 'retry',
                        label: loc('LAR_DH.Hub.Dialog.RetryBtn'),
                        icon: 'fa-solid fa-rotate',
                        callback: async (_event, button, dialog) => {
                            await persistHideChoice(button, dialog);
                            this.connect();
                        }
                    },
                    {
                        action: 'close',
                        label: loc('LAR_DH.Hub.Dialog.CloseBtn'),
                        icon: 'fa-solid fa-xmark',
                        default: true,
                        callback: async (_event, button, dialog) => {
                            await persistHideChoice(button, dialog);
                        }
                    }
                ]
            });
        } catch (err) {
            console.warn(`[${MODULE_ID}] Failed to open LAR Hub dialog:`, err);
        }
    }

    send(payload) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(payload));
        }
    }

    pushFullState() {
        const allowed = this.getAllowedSet();
        const characters = game.actors
            .filter(a => a.type === 'character')
            .map(a => serializeCharacter(a, allowed));

        const { gmFear, gmFearMax } = getFearState();
        this.send({
            type: 'full_state',
            foundryOrigin: window.location.origin,
            gmFear,
            gmFearMax,
            clientConfig: {
                joystickEnabled: Boolean(game.settings.get(MODULE_ID, SETTING_ENABLE_JOYSTICK)),
                mindmapEnabled: isMindmapAvailable()
            },
            actors: characters
        });
        this.pushMindmapState();
    }

    pushClientConfig() {
        this.send({
            type: 'client_config',
            clientConfig: {
                joystickEnabled: Boolean(game.settings.get(MODULE_ID, SETTING_ENABLE_JOYSTICK)),
                mindmapEnabled: isMindmapAvailable()
            }
        });
    }

    pushMindmapState() {
        const allowed = this.getAllowedSet();
        this.send(buildMindmapStatePayload(allowed));
    }

    pushActor(actor) {
        if (!actor || actor.type !== 'character') return;
        const allowed = this.getAllowedSet();
        this.send({
            type: 'actor_sync',
            actor: serializeCharacter(actor, allowed)
        });
    }

    pushFear() {
        const { gmFear, gmFearMax } = getFearState();
        this.send({ type: 'fear_sync', gmFear, gmFearMax });
    }

    async handlePlayerMessage(msg) {
        if (!msg) return;

        if (msg.type === 'server_info') {
            if (Array.isArray(msg.urls)) {
                this.serverUrls = msg.urls;
            }
            if (typeof msg.hubName === 'string' && msg.hubName.trim()) {
                this.hubName = msg.hubName.trim();
            }
            if (typeof msg.hubVersion === 'string' && msg.hubVersion.trim()) {
                this.hubVersion = msg.hubVersion.trim();
                if (!this._outdatedNotified && compareVersions(this.hubVersion, MIN_HUB_VERSION) < 0) {
                    this._outdatedNotified = true;
                    ui.notifications?.warn(loc('LAR_DH.Hub.Status.OutdatedWarn', {
                        current: this.hubVersion,
                        required: MIN_HUB_VERSION
                    }));
                }
            }
            this.notifyStatusChange();
            return;
        }

        if (typeof msg.type === 'string' && msg.type.startsWith('mindmap_')) {
            await handleMindmapMessage(this, msg);
            return;
        }

        if (!msg.actorId) return;
        const allowed = this.getAllowedSet();
        if (!allowed.has(msg.actorId)) return;

        const actor = game.actors.get(msg.actorId);
        if (!actor || actor.type !== 'character') return;

        if (msg.type === 'set_gold' && typeof msg.totalCoins === 'number') {
            const { patch } = buildGoldPatchForActor(actor, msg.totalCoins);
            await actor.update(patch, { [GOLD_NORMALIZED_OPT]: true });
        } else if (msg.type === 'update_actor' && msg.patch && typeof msg.patch === 'object') {
            const safePatch = {};
            const allowedKeys = [
                'system.resources.hitPoints.value',
                'system.resources.stress.value',
                'system.resources.hope.value',
                'system.biography.connections'
            ];
            for (const key of allowedKeys) {
                if (Object.prototype.hasOwnProperty.call(msg.patch, key)) {
                    safePatch[key] = key === 'system.biography.connections'
                        ? plainTextToHtml(msg.patch[key])
                        : msg.patch[key];
                }
            }
            if (Object.prototype.hasOwnProperty.call(msg.patch, 'system.gold.coins')) {
                const { patch: goldPatch } = buildGoldPatchForActor(actor, msg.patch['system.gold.coins']);
                Object.assign(safePatch, goldPatch);
            }
            if (Object.keys(safePatch).length > 0) {
                await actor.update(safePatch, { [GOLD_NORMALIZED_OPT]: true });
            }
        } else if (msg.type === 'armor_delta' && typeof msg.delta === 'number') {
            await actor.system.updateArmorValue({ value: msg.delta });
        } else if (msg.type === 'item_qty' && msg.itemId) {
            const item = actor.items.get(msg.itemId);
            if (!item) return;
            if (msg.qty <= 0) {
                await item.delete();
            } else {
                await item.update({ 'system.quantity': Number(msg.qty) });
            }
        } else if (msg.type === 'item_add' && msg.item?.name) {
            const itemType = (msg.item.type === 'Расходник' || msg.item.type === 'Consumable' || msg.item.type === 'consumable') ? 'consumable' : 'loot';
            await actor.createEmbeddedDocuments('Item', [{
                name: String(msg.item.name),
                type: itemType,
                system: {
                    quantity: Math.max(1, Number(msg.item.qty ?? 1)),
                    description: String(msg.item.description ?? '')
                }
            }]);
        } else if (msg.type === 'toggle_equip_item' && msg.itemId) {
            await toggleEquipActorItem(this, actor, msg.itemId);
        } else if (msg.type === 'item_drop' && msg.itemId) {
            await dropActorItem(this, actor, msg.itemId);
        } else if (msg.type === 'item_sell' && msg.itemId) {
            await sellActorItem(this, actor, msg.itemId, msg.priceCoins);
        } else if (msg.type === 'domain_card_vault' && msg.cardId) {
            const card = actor.items.get(msg.cardId);
            if (!card || card.type !== 'domainCard') return;
            const toVault = Boolean(msg.toVault);

            if (toVault) {
                await card.update({ 'system.inVault': true });
                this.send({
                    type: 'action_feedback',
                    actorId: actor.id,
                    level: 'info',
                    message: loc('LAR_DH.Feedback.CardToVault', { name: card.name })
                });
            } else {
                const slot = actor.system.loadoutSlot;
                const available = slot ? Boolean(slot.available) : true;
                if (!available && !card.system.loadoutIgnore) {
                    this.send({
                        type: 'action_feedback',
                        actorId: actor.id,
                        level: 'error',
                        message: loc('LAR_DH.Feedback.NoLoadoutSlots')
                    });
                    return;
                }

                const recallCost = Number(card.system.recallCost ?? 0);
                let feedback = loc('LAR_DH.Feedback.CardToLoadout', { name: card.name });
                let level = 'success';

                if (msg.payRecallCost && recallCost > 0) {
                    const curStress = Number(actor.system.resources?.stress?.value ?? 0);
                    const maxStress = Number(actor.system.resources?.stress?.max ?? 6);
                    const nextStress = Math.min(maxStress, curStress + recallCost);
                    const overflow = (curStress + recallCost) - maxStress;
                    await actor.update({ 'system.resources.stress.value': nextStress });
                    feedback = overflow > 0
                        ? loc('LAR_DH.Feedback.CardRecalledOverflow', { name: card.name, overflow })
                        : loc('LAR_DH.Feedback.CardRecalled', { name: card.name, cost: recallCost });
                    level = overflow > 0 ? 'info' : 'success';
                }

                await card.update({ 'system.inVault': false });
                this.send({
                    type: 'action_feedback',
                    actorId: actor.id,
                    level,
                    message: feedback
                });
            }
        } else if (msg.type === 'domain_card_resource' && msg.cardId) {
            const card = actor.items.get(msg.cardId);
            if (!card || card.type !== 'domainCard' || !card.system.resource) return;
            const max = Number(card.system.resource.max ?? 0);
            const nextVal = Math.max(0, max > 0 ? Math.min(max, Number(msg.value ?? 0)) : Number(msg.value ?? 0));
            await card.update({ 'system.resource.value': nextVal });
        } else if (msg.type === 'domain_card_to_chat' && msg.cardId) {
            const card = actor.items.get(msg.cardId);
            if (!card || card.type !== 'domainCard') return;
            let content = '';
            try {
                const enriched = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
                    `@Embed[${card.uuid}]`,
                    { relativeTo: actor }
                );
                if (enriched && !enriched.includes('@Embed[')) content = enriched;
            } catch (_) {}

            if (!content) {
                content = `
                    <div style="border:1px solid rgba(212,168,79,0.5);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;">
                        <strong style="color:#f3e6c4;">${foundry.utils.escapeHTML(card.name)}</strong>
                        <div style="font-size:11px;opacity:0.8;margin:2px 0 6px;">${foundry.utils.escapeHTML(card.system.domainLabel ?? '')} • Ур. ${card.system.level ?? 1} • Отзыв: ${card.system.recallCost ?? 0}</div>
                        <div style="font-size:12px;">${card.system.description ?? ''}</div>
                    </div>
                `;
            }

            await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor }),
                content
            });
            this.send({
                type: 'action_feedback',
                actorId: actor.id,
                level: 'success',
                message: loc('LAR_DH.Feedback.CardToChat', { name: card.name })
            });
        } else if (msg.type === 'roll_duality') {
            await executeDualityRoll(this, actor, msg);
        } else if (msg.type === 'roll_damage') {
            await executeDamageRoll(this, actor, msg);
        } else if (msg.type === 'roll_custom') {
            await executeCustomRoll(this, actor, msg);
        } else if (msg.type === 'move_token') {
            await moveActorToken(this, actor, msg.dx, msg.dy);
        } else if (msg.type === 'reset_movement') {
            await resetActorMovement(this, actor);
        } else if (msg.type === 'toggle_ranges') {
            toggleRangeRingsForActor(this, actor, msg.active);
        } else if (msg.type === 'toggle_condition' && msg.conditionId) {
            const allowedConditions = ['vulnerable', 'hidden', 'restrained'];
            if (!allowedConditions.includes(msg.conditionId)) return;
            try {
                await actor.toggleStatusEffect(msg.conditionId);
            } catch (err) {
                console.warn(`[${MODULE_ID}] Failed to toggle status effect:`, err);
            }
        } else if (msg.type === 'feature_resource' && msg.featureId) {
            const feat = actor.items.get(msg.featureId);
            if (!feat || feat.type !== 'feature' || !feat.system?.resource) return;
            const max = Number(feat.system.resource.max ?? 0);
            const nextVal = Math.max(0, max > 0 ? Math.min(max, Number(msg.value ?? 0)) : Number(msg.value ?? 0));
            await feat.update({ 'system.resource.value': nextVal });
        } else if (msg.type === 'feature_to_chat' && msg.featureId) {
            const feat = actor.items.get(msg.featureId);
            if (!feat || feat.type !== 'feature') return;
            await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor }),
                content: `
                    <div style="border:1px solid rgba(212,168,79,0.45);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;">
                        <strong style="color:#f3e6c4;">${foundry.utils.escapeHTML(feat.name)}</strong>
                        <div style="font-size:12px;margin-top:4px;">${feat.system?.description ?? ''}</div>
                    </div>
                `
            });
            this.send({
                type: 'action_feedback',
                actorId: actor.id,
                level: 'success',
                message: loc('LAR_DH.Feedback.FeatureToChat', { name: feat.name })
            });
        } else if (msg.type === 'item_action_use') {
            await executeItemAction(this, actor, msg);
        } else if (msg.type === 'death_move') {
            await executeDeathMove(this, actor, msg);
        } else if (msg.type === 'special_resource_set') {
            await handleSpecialResourceSet(this, actor, msg);
        } else if (msg.type === 'prayer_die_roll') {
            await handlePrayerDieRoll(this, actor, msg);
        } else if (msg.type === 'prayer_die_set') {
            await handlePrayerDieSet(this, actor, msg);
        } else if (msg.type === 'prayer_dice_reset') {
            await handlePrayerDiceReset(this, actor);
        }
    }
}

export const companionBridge = new DaggerheartCompanionBridge();
