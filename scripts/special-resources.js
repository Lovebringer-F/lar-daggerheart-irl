// Class and transformation special resources (Warlock Favor, Seraph Prayer Dice, Vampire Blood Tokens).

import {
    MODULE_ID,
    FLAG_SPECIAL_RESOURCES
} from './constants.js';
import {
    loc,
    waitForDice3D
} from './utils.js';

function getFlagStore(actor) {
    const raw = actor?.getFlag?.(MODULE_ID, FLAG_SPECIAL_RESOURCES);
    return (raw && typeof raw === 'object') ? foundry.utils.deepClone(raw) : {};
}

async function saveFlagStore(actor, store) {
    await actor.setFlag(MODULE_ID, FLAG_SPECIAL_RESOURCES, store);
}

function getAllActorNamesLower(actor) {
    const sys = actor.system || {};
    const names = [
        sys.class?.value?.name,
        sys.class?.subclass?.name,
        sys.multiclass?.value?.name,
        sys.multiclass?.subclass?.name,
        sys.ancestry?.name,
        sys.community?.name
    ].filter(Boolean).map(s => String(s).toLowerCase());

    for (const item of (actor.items || [])) {
        if (['class', 'subclass', 'transformation', 'ancestry', 'feature'].includes(item.type)) {
            if (item.name) names.push(String(item.name).toLowerCase());
            if (item.system?.identifier) names.push(String(item.system.identifier).toLowerCase());
        }
    }
    return names;
}

function findMatchingFeature(actor, pattern, requireResource = false) {
    const items = Array.from(actor.items || []);
    return items.find(item => {
        if (!['feature', 'transformation', 'class', 'subclass'].includes(item.type)) return false;
        const text = `${item.name || ''} ${item.system?.identifier || ''} ${item.system?.resource?.label || ''}`.toLowerCase();
        if (!pattern.test(text)) return false;
        if (requireResource) return Boolean(item.system?.resource);
        return true;
    }) || null;
}

function detectWarlockFavor(actor, flagStore) {
    const sys = actor.system || {};
    const classNames = [
        sys.class?.value?.name,
        sys.multiclass?.value?.name,
        ...Array.from(actor.items || []).filter(i => i.type === 'class').map(i => i.name)
    ].filter(Boolean).map(s => String(s).toLowerCase());

    const isWarlock = classNames.some(n => /\bwarlock\b|колдун|чернокниж/i.test(n));
    if (!isWarlock) return null;

    const nativeItem = findMatchingFeature(actor, /\bfavor\b|милост/i, true)
        || findMatchingFeature(actor, /patron|покровител/i, true);

    if (nativeItem && nativeItem.system?.resource) {
        const res = nativeItem.system.resource;
        const val = Math.max(0, Number(res.value ?? 0) || 0);
        const rawMax = Number(res.max ?? 0) || 0;
        const max = Math.max(rawMax || 6, val);
        return {
            id: 'favor',
            kind: 'slots',
            theme: 'favor',
            itemId: nativeItem.id,
            value: val,
            max,
            baseMax: rawMax || 6
        };
    }

    const saved = flagStore.favor || {};
    const val = Math.max(0, Number(saved.value ?? 3) || 0);
    const baseMax = Math.max(3, Number(saved.max ?? 6) || 6);
    return {
        id: 'favor',
        kind: 'slots',
        theme: 'favor',
        itemId: '',
        value: val,
        max: Math.max(baseMax, val),
        baseMax
    };
}

function readNativeDiceStates(res, count) {
    const rawStates = res?.diceStates;
    if (!rawStates || typeof rawStates !== 'object') return null;
    const values = [];
    for (let i = 0; i < count; i++) {
        const entry = rawStates[i] ?? rawStates[String(i)];
        if (!entry || entry.used) {
            values.push(null);
        } else {
            const v = Number(entry.value ?? 0);
            values.push((Number.isFinite(v) && v >= 1 && v <= 4) ? v : null);
        }
    }
    return values;
}

function detectSeraphPrayerDice(actor, flagStore) {
    const sys = actor.system || {};
    const classNames = [
        sys.class?.value?.name,
        sys.multiclass?.value?.name,
        ...Array.from(actor.items || []).filter(i => i.type === 'class').map(i => i.name)
    ].filter(Boolean).map(s => String(s).toLowerCase());

    const isSeraph = classNames.some(n => /\bseraph\b|серафим/i.test(n));
    const nativeItem = findMatchingFeature(actor, /prayer\s*dic|кости\s*молитв|молитв/i, true)
        || findMatchingFeature(actor, /prayer\s*dic|кости\s*молитв/i, false);

    if (!isSeraph && !nativeItem) return null;

    const spellKey = sys.spellcastModifierTrait?.key || 'strength';
    const spellVal = Number(sys.traits?.[spellKey]?.value ?? sys.traits?.strength?.value ?? 1);
    const nativeMax = Number(nativeItem?.system?.resource?.max ?? 0) || 0;
    const count = Math.max(1, Math.min(10, spellVal > 0 ? spellVal : (nativeMax > 0 ? nativeMax : 1)));

    let diceValues = null;
    if (nativeItem?.system?.resource?.type === 'diceValue') {
        diceValues = readNativeDiceStates(nativeItem.system.resource, count);
    }

    if (!diceValues) {
        const saved = Array.isArray(flagStore.prayerDice) ? flagStore.prayerDice : [];
        diceValues = Array.from({ length: count }, (_, idx) => {
            const v = Number(saved[idx]);
            return (Number.isFinite(v) && v >= 1 && v <= 4) ? v : null;
        });
    }

    return {
        id: 'prayerDice',
        kind: 'dicePool',
        theme: 'prayer',
        faces: 4,
        count,
        itemId: (nativeItem?.system?.resource?.type === 'diceValue') ? nativeItem.id : '',
        dice: diceValues
    };
}

function detectVampireBlood(actor, flagStore) {
    const items = Array.from(actor.items || []);
    const hasVampireTrans = items.some(i =>
        (i.type === 'transformation' || i.type === 'ancestry' || i.type === 'feature')
        && /vampire|вампир|blood\s*token|жетон\w*\s*кров/i.test(`${i.name || ''} ${i.system?.identifier || ''}`)
    );

    const nativeItem = items.find(i =>
        (i.type === 'transformation' || i.type === 'feature')
        && i.system?.resource
        && /vampire|вампир|blood|кров|fang|клык/i.test(`${i.name || ''} ${i.system?.identifier || ''} ${i.system?.resource?.label || ''}`)
    ) || null;

    if (!hasVampireTrans && !nativeItem) return null;

    if (nativeItem && nativeItem.system?.resource) {
        const res = nativeItem.system.resource;
        const val = Math.max(0, Number(res.value ?? 0) || 0);
        const rawMax = Number(res.max ?? 0) || 0;
        const max = Math.max(rawMax || 6, val);
        return {
            id: 'bloodTokens',
            kind: 'slots',
            theme: 'blood',
            itemId: nativeItem.id,
            value: val,
            max,
            baseMax: rawMax || 6
        };
    }

    const saved = flagStore.bloodTokens || {};
    const val = Math.max(0, Number(saved.value ?? 0) || 0);
    const baseMax = Math.max(3, Number(saved.max ?? 6) || 6);
    return {
        id: 'bloodTokens',
        kind: 'slots',
        theme: 'blood',
        itemId: '',
        value: val,
        max: Math.max(baseMax, val),
        baseMax
    };
}

export function serializeSpecialResources(actor) {
    if (!actor || actor.type !== 'character') return [];
    const flagStore = getFlagStore(actor);
    const list = [];

    const favor = detectWarlockFavor(actor, flagStore);
    if (favor) list.push(favor);

    const prayer = detectSeraphPrayerDice(actor, flagStore);
    if (prayer) list.push(prayer);

    const blood = detectVampireBlood(actor, flagStore);
    if (blood) list.push(blood);

    return list;
}

export async function handleSpecialResourceSet(_bridge, actor, msg) {
    const resId = String(msg.resourceId || '');
    if (resId !== 'favor' && resId !== 'bloodTokens') return;

    const currentList = serializeSpecialResources(actor);
    const entry = currentList.find(r => r.id === resId);
    if (!entry) return;

    const nextVal = Math.max(0, Math.min(20, Math.floor(Number(msg.value) || 0)));

    if (entry.itemId) {
        const item = actor.items.get(entry.itemId);
        if (item?.system?.resource) {
            const itemMax = Number(item.system.resource.max ?? 0) || 0;
            const clamped = itemMax > 0 ? Math.min(itemMax, nextVal) : nextVal;
            await item.update({ 'system.resource.value': clamped });
            return;
        }
    }

    const store = getFlagStore(actor);
    store[resId] = {
        value: nextVal,
        max: Math.max(entry.baseMax || 6, nextVal)
    };
    await saveFlagStore(actor, store);
}

async function persistPrayerDice(actor, entry, nextDice) {
    if (entry.itemId) {
        const item = actor.items.get(entry.itemId);
        if (item?.system?.resource?.type === 'diceValue') {
            const states = {};
            nextDice.forEach((v, idx) => {
                states[idx] = {
                    value: v || 0,
                    used: !v
                };
            });
            try {
                await item.update({ 'system.resource.diceStates': states });
            } catch (err) {
                console.warn(`[${MODULE_ID}] Failed to sync native prayer diceStates:`, err);
            }
        }
    }

    const store = getFlagStore(actor);
    store.prayerDice = nextDice;
    await saveFlagStore(actor, store);
}

export async function handlePrayerDieRoll(bridge, actor, msg) {
    const entry = serializeSpecialResources(actor).find(r => r.id === 'prayerDice');
    if (!entry) return;

    const nextDice = [...entry.dice];
    const indicesToRoll = [];

    if (msg.rollAll) {
        for (let i = 0; i < entry.count; i++) {
            if (!nextDice[i] || msg.rerollFilled) indicesToRoll.push(i);
        }
        if (indicesToRoll.length === 0) {
            for (let i = 0; i < entry.count; i++) indicesToRoll.push(i);
        }
    } else {
        const idx = Number.parseInt(msg.slotIndex, 10);
        if (!Number.isFinite(idx) || idx < 0 || idx >= entry.count) return;
        indicesToRoll.push(idx);
    }

    const count = indicesToRoll.length;
    const formula = `${count}d4`;
    const rollLabel = count === 1
        ? loc('LAR_DH.Special.PrayerRollSingle')
        : loc('LAR_DH.Special.PrayerRollAll', { count });

    bridge.send({
        type: 'roll_started',
        actorId: actor.id,
        label: rollLabel
    });

    const roll = new Roll(formula);
    await roll.evaluate();

    const results = (roll.dice?.[0]?.results || []).map(r => Math.max(1, Math.min(4, Number(r.result) || 1)));
    indicesToRoll.forEach((slotIdx, i) => {
        nextDice[slotIdx] = results[i] ?? (1 + Math.floor(Math.random() * 4));
    });

    let chatDoc = null;
    try {
        chatDoc = await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `
                <div style="border:1px solid rgba(240,192,80,0.55);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;">
                    <strong style="font-size:13px;color:#fde047;">✦ ${foundry.utils.escapeHTML(rollLabel)}</strong>
                    <div style="font-size:12px;margin-top:4px;opacity:0.95;">[${results.join(', ')}]</div>
                </div>
            `,
            sound: game.dice3d ? null : CONFIG.sounds.dice,
            rolls: [roll]
        });
    } catch (err) {
        console.warn(`[${MODULE_ID}] Failed to post prayer dice roll:`, err);
    }

    await waitForDice3D(chatDoc?.id);
    await persistPrayerDice(actor, entry, nextDice);

    bridge.send({
        type: 'action_feedback',
        actorId: actor.id,
        level: 'success',
        message: count === 1
            ? loc('LAR_DH.Special.PrayerRolledFeedback', { value: results[0] })
            : loc('LAR_DH.Special.PrayerRolledAllFeedback', { values: results.join(', ') })
    });
    bridge.send({ type: 'roll_done', actorId: actor.id });
    bridge.pushActor(actor);
}

export async function handlePrayerDieSet(bridge, actor, msg) {
    const entry = serializeSpecialResources(actor).find(r => r.id === 'prayerDice');
    if (!entry) return;

    const idx = Number.parseInt(msg.slotIndex, 10);
    if (!Number.isFinite(idx) || idx < 0 || idx >= entry.count) return;

    const nextDice = [...entry.dice];
    const prevVal = nextDice[idx];
    const rawVal = msg.value;

    if (rawVal === null || rawVal === '' || rawVal === 0 || msg.spend) {
        nextDice[idx] = null;
        await persistPrayerDice(actor, entry, nextDice);

        if (msg.spend && prevVal) {
            try {
                await ChatMessage.create({
                    speaker: ChatMessage.getSpeaker({ actor }),
                    content: `
                        <div style="border:1px solid rgba(240,192,80,0.45);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;font-size:12px;">
                            <span style="color:#fde047;font-weight:bold;">✦</span> <strong>${foundry.utils.escapeHTML(actor.name)}</strong> ${foundry.utils.escapeHTML(loc('LAR_DH.Special.PrayerSpentChat', { value: prevVal }))}
                        </div>
                    `
                });
            } catch (_) {}

            bridge.send({
                type: 'action_feedback',
                actorId: actor.id,
                level: 'info',
                message: loc('LAR_DH.Special.PrayerSpentFeedback', { value: prevVal })
            });
        }
        bridge.pushActor(actor);
        return;
    }

    const parsed = Math.max(1, Math.min(4, Number.parseInt(rawVal, 10) || 1));
    nextDice[idx] = parsed;
    await persistPrayerDice(actor, entry, nextDice);

    bridge.send({
        type: 'action_feedback',
        actorId: actor.id,
        level: 'success',
        message: loc('LAR_DH.Special.PrayerManualFeedback', { value: parsed })
    });
    bridge.pushActor(actor);
}

export async function handlePrayerDiceReset(bridge, actor) {
    const entry = serializeSpecialResources(actor).find(r => r.id === 'prayerDice');
    if (!entry) return;

    const nextDice = Array.from({ length: entry.count }, () => null);
    await persistPrayerDice(actor, entry, nextDice);

    try {
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `
                <div style="border:1px solid rgba(240,192,80,0.4);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;font-size:12px;">
                    <span style="color:#fde047;font-weight:bold;">↻</span> <strong>${foundry.utils.escapeHTML(actor.name)}</strong>: ${foundry.utils.escapeHTML(loc('LAR_DH.Special.PrayerResetChat'))}
                </div>
            `
        });
    } catch (_) {}

    bridge.send({
        type: 'action_feedback',
        actorId: actor.id,
        level: 'info',
        message: loc('LAR_DH.Special.PrayerResetFeedback')
    });
    bridge.pushActor(actor);
}
