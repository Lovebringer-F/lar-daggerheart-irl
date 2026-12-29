// Executes Duality, damage, item action, custom pool, and Death Move rolls.

import {
    MODULE_ID,
    SETTING_AUTO_ROLL_RESOURCES
} from './constants.js';
import {
    loc,
    getItemActionsArray,
    extractAttackDamage,
    calcCritDamageBonus,
    getTraitLabel,
    waitForDice3D
} from './utils.js';

export async function executeDualityRoll(bridge, actor, msg) {
    const sys = actor.system;
    const traitKey = String(msg.traitKey || '');
    const traitValue = traitKey && sys.traits?.[traitKey] ? Number(sys.traits[traitKey].value ?? 0) : 0;
    const traitLabel = traitKey ? getTraitLabel(traitKey) : loc('LAR_DH.Roll.NoTrait');
    const advantage = msg.advantage === 1 ? 1 : (msg.advantage === -1 ? -1 : 0);
    const flatBonus = Number.parseInt(msg.flatBonus, 10) || 0;
    const isReaction = msg.actionType === 'reaction';
    const rollTitle = msg.label ? String(msg.label) : traitLabel;

    const sourceItem = msg.itemId ? actor.items.get(msg.itemId) : null;
    const sourceAction = (sourceItem && msg.actionId)
        ? getItemActionsArray(sourceItem).find(a => String(a.id ?? a._id ?? '') === String(msg.actionId))
        : null;

    let expName = '';
    let expBonus = 0;
    let spentHope = 0;
    let spentStress = 0;

    if (msg.experienceId && sys.experiences?.[msg.experienceId]) {
        const exp = sys.experiences[msg.experienceId];
        expName = exp.name || loc('LAR_DH.Roll.ExpFallback');
        expBonus = Number(exp.value ?? 0);
        if (msg.useHopeForExp !== false) {
            spentHope += 1;
        }
    }

    if (msg.spendActionCosts && sourceAction?.cost) {
        const rawCosts = Array.isArray(sourceAction.cost) ? sourceAction.cost : Object.values(sourceAction.cost);
        for (const c of rawCosts) {
            const val = Number(c?.value ?? 0);
            if (val <= 0) continue;
            if (c.key === 'hope') spentHope += val;
            else if (c.key === 'stress') spentStress += val;
        }
    }

    const curHopeBefore = Number(sys.resources?.hope?.value ?? 0);
    if (spentHope > 0 && curHopeBefore < spentHope) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Roll.NotEnoughHope', { need: spentHope, have: curHopeBefore })
        });
        return;
    }

    bridge.send({
        type: 'roll_started',
        actorId: actor.id,
        label: rollTitle
    });

    const hopeFaces = Number(sys.rules?.dualityRoll?.defaultHopeDice ?? 12) || 12;
    const fearFaces = Number(sys.rules?.dualityRoll?.defaultFearDice ?? 12) || 12;
    const advFaces = Number.parseInt(sys.rules?.roll?.defaultAdvantageDice, 10)
        || Number.parseInt(sys.rules?.roll?.advantageFaces, 10)
        || 6;

    const buildFallbackRoll = async () => {
        const parts = [`1d${hopeFaces}`, `+ 1d${fearFaces}`];
        if (advantage === 1) parts.push(`+ 1d${advFaces}`);
        if (advantage === -1) parts.push(`- 1d${advFaces}`);
        if (traitValue !== 0) parts.push(traitValue > 0 ? `+ ${traitValue}` : `- ${Math.abs(traitValue)}`);
        if (expName && expBonus !== 0) parts.push(expBonus > 0 ? `+ ${expBonus}` : `- ${Math.abs(expBonus)}`);
        if (flatBonus !== 0) parts.push(flatBonus > 0 ? `+ ${flatBonus}` : `- ${Math.abs(flatBonus)}`);
        const r = new Roll(parts.join(' '));
        await r.evaluate();
        return r;
    };

    const DualityRollClass = game.system.api?.dice?.DualityRoll;
    const diceTypes = game.system.api?.dice?.diceTypes;

    let roll;
    try {
        if (DualityRollClass && diceTypes?.HopeDie && diceTypes?.FearDie) {
            const { HopeDie, FearDie, AdvantageDie, DisadvantageDie } = diceTypes;
            const terms = [
                new HopeDie({ faces: hopeFaces }),
                new foundry.dice.terms.OperatorTerm({ operator: '+' }),
                new FearDie({ faces: fearFaces })
            ];

            if (advantage === 1 && AdvantageDie) {
                terms.push(
                    new foundry.dice.terms.OperatorTerm({ operator: '+' }),
                    new AdvantageDie({ faces: advFaces, number: 1, modifiers: ['a'] })
                );
            } else if (advantage === -1 && DisadvantageDie) {
                terms.push(
                    new foundry.dice.terms.OperatorTerm({ operator: '-' }),
                    new DisadvantageDie({ faces: advFaces, number: 1, modifiers: ['d'] })
                );
            } else if (advantage !== 0) {
                terms.push(
                    new foundry.dice.terms.OperatorTerm({ operator: advantage === 1 ? '+' : '-' }),
                    new foundry.dice.terms.Die({ faces: advFaces, number: 1 })
                );
            }

            if (traitValue !== 0) {
                terms.push(
                    new foundry.dice.terms.OperatorTerm({ operator: traitValue >= 0 ? '+' : '-' }),
                    new foundry.dice.terms.NumericTerm({ number: Math.abs(traitValue) })
                );
            }
            if (expName && expBonus !== 0) {
                terms.push(
                    new foundry.dice.terms.OperatorTerm({ operator: expBonus >= 0 ? '+' : '-' }),
                    new foundry.dice.terms.NumericTerm({ number: Math.abs(expBonus) })
                );
            }
            if (flatBonus !== 0) {
                terms.push(
                    new foundry.dice.terms.OperatorTerm({ operator: flatBonus >= 0 ? '+' : '-' }),
                    new foundry.dice.terms.NumericTerm({ number: Math.abs(flatBonus) })
                );
            }

            const rollData = actor.getRollData ? { ...actor.getRollData() } : {};
            delete rollData.parent;

            const rollType = (msg.isSpellcast || sourceAction?.roll?.type === 'spellcast')
                ? 'spellcast'
                : (msg.weaponId || sourceAction?.type === 'attack' ? 'attack' : 'trait');

            const rollOptions = {
                actionType: isReaction ? 'reaction' : 'action',
                guaranteedCritical: Boolean(sys.rules?.roll?.guaranteedCritical),
                roll: {
                    type: rollType,
                    trait: traitKey || null,
                    advantage: { type: advantage },
                    modifiers: []
                },
                source: { actor: actor.uuid }
            };

            roll = new DualityRollClass(`1d${hopeFaces} + 1d${fearFaces}`, rollData, rollOptions);
            roll.terms = terms;
            roll._formula = DualityRollClass.getFormula(terms);
            await roll.evaluate();
        } else {
            roll = await buildFallbackRoll();
        }
    } catch (err) {
        console.warn(`[${MODULE_ID}] Falling back to standard Roll:`, err);
        roll = await buildFallbackRoll();
    }

    const hopeVal = Number(roll.dHope?.total ?? roll.dice?.[0]?.total ?? 0);
    const fearVal = Number(roll.dFear?.total ?? roll.dice?.[1]?.total ?? 0);
    const advDie = roll.dAdvantage || roll.dDisadvantage || (advantage !== 0 ? roll.dice?.[2] : null);
    const advVal = advDie ? Number(advDie.total ?? 0) : 0;

    const isCritical = typeof roll.isCritical === 'boolean'
        ? roll.isCritical
        : (hopeVal > 0 && hopeVal === fearVal);
    const withHope = !isCritical && (typeof roll.withHope === 'boolean' ? roll.withHope : hopeVal > fearVal);
    const withFear = !isCritical && (typeof roll.withFear === 'boolean' ? roll.withFear : fearVal > hopeVal);
    const outcome = isCritical ? 'critical' : (withHope ? 'hope' : 'fear');
    const total = Number(roll.total ?? 0);

    const outcomeBadge = isCritical
        ? `<span style="color:#fde047;font-weight:bold;">${loc('LAR_DH.Roll.CriticalBadge')}</span>`
        : withHope
            ? `<span style="color:#f0c050;font-weight:bold;">${loc('LAR_DH.Roll.HopeBadge')}</span>`
            : `<span style="color:#e04f7a;font-weight:bold;">${loc('LAR_DH.Roll.FearBadge')}</span>`;

    const modLines = [];
    modLines.push(`${loc('LAR_DH.Roll.HopeDie')}: <b>${hopeVal}</b> (d${hopeFaces})`);
    modLines.push(`${loc('LAR_DH.Roll.FearDie')}: <b>${fearVal}</b> (d${fearFaces})`);
    if (advantage === 1) modLines.push(`${loc('LAR_DH.Roll.AdvDie')}: <b>+${advVal}</b> (d${advFaces})`);
    if (advantage === -1) modLines.push(`${loc('LAR_DH.Roll.DisadvDie')}: <b>-${advVal}</b> (d${advFaces})`);
    if (traitValue !== 0) modLines.push(`${foundry.utils.escapeHTML(traitLabel)}: <b>${traitValue > 0 ? '+' : ''}${traitValue}</b>`);
    if (expName) modLines.push(`${foundry.utils.escapeHTML(expName)}: <b>${expBonus >= 0 ? '+' : ''}${expBonus}</b>`);
    if (flatBonus !== 0) modLines.push(`${loc('LAR_DH.Roll.Modifier')}: <b>${flatBonus > 0 ? '+' : ''}${flatBonus}</b>`);

    const content = `
        <div style="border:1px solid rgba(212,168,79,0.45);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
                <strong style="font-size:13px;color:#f3e6c4;">${foundry.utils.escapeHTML(rollTitle)}</strong>
                <span style="font-size:11px;opacity:0.8;">${isReaction ? loc('LAR_DH.Roll.Reaction') : loc('LAR_DH.Roll.Action')}</span>
            </div>
            <div style="font-size:12px;margin-bottom:6px;">${outcomeBadge}</div>
            <div style="font-size:11px;line-height:1.45;opacity:0.9;">${modLines.join(' • ')}</div>
        </div>
    `;

    let message = null;
    try {
        message = await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content,
            sound: game.dice3d ? null : CONFIG.sounds.dice,
            rolls: [roll]
        });
    } catch (chatErr) {
        console.warn(`[${MODULE_ID}] DualityRoll chat creation failed, retrying with standard Roll:`, chatErr);
        try {
            const safeRoll = await buildFallbackRoll();
            message = await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor }),
                content,
                sound: game.dice3d ? null : CONFIG.sounds.dice,
                rolls: [safeRoll]
            });
        } catch (err2) {
            console.error(`[${MODULE_ID}] Failed to post roll message to chat:`, err2);
            bridge.send({
                type: 'action_feedback',
                actorId: actor.id,
                level: 'error',
                message: loc('LAR_DH.Roll.ChatError')
            });
        }
    }

    await waitForDice3D(message?.id);

    const changes = [];
    const autoResources = game.settings.get(MODULE_ID, SETTING_AUTO_ROLL_RESOURCES);
    const actorUpdate = {};
    const curHope = Number(sys.resources?.hope?.value ?? 0);
    const maxHope = Number(sys.resources?.hope?.max ?? 6);
    const curStress = Number(sys.resources?.stress?.value ?? 0);
    const maxStress = Number(sys.resources?.stress?.max ?? 6);
    const isDefeated = ['dead', 'defeated', 'unconscious'].some(s => actor.statuses?.has(s));

    let nextHope = curHope;
    let nextStress = curStress;

    if (spentHope > 0) {
        nextHope = Math.max(0, nextHope - spentHope);
        changes.push(loc('LAR_DH.Roll.SpendHope', { value: spentHope }));
    }
    if (spentStress > 0) {
        nextStress = Math.min(maxStress, nextStress + spentStress);
        changes.push(loc('LAR_DH.Roll.AddStress', { value: spentStress }));
    }

    if (autoResources && !isReaction && !isDefeated) {
        if (isCritical) {
            if (nextHope < maxHope) {
                nextHope = Math.min(maxHope, nextHope + 1);
                changes.push(loc('LAR_DH.Roll.GainHopeCrit'));
            }
            if (nextStress > 0) {
                nextStress = Math.max(0, nextStress - 1);
                changes.push(loc('LAR_DH.Roll.ClearStressCrit'));
            }
        } else if (withHope) {
            if (nextHope < maxHope) {
                nextHope = Math.min(maxHope, nextHope + 1);
                changes.push(loc('LAR_DH.Roll.GainHope'));
            }
        } else if (withFear) {
            try {
                const fearKey = CONFIG?.DH?.SETTINGS?.gameSettings?.Resources?.Fear;
                if (fearKey) {
                    const curFear = Number(game.settings.get(CONFIG.DH.id, fearKey) ?? 0);
                    const maxFear = Number(game.system?.settings?.homebrew?.maxFear ?? 12);
                    if (curFear < maxFear) {
                        await game.settings.set(CONFIG.DH.id, fearKey, curFear + 1);
                        changes.push(loc('LAR_DH.Roll.GainFear'));
                    }
                }
            } catch (err) {
                console.warn(`[${MODULE_ID}] Failed to increment Fear:`, err);
            }
        }
    }

    if (nextHope !== curHope) actorUpdate['system.resources.hope.value'] = nextHope;
    if (nextStress !== curStress) actorUpdate['system.resources.stress.value'] = nextStress;
    if (Object.keys(actorUpdate).length > 0) {
        await actor.update(actorUpdate);
    }

    let weaponDamageFormula = '';
    let weaponName = '';
    if (msg.weaponId) {
        if (msg.weaponId === 'unarmed' && sys.attack) {
            weaponName = sys.attack.name || loc('LAR_DH.Roll.Unarmed');
            weaponDamageFormula = extractAttackDamage(sys, sys.attack, actor.getRollData()).formula;
        } else {
            const w = actor.items.get(msg.weaponId);
            if (w && w.type === 'weapon') {
                weaponName = w.name;
                const rd = typeof w.system?.getRollData === 'function' ? w.system.getRollData() : actor.getRollData();
                weaponDamageFormula = extractAttackDamage(sys, w.system?.attack, rd).formula;
            }
        }
    } else if (sourceItem && sourceAction) {
        weaponName = `${sourceItem.name}: ${sourceAction.name || ''}`.trim();
        const rd = typeof sourceItem.system?.getRollData === 'function' ? sourceItem.system.getRollData() : actor.getRollData();
        weaponDamageFormula = extractAttackDamage(sys, sourceAction, rd).formula;
    }

    bridge.send({
        type: 'roll_result',
        rollKind: 'duality',
        actorId: actor.id,
        label: rollTitle,
        total,
        hopeVal,
        fearVal,
        hopeFaces,
        fearFaces,
        outcome,
        isCritical,
        isReaction,
        advantage,
        advVal,
        advFaces,
        traitLabel,
        traitValue,
        expName,
        expBonus,
        flatBonus,
        changes,
        weaponId: msg.weaponId || '',
        itemId: msg.itemId || '',
        actionId: msg.actionId || '',
        weaponName,
        weaponDamageFormula
    });
}

export async function executeDamageRoll(bridge, actor, msg) {
    const sys = actor.system;
    let weaponName = loc('LAR_DH.Roll.DamageTitle');
    let rollData = actor.getRollData ? actor.getRollData() : {};
    let dmgInfo = { formula: '', typesText: '', typeKeys: [] };

    if (msg.itemId && msg.actionId) {
        const item = actor.items.get(msg.itemId);
        const action = item ? getItemActionsArray(item).find(a => String(a.id ?? a._id ?? '') === String(msg.actionId)) : null;
        if (!item || !action) {
            bridge.send({
                type: 'action_feedback',
                actorId: actor.id,
                level: 'error',
                message: loc('LAR_DH.Feedback.CardActionNotFound')
            });
            return;
        }
        weaponName = `${item.name}: ${action.name || loc('LAR_DH.Roll.DamageTitle')}`;
        rollData = typeof item.system?.getRollData === 'function' ? item.system.getRollData() : rollData;
        dmgInfo = extractAttackDamage(sys, action, rollData);
    } else if (msg.weaponId === 'unarmed' && sys.attack) {
        weaponName = sys.attack.name || loc('LAR_DH.Roll.Unarmed');
        dmgInfo = extractAttackDamage(sys, sys.attack, rollData);
    } else if (msg.weaponId) {
        const w = actor.items.get(msg.weaponId);
        if (!w || w.type !== 'weapon') {
            bridge.send({
                type: 'action_feedback',
                actorId: actor.id,
                level: 'error',
                message: loc('LAR_DH.Feedback.GearNotFound')
            });
            return;
        }
        weaponName = w.name;
        rollData = typeof w.system?.getRollData === 'function' ? w.system.getRollData() : rollData;
        dmgInfo = extractAttackDamage(sys, w.system?.attack, rollData);
    }

    if (!dmgInfo.formula) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Roll.NoDamageFormula')
        });
        return;
    }

    const isCritical = Boolean(msg.isCritical);

    bridge.send({
        type: 'roll_started',
        actorId: actor.id,
        label: `${loc('LAR_DH.Roll.DamageTitle')}: ${weaponName}`
    });

    let roll;
    let critBonus = 0;
    try {
        roll = new Roll(dmgInfo.formula, rollData);
        if (isCritical) {
            critBonus = calcCritDamageBonus(roll.terms);
            if (critBonus > 0) {
                roll.terms.push(
                    new foundry.dice.terms.OperatorTerm({ operator: '+' }),
                    new foundry.dice.terms.NumericTerm({ number: critBonus })
                );
                roll._formula = Roll.getFormula(roll.terms);
            }
        }
        await roll.evaluate();
    } catch (err) {
        console.error(`[${MODULE_ID}] Failed to evaluate damage formula (${dmgInfo.formula}):`, err);
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Roll.DamageFormulaError', { formula: dmgInfo.formula })
        });
        return;
    }

    const diceParts = roll.dice.map(d => `${d.number}d${d.faces}: [${d.results.map(r => r.result).join(', ')}]`).join(' • ');
    const content = `
        <div style="border:1px solid rgba(224,72,72,0.5);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
                <strong style="font-size:13px;color:#fca5a5;">${loc('LAR_DH.Roll.DamageTitle')}: ${foundry.utils.escapeHTML(weaponName)}</strong>
                ${isCritical ? `<span style="font-size:11px;color:#fde047;font-weight:bold;">${loc('LAR_DH.Roll.CritTag', { bonus: critBonus })}</span>` : ''}
            </div>
            <div style="font-size:11px;opacity:0.9;">${foundry.utils.escapeHTML(diceParts)}${dmgInfo.typesText ? ' • ' + foundry.utils.escapeHTML(dmgInfo.typesText) : ''}</div>
        </div>
    `;

    let message = null;
    try {
        message = await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content,
            sound: game.dice3d ? null : CONFIG.sounds.dice,
            rolls: [roll]
        });
    } catch (chatErr) {
        console.error(`[${MODULE_ID}] Failed to post damage roll to chat:`, chatErr);
    }

    await waitForDice3D(message?.id);

    bridge.send({
        type: 'roll_result',
        rollKind: 'damage',
        actorId: actor.id,
        label: weaponName,
        total: Number(roll.total ?? 0),
        formula: roll.formula,
        baseFormula: dmgInfo.formula,
        damageTypes: dmgInfo.typesText,
        damageTypeKeys: dmgInfo.typeKeys || [],
        isCritical,
        critBonus,
        diceBreakdown: diceParts
    });
}

export async function executeItemAction(bridge, actor, msg) {
    const sys = actor.system;
    const item = msg.itemId ? actor.items.get(msg.itemId) : null;
    const action = item ? getItemActionsArray(item).find(a => String(a.id ?? a._id ?? '') === String(msg.actionId)) : null;
    if (!item || !action) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Feedback.ActionNotFound')
        });
        return;
    }

    let spentHope = 0;
    let spentStress = 0;
    if (msg.spendActionCosts !== false && action.cost) {
        const rawCosts = Array.isArray(action.cost) ? action.cost : Object.values(action.cost);
        for (const c of rawCosts) {
            const val = Number(c?.value ?? 0);
            if (val <= 0) continue;
            if (c.key === 'hope') spentHope += val;
            else if (c.key === 'stress') spentStress += val;
        }
    }

    const curHope = Number(sys.resources?.hope?.value ?? 0);
    if (spentHope > 0 && curHope < spentHope) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Roll.NotEnoughHope', { need: spentHope, have: curHope })
        });
        return;
    }

    const actorUpdate = {};
    const costTags = [];
    if (spentHope > 0) {
        actorUpdate['system.resources.hope.value'] = Math.max(0, curHope - spentHope);
        costTags.push(loc('LAR_DH.Roll.SpendHope', { value: spentHope }));
    }
    if (spentStress > 0) {
        const curStress = Number(sys.resources?.stress?.value ?? 0);
        const maxStress = Number(sys.resources?.stress?.max ?? 6);
        actorUpdate['system.resources.stress.value'] = Math.min(maxStress, curStress + spentStress);
        costTags.push(loc('LAR_DH.Roll.AddStress', { value: spentStress }));
    }
    if (Object.keys(actorUpdate).length > 0) {
        await actor.update(actorUpdate);
    }

    const rollData = typeof item.system?.getRollData === 'function' ? item.system.getRollData() : actor.getRollData();
    const dmgInfo = extractAttackDamage(sys, action, rollData);
    const title = `${item.name}: ${action.name || loc('LAR_DH.Roll.Action')}`;

    if (dmgInfo.formula) {
        await executeDamageRoll(bridge, actor, {
            itemId: msg.itemId,
            actionId: msg.actionId,
            isCritical: false
        });
        return;
    }

    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `
            <div style="border:1px solid rgba(212,168,79,0.5);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;">
                <strong style="color:#f3e6c4;">${foundry.utils.escapeHTML(title)}</strong>
                ${costTags.length ? `<div style="font-size:11px;color:#fde047;margin-top:2px;">${foundry.utils.escapeHTML(costTags.join(' • '))}</div>` : ''}
                ${action.description ? `<div style="font-size:12px;margin-top:4px;">${action.description}</div>` : (item.system?.description ? `<div style="font-size:12px;margin-top:4px;">${item.system.description}</div>` : '')}
            </div>
        `
    });
    bridge.send({
        type: 'action_feedback',
        actorId: actor.id,
        level: 'success',
        message: costTags.length
            ? loc('LAR_DH.Feedback.ActionUsed', { name: action.name || item.name, costs: costTags.join(', ') })
            : loc('LAR_DH.Feedback.ActionSent', { name: action.name || item.name })
    });
}

export async function executeCustomRoll(bridge, actor, msg) {
    const allowedFaces = [4, 6, 8, 10, 12, 20, 100];
    const diceInput = msg.dice && typeof msg.dice === 'object' ? msg.dice : {};
    const parts = [];
    let totalDiceCount = 0;

    for (const faces of allowedFaces) {
        const count = Math.max(0, Math.min(20, Number.parseInt(diceInput[faces], 10) || 0));
        if (count > 0) {
            const clamped = Math.min(count, Math.max(0, 30 - totalDiceCount));
            if (clamped > 0) {
                parts.push(`${clamped}d${faces}`);
                totalDiceCount += clamped;
            }
        }
    }

    const flatBonus = Math.max(-99, Math.min(99, Number.parseInt(msg.flatBonus, 10) || 0));
    if (parts.length === 0) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Roll.SelectAtLeastOneDie')
        });
        return;
    }

    let formula = parts.join('+');
    if (flatBonus !== 0) {
        formula += flatBonus > 0 ? `+${flatBonus}` : `-${Math.abs(flatBonus)}`;
    }
    const label = String(msg.label || '').trim().slice(0, 60) || loc('LAR_DH.Roll.CustomPool');

    bridge.send({
        type: 'roll_started',
        actorId: actor.id,
        label
    });

    let roll;
    try {
        roll = new Roll(formula);
        await roll.evaluate();
    } catch (err) {
        console.error(`[${MODULE_ID}] Failed to evaluate custom roll (${formula}):`, err);
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Roll.FormulaError', { formula })
        });
        return;
    }

    const diceGroups = roll.dice.map(d => ({
        faces: Number(d.faces ?? 0),
        number: Number(d.number ?? 1),
        results: (d.results || []).map(r => Number(r.result ?? 0))
    }));
    const breakdownText = diceGroups.map(g => `${g.number}d${g.faces}: [${g.results.join(', ')}]`).join(' • ');

    const content = `
        <div style="border:1px solid rgba(56,189,248,0.5);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
                <strong style="font-size:13px;color:#bae6fd;">🎲 ${foundry.utils.escapeHTML(label)}</strong>
                <span style="font-size:11px;opacity:0.8;">${foundry.utils.escapeHTML(formula)}</span>
            </div>
            <div style="font-size:11px;opacity:0.9;">${foundry.utils.escapeHTML(breakdownText)}${flatBonus ? ` • ${loc('LAR_DH.Roll.Modifier')}: ${flatBonus > 0 ? '+' : ''}${flatBonus}` : ''}</div>
        </div>
    `;

    let message = null;
    try {
        message = await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content,
            sound: game.dice3d ? null : CONFIG.sounds.dice,
            rolls: [roll]
        });
    } catch (chatErr) {
        console.error(`[${MODULE_ID}] Failed to post custom roll to chat:`, chatErr);
    }

    await waitForDice3D(message?.id);

    bridge.send({
        type: 'roll_result',
        rollKind: 'custom',
        actorId: actor.id,
        label,
        total: Number(roll.total ?? 0),
        formula,
        diceGroups,
        flatBonus,
        diceBreakdown: breakdownText
    });
}

export async function executeDeathMove(bridge, actor, msg) {
    const move = String(msg.move || '');
    const sys = actor.system;
    const level = Number(sys.levelData?.level?.current ?? 1);

    if (move === 'blazeOfGlory') {
        await actor.createEmbeddedDocuments('ActiveEffect', [{
            name: loc('LAR_DH.Roll.BlazeTitle'),
            description: loc('LAR_DH.Roll.BlazeDesc'),
            img: 'icons/magic/life/heart-cross-strong-flame-purple-orange.webp',
            system: { changes: [{ key: 'system.rules.roll.guaranteedCritical', type: 'add', value: 'true' }] }
        }]);
        if (typeof actor.setDeathMoveDefeated === 'function') {
            await actor.setDeathMoveDefeated(CONFIG?.DH?.GENERAL?.defeatedConditionChoices?.dead?.id ?? 'dead');
        }
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `<div style="border:1px solid #f59e0b;border-radius:8px;padding:8px 10px;background:#1a1410;color:#fef3c7;"><strong>🔥 ${foundry.utils.escapeHTML(actor.name)}: ${loc('LAR_DH.Roll.BlazeTitle')}!</strong><div style="font-size:12px;margin-top:4px;">${loc('LAR_DH.Roll.BlazeChat')}</div></div>`
        });
        bridge.send({ type: 'action_feedback', actorId: actor.id, level: 'info', message: loc('LAR_DH.Roll.BlazeFeedback') });
        return;
    }

    if (move === 'avoidDeath') {
        bridge.send({ type: 'roll_started', actorId: actor.id, label: loc('LAR_DH.Roll.AvoidDeathLabel') });
        const roll = new Roll('1d12');
        await roll.evaluate();
        const val = Number(roll.total ?? 0);
        const gotScar = val <= level;
        let note = loc('LAR_DH.Roll.AvoidNoScar');
        if (gotScar) {
            const newScars = Number(sys.scars ?? 0) + 1;
            const maxHope = Number(sys.resources?.hope?.max ?? 6) + Number(sys.scars ?? 0);
            await actor.update({ 'system.scars': newScars });
            note = newScars >= maxHope
                ? loc('LAR_DH.Roll.AvoidEnd', { scars: newScars, maxHope })
                : loc('LAR_DH.Roll.AvoidScar', { scars: newScars });
        }
        const msgDoc = await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `<div style="border:1px solid #e04848;border-radius:8px;padding:8px 10px;background:#1a1214;color:#fecaca;"><strong>☠ ${foundry.utils.escapeHTML(actor.name)}: ${loc('LAR_DH.Roll.AvoidDeathTitle')}</strong><div style="font-size:12px;margin-top:4px;">${loc('LAR_DH.Roll.AvoidRollLine', { val, level, note: foundry.utils.escapeHTML(note) })}</div></div>`,
            sound: game.dice3d ? null : CONFIG.sounds.dice,
            rolls: [roll]
        });
        await waitForDice3D(msgDoc?.id);
        bridge.send({
            type: 'roll_result',
            rollKind: 'custom',
            actorId: actor.id,
            label: loc('LAR_DH.Roll.AvoidDeathTitle'),
            total: val,
            formula: '1d12',
            diceGroups: [{ faces: 12, number: 1, results: [val] }],
            flatBonus: 0,
            diceBreakdown: note
        });
        return;
    }

    if (move === 'riskItAll') {
        await executeDualityRoll(bridge, actor, {
            label: loc('LAR_DH.Roll.DeathMoveTitle'),
            traitKey: '',
            advantage: 0,
            flatBonus: 0,
            actionType: 'reaction'
        });
    }
}
