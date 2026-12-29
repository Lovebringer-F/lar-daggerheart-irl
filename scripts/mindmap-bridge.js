// Integration bridge between LAR - Daggerheart IRL and LAR - MindMap (simple-mindmap).

import {
    MODULE_ID,
    SOCKET_NAME,
    MINDMAP_MODULE_ID,
    SETTING_ENABLE_MINDMAP,
    SETTING_MINDMAP_DISPLAY_USER
} from './constants.js';
import {
    loc,
    resolveAssetUrl
} from './utils.js';

let activeTableMapId = null;

export function getMindmapApi() {
    const mod = game.modules?.get(MINDMAP_MODULE_ID);
    if (!mod?.active) return null;
    return mod.api || null;
}

export function isMindmapAvailable() {
    if (!game.settings.get(MODULE_ID, SETTING_ENABLE_MINDMAP)) return false;
    return Boolean(getMindmapApi());
}

function getTargetDisplayUser() {
    const userId = String(game.settings.get(MODULE_ID, SETTING_MINDMAP_DISPLAY_USER) || '').trim();
    if (!userId) return null;
    return game.users?.get(userId) || null;
}

function rewriteMapAssetsForWeb(mapObj) {
    if (!mapObj) return null;
    const copy = foundry.utils.deepClone(mapObj);
    if (Array.isArray(copy.nodes)) {
        for (const n of copy.nodes) {
            if (n.img) n.img = resolveAssetUrl(n.img);
        }
    }
    if (Array.isArray(copy.groups)) {
        for (const g of copy.groups) {
            if (g.bgImage) g.bgImage = resolveAssetUrl(g.bgImage);
        }
    }
    return copy;
}

export function buildMindmapStatePayload(allowedSet) {
    const api = getMindmapApi();
    const enabled = isMindmapAvailable();
    if (!enabled || !api) {
        return {
            type: 'mindmap_state',
            enabled: false,
            allowPlayerEdit: false,
            requireApproval: true,
            allowPersonalMaps: false,
            sharedMaps: [],
            personalMapsByActor: {}
        };
    }

    const allowPlayerEdit = Boolean(game.settings.get(MINDMAP_MODULE_ID, 'allowPlayerEdit'));
    const requireApproval = Boolean(game.settings.get(MINDMAP_MODULE_ID, 'requireGmApproval'));
    const allowPersonalMaps = Boolean(game.settings.get(MINDMAP_MODULE_ID, 'allowPersonalMaps'));

    const allShared = api.data.getMaps();
    const visibleSharedEntries = Object.entries(allShared).filter(([_id, m]) => m && !m.hidden);
    const visibleSharedIds = new Set(visibleSharedEntries.map(([id]) => id));

    const sharedMaps = visibleSharedEntries.map(([id, m]) => {
        const filtered = api.data.filterMapForPlayer(m, visibleSharedIds);
        return {
            ref: id,
            scope: 'shared',
            ...rewriteMapAssetsForWeb(filtered)
        };
    });

    const personalMapsByActor = {};
    if (allowPersonalMaps) {
        for (const actor of (game.actors || [])) {
            if (actor.type !== 'character' || !allowedSet.has(actor.id)) continue;
            const rawPersonal = api.data.getPersonalMapsForActor(actor.id);
            const list = Object.entries(rawPersonal).map(([id, m]) => ({
                ref: api.buildMapRef('actor', actor.id, id),
                scope: 'actor',
                ownerId: actor.id,
                ...rewriteMapAssetsForWeb(m)
            }));
            if (list.length > 0) personalMapsByActor[actor.id] = list;
        }
    }

    return {
        type: 'mindmap_state',
        enabled: true,
        allowPlayerEdit,
        requireApproval,
        allowPersonalMaps,
        sharedMaps,
        personalMapsByActor
    };
}

async function closeLocalMindmapEditors() {
    const api = getMindmapApi();
    if (typeof api?.closeAll === 'function') {
        try { await api.closeAll(); } catch (_) {}
    }

    if (foundry.applications?.instances) {
        for (const app of Array.from(foundry.applications.instances.values())) {
            if (app?.id === 'mindmap-editor' || app?.constructor?.name === 'MindMapEditor') {
                try { await app.close({ animate: false, force: true }); } catch (_) {}
            }
        }
    }

    for (const w of Object.values(ui.windows || {})) {
        if (w?.id === 'mindmap-editor' || w?.constructor?.name === 'MindMapEditor') {
            try { await w.close({ animate: false, force: true }); } catch (_) {}
        }
    }

    const stray = document.getElementById('mindmap-editor');
    if (stray) {
        try { stray.remove(); } catch (_) {}
    }
}

export function registerMindmapTableSocket() {
    game.socket.on(SOCKET_NAME, (payload) => {
        if (!payload || !payload.type) return;
        if (payload.targetUserId !== game.user?.id) return;

        if (payload.type === 'remote_mindmap_open') {
            const api = getMindmapApi();
            if (api?.open) api.open(payload.mapId || null, { remoteTv: true });
            else if (window.LARMindMap?.open) window.LARMindMap.open(payload.mapId || null, { remoteTv: true });
        } else if (payload.type === 'remote_mindmap_close') {
            closeLocalMindmapEditors();
        } else if (payload.type === 'remote_mindmap_viewport') {
            const api = getMindmapApi();
            if (typeof api?.applyViewport === 'function') {
                api.applyViewport(payload.viewport);
            }
        }
    });
}

function dispatchRemoteMindmap(type, targetUser, extra = {}) {
    if (!targetUser) return;
    if (targetUser.id === game.user?.id) {
        const api = getMindmapApi();
        if (type === 'remote_mindmap_open' && api?.open) {
            api.open(extra.mapId || null, { remoteTv: true });
        } else if (type === 'remote_mindmap_close') {
            closeLocalMindmapEditors();
        } else if (type === 'remote_mindmap_viewport' && typeof api?.applyViewport === 'function') {
            api.applyViewport(extra.viewport);
        }
        return;
    }
    game.socket.emit(SOCKET_NAME, {
        type,
        targetUserId: targetUser.id,
        ...extra
    });
}

function renderClosePromptCardHtml({ actorName, userName, status = 'pending' }) {
    let footer = '';
    if (status === 'closed') {
        footer = `<div style="color:#4ade80;font-weight:bold;font-size:12px;">✓ ${foundry.utils.escapeHTML(loc('LAR_DH.Mindmap.ClosedStatus', { user: userName }))}</div>`;
    } else if (status === 'kept') {
        footer = `<div style="color:#94a3b8;font-weight:bold;font-size:12px;">${foundry.utils.escapeHTML(loc('LAR_DH.Mindmap.KeptOpenStatus', { user: userName }))}</div>`;
    } else {
        footer = `
            <div style="display:flex;gap:6px;margin-top:8px;">
                <button type="button" data-lar-mm-close="yes" style="flex:1;padding:5px 8px;border-radius:5px;border:1px solid #ef4444;background:rgba(239,68,68,0.25);color:#fecaca;font-weight:bold;font-size:12px;cursor:pointer;">
                    <i class="fa-solid fa-xmark"></i> ${foundry.utils.escapeHTML(loc('LAR_DH.Mindmap.CloseBtn', { user: userName }))}
                </button>
                <button type="button" data-lar-mm-close="no" style="flex:1;padding:5px 8px;border-radius:5px;border:1px solid #475569;background:rgba(71,85,105,0.25);color:#cbd5e1;font-weight:bold;font-size:12px;cursor:pointer;">
                    ${foundry.utils.escapeHTML(loc('LAR_DH.Mindmap.KeepOpenBtn'))}
                </button>
            </div>
        `;
    }

    return `
        <div style="border:1px solid rgba(212,168,79,0.55);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.94);color:#ebe9f2;font-size:12px;">
            <div style="font-weight:bold;color:#f0c050;font-size:13px;margin-bottom:4px;">
                <i class="fa-solid fa-project-diagram"></i> ${foundry.utils.escapeHTML(loc('LAR_DH.Mindmap.ClosePromptTitle'))}
            </div>
            <div style="font-size:12px;line-height:1.4;">
                ${foundry.utils.escapeHTML(loc('LAR_DH.Mindmap.ClosePromptBody', { actor: actorName, user: userName }))}
            </div>
            ${footer}
        </div>
    `;
}

async function promptGmToCloseTableMindmap(actorName) {
    const targetUser = getTargetDisplayUser();
    if (!targetUser) return;
    const gmIds = (game.users || []).filter(u => u.isGM).map(u => u.id);
    const payload = {
        targetUserId: targetUser.id,
        userName: targetUser.name,
        actorName: actorName || 'Player',
        status: 'pending'
    };

    await ChatMessage.create({
        whisper: gmIds,
        content: renderClosePromptCardHtml(payload),
        flags: {
            [MODULE_ID]: {
                mindmapClosePrompt: payload
            }
        }
    });
}

export function attachMindmapCloseCardHandlers(message, htmlElement) {
    const root = htmlElement instanceof HTMLElement ? htmlElement : htmlElement?.[0];
    if (!root || !game.user?.isGM) return;

    const data = message?.getFlag?.(MODULE_ID, 'mindmapClosePrompt');
    if (!data || data.status !== 'pending') return;

    const buttons = root.querySelectorAll('button[data-lar-mm-close]');
    buttons.forEach(btn => {
        if (btn.dataset.bound) return;
        btn.dataset.bound = '1';
        btn.addEventListener('click', async (ev) => {
            ev.preventDefault();
            buttons.forEach(b => { b.disabled = true; });
            const shouldClose = btn.dataset.larMmClose === 'yes';
            if (shouldClose) {
                const targetUser = game.users?.get(data.targetUserId);
                dispatchRemoteMindmap('remote_mindmap_close', targetUser);
                activeTableMapId = null;
            }
            const updated = { ...data, status: shouldClose ? 'closed' : 'kept' };
            await message.update({
                content: renderClosePromptCardHtml(updated),
                [`flags.${MODULE_ID}.mindmapClosePrompt`]: updated
            });
        });
    });
}

export function registerMindmapExternalFeedback(bridge) {
    const api = getMindmapApi();
    if (!api?.onExternalEvent) return;

    api.onExternalEvent((evt) => {
        if (!evt || evt.type !== 'approval_result' || evt.source !== 'irl') return;
        const msgKey = evt.approved ? 'LAR_DH.Mindmap.Approved' : 'LAR_DH.Mindmap.Declined';
        bridge.send({
            type: 'mindmap_feedback',
            actorId: evt.actorId || '',
            level: evt.approved ? 'success' : 'info',
            message: loc(msgKey, { summary: evt.summary || '' })
        });
        bridge.pushMindmapState();
    });
}

export async function handleMindmapMessage(bridge, msg) {
    const api = getMindmapApi();
    if (!isMindmapAvailable() || !api) {
        bridge.send({
            type: 'mindmap_feedback',
            actorId: msg.actorId || '',
            level: 'error',
            message: loc('LAR_DH.Mindmap.DisabledFeedback')
        });
        return;
    }

    const allowed = bridge.getAllowedSet();
    const actor = (msg.actorId && allowed.has(msg.actorId)) ? game.actors.get(msg.actorId) : null;
    const actorName = actor?.name || String(msg.actorName || 'Player');

    if (msg.type === 'mindmap_request_state') {
        bridge.pushMindmapState();
        return;
    }

    if (msg.type === 'mindmap_open') {
        const parsed = api.parseMapRef(msg.mapRef || '');
        const targetUser = getTargetDisplayUser();
        if (parsed.scope === 'shared' && parsed.mapId) {
            const allShared = api.data.getMaps();
            if (allShared[parsed.mapId] && !allShared[parsed.mapId].hidden) {
                activeTableMapId = parsed.mapId;
                if (targetUser) {
                    dispatchRemoteMindmap('remote_mindmap_open', targetUser, { mapId: parsed.mapId });
                }
                bridge.send({
                    type: 'mindmap_tv_sync',
                    mapRef: parsed.mapId
                });
            }
        }
        return;
    }

    if (msg.type === 'mindmap_viewport' && msg.viewport) {
        const targetUser = getTargetDisplayUser();
        if (targetUser) {
            dispatchRemoteMindmap('remote_mindmap_viewport', targetUser, { viewport: msg.viewport });
        }
        bridge.send({
            type: 'mindmap_viewport_sync',
            viewport: msg.viewport
        });
        return;
    }

    if (msg.type === 'mindmap_close') {
        const targetUser = getTargetDisplayUser();
        if (msg.force) {
            activeTableMapId = null;
            bridge.send({ type: 'mindmap_tv_close' });
            if (targetUser) {
                dispatchRemoteMindmap('remote_mindmap_close', targetUser);
                ui.notifications?.info(loc('LAR_DH.Mindmap.ClosedOnTvNotify', { user: targetUser.name, actor: actorName }));
                bridge.send({
                    type: 'mindmap_feedback',
                    actorId: actor?.id || '',
                    level: 'info',
                    message: loc('LAR_DH.Mindmap.ClosedOnTvFeedback', { user: targetUser.name })
                });
            } else {
                bridge.send({
                    type: 'mindmap_feedback',
                    actorId: actor?.id || '',
                    level: 'info',
                    message: loc('LAR_DH.Mindmap.NoDisplayUser')
                });
            }
            return;
        }

        if (activeTableMapId && targetUser) {
            await promptGmToCloseTableMindmap(actorName);
        }
        return;
    }

    if (msg.type === 'mindmap_create_personal') {
        if (!actor || !game.settings.get(MINDMAP_MODULE_ID, 'allowPersonalMaps')) return;
        const name = String(msg.name || '').trim().slice(0, 80);
        if (!name) return;
        const newRef = await api.data.createPersonalMap(name, { scope: 'actor', ownerId: actor.id });
        bridge.pushMindmapState();
        bridge.send({
            type: 'mindmap_personal_created',
            actorId: actor.id,
            mapRef: newRef,
            name
        });
        bridge.send({
            type: 'mindmap_feedback',
            actorId: actor.id,
            level: 'success',
            message: loc('LAR_DH.Mindmap.PersonalCreated', { name })
        });
        return;
    }

    if (msg.type === 'mindmap_rename_personal') {
        if (!actor || !msg.mapRef) return;
        const parsed = api.parseMapRef(msg.mapRef);
        if (parsed.scope !== 'actor' || parsed.ownerId !== actor.id) return;
        const found = api.data.getMapByRef(msg.mapRef);
        const nextName = String(msg.name || '').trim().slice(0, 80);
        if (!found || !nextName) return;
        found.map.name = nextName;
        await api.data.saveMapByRef(msg.mapRef, found.map);
        bridge.pushMindmapState();
        bridge.send({
            type: 'mindmap_feedback',
            actorId: actor.id,
            level: 'success',
            message: loc('LAR_DH.Mindmap.PersonalRenamed', { name: nextName })
        });
        return;
    }

    if (msg.type === 'mindmap_delete_personal') {
        if (!actor || !msg.mapRef) return;
        const parsed = api.parseMapRef(msg.mapRef);
        if (parsed.scope !== 'actor' || parsed.ownerId !== actor.id) return;
        const found = api.data.getMapByRef(msg.mapRef);
        const oldName = found?.map?.name || '';
        await api.data.deleteMapByRef(msg.mapRef);
        bridge.pushMindmapState();
        bridge.send({
            type: 'mindmap_feedback',
            actorId: actor.id,
            level: 'info',
            message: loc('LAR_DH.Mindmap.PersonalDeleted', { name: oldName })
        });
        return;
    }

    if (msg.type === 'mindmap_op' && msg.mapRef && msg.op) {
        const parsed = api.parseMapRef(msg.mapRef);
        if (parsed.scope === 'actor') {
            if (!actor || parsed.ownerId !== actor.id) return;
        } else if (parsed.scope !== 'shared') {
            return;
        }

        const result = await api.processPlayerOperationOnGM({
            mapRef: msg.mapRef,
            op: msg.op,
            requesterId: actor ? `actor:${actor.id}` : 'irl',
            requesterName: actorName,
            source: 'irl',
            actorId: actor?.id || ''
        });

        if (result?.pending) {
            bridge.send({
                type: 'mindmap_feedback',
                actorId: actor?.id || '',
                level: 'info',
                message: loc('LAR_DH.Mindmap.ApprovalSent')
            });
        } else if (result?.reason === 'locked') {
            bridge.send({
                type: 'mindmap_feedback',
                actorId: actor?.id || '',
                level: 'info',
                message: loc('LAR_DH.Mindmap.GroupLocked')
            });
        } else if (result?.ok) {
            bridge.pushMindmapState();
        }
    }
}
