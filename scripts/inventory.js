// Equipment toggling, dropping, and selling items with gold conversion.

import {
    MODULE_ID,
    GOLD_NORMALIZED_OPT
} from './constants.js';
import {
    loc,
    splitCoinsToDenominations,
    readActorTotalCoins,
    buildGoldPatchForActor
} from './utils.js';

export async function toggleEquipActorItem(bridge, actor, itemId) {
    const item = actor.items.get(itemId);
    if (!item || (item.type !== 'weapon' && item.type !== 'armor')) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Feedback.GearNotFound')
        });
        return;
    }

    if (item.system?.equipped) {
        await item.update({ 'system.equipped': false });
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'info',
            message: loc('LAR_DH.Feedback.ItemUnequipped', { name: item.name })
        });
        return;
    }

    if (item.type === 'armor') {
        const currentArmor = actor.system?.armor;
        if (currentArmor && currentArmor.id !== item.id) {
            await currentArmor.update({ 'system.equipped': false });
        } else {
            for (const other of actor.items.filter(i => i.type === 'armor' && i.id !== item.id && i.system?.equipped)) {
                await other.update({ 'system.equipped': false });
            }
        }
        await item.update({ 'system.equipped': true });
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'success',
            message: loc('LAR_DH.Feedback.ArmorEquipped', { name: item.name })
        });
        return;
    }

    if (actor.effects?.find(x => !x.disabled && x.type === 'beastform')) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Feedback.BeastformNoWeapon')
        });
        return;
    }

    try {
        if (typeof actor.system?.constructor?.unequipBeforeEquip === 'function') {
            await actor.system.constructor.unequipBeforeEquip.bind(actor.system)(item);
        } else {
            throw new Error('unequipBeforeEquip unavailable');
        }
    } catch (err) {
        console.warn(`[${MODULE_ID}] Using fallback weapon slot unequip:`, err);
        const isTwoHanded = item.system?.burden === 'twoHanded';
        const isSecondary = Boolean(item.system?.secondary);
        const equippedWeapons = actor.items.filter(i => i.type === 'weapon' && i.id !== item.id && i.system?.equipped);
        for (const w of equippedWeapons) {
            if (isTwoHanded || w.system?.burden === 'twoHanded' || Boolean(w.system?.secondary) === isSecondary) {
                await w.update({ 'system.equipped': false });
            }
        }
    }

    await item.update({ 'system.equipped': true });
    bridge.send({
        type: 'action_feedback',
        actorId: actor.id,
        level: 'success',
        message: loc('LAR_DH.Feedback.WeaponEquipped', { name: item.name })
    });
}

export async function dropActorItem(bridge, actor, itemId) {
    const item = actor.items.get(itemId);
    if (!item || !['weapon', 'armor', 'consumable', 'loot'].includes(item.type)) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Feedback.ItemNotFound')
        });
        return;
    }

    const itemName = item.name;
    await item.delete();

    try {
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `
                <div style="border:1px solid rgba(224,72,72,0.4);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;font-size:12px;">
                    <span style="color:#fca5a5;font-weight:bold;">🗑 ${loc('LAR_DH.Chat.Dropped')}</span> ${foundry.utils.escapeHTML(itemName)}
                </div>
            `
        });
    } catch (err) {
        console.warn(`[${MODULE_ID}] Failed to post dropped item message:`, err);
    }

    bridge.send({
        type: 'action_feedback',
        actorId: actor.id,
        level: 'info',
        message: loc('LAR_DH.Feedback.ItemDropped', { name: itemName })
    });
}

export async function sellActorItem(bridge, actor, itemId, priceCoinsRaw) {
    const item = actor.items.get(itemId);
    if (!item || !['weapon', 'armor', 'consumable', 'loot'].includes(item.type)) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Feedback.ItemNotFound')
        });
        return;
    }

    const itemName = item.name;
    const priceCoins = Math.max(0, Math.floor(Number(priceCoinsRaw) || 0));
    await item.delete();

    let summaryText = '';
    if (priceCoins > 0) {
        const nextTotal = readActorTotalCoins(actor) + priceCoins;
        const { patch } = buildGoldPatchForActor(actor, nextTotal);
        await actor.update(patch, { [GOLD_NORMALIZED_OPT]: true });
        const saleSplit = splitCoinsToDenominations(priceCoins);
        const parts = [];
        if (saleSplit.chests > 0) parts.push(`${saleSplit.chests} ${loc('LAR_DH.Chat.UnitChest')}`);
        if (saleSplit.bags > 0) parts.push(`${saleSplit.bags} ${loc('LAR_DH.Chat.UnitBag')}`);
        if (saleSplit.handfuls > 0) parts.push(`${saleSplit.handfuls} ${loc('LAR_DH.Chat.UnitHandful')}`);
        if (saleSplit.coins > 0) parts.push(`${saleSplit.coins} ${loc('LAR_DH.Chat.UnitCoin')}`);
        summaryText = parts.join(' • ');
    }

    try {
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `
                <div style="border:1px solid rgba(212,168,79,0.5);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;font-size:12px;">
                    <span style="color:#f0c050;font-weight:bold;">💰 ${loc('LAR_DH.Chat.Sold')}</span> ${foundry.utils.escapeHTML(itemName)}
                    ${priceCoins > 0
                        ? ` <span style="color:#fde047;">(+${priceCoins} ${loc('LAR_DH.Chat.UnitCoin')}${summaryText && summaryText !== `${priceCoins} ${loc('LAR_DH.Chat.UnitCoin')}` ? ` • ${foundry.utils.escapeHTML(summaryText)}` : ''})</span>`
                        : ` <span style="opacity:0.75;">${loc('LAR_DH.Chat.NoPay')}</span>`}
                </div>
            `
        });
    } catch (err) {
        console.warn(`[${MODULE_ID}] Failed to post sold item message:`, err);
    }

    bridge.send({
        type: 'action_feedback',
        actorId: actor.id,
        level: 'success',
        message: priceCoins > 0
            ? loc('LAR_DH.Feedback.ItemSold', { name: itemName, price: priceCoins })
            : loc('LAR_DH.Feedback.ItemGiven', { name: itemName })
    });
}
