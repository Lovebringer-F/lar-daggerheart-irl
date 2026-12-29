// Localization, gold conversion, movement limits, and formula helpers.

import {
    MODULE_ID,
    FLAG_MOVE_LIMIT,
    FLAG_MOVES_REMAINING,
    DEFAULT_MOVE_LIMIT
} from './constants.js';

export function resolveAssetUrl(path, ignoreSubstr = '') {
    if (!path) return '';
    if (ignoreSubstr && path.includes(ignoreSubstr)) return '';
    if (/^(https?:|data:)/i.test(path)) return path;
    const clean = String(path).replace(/^\/+/, '');
    return `/foundry-asset?path=${encodeURIComponent(clean)}`;
}

export function stripHtml(html) {
    if (!html) return '';
    const prepared = String(html)
        .replace(/@[A-Za-z]+\[[^\]]+\]\{([^}]+)\}/g, '$1')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
        .replace(/<\/p>/gi, '\n')
        .replace(/<li[^>]*>/gi, '• ')
        .replace(/<\/li>/gi, '\n');
    const tmp = document.createElement('div');
    tmp.innerHTML = prepared;
    return (tmp.textContent || tmp.innerText || '')
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

export function loc(key, data = null) {
    try {
        if (data && typeof game?.i18n?.format === 'function' && game.i18n.has?.(key)) {
            return game.i18n.format(key, data);
        }
        if (typeof game?.i18n?.localize === 'function' && (!game.i18n.has || game.i18n.has(key))) {
            const val = game.i18n.localize(key);
            if (val && val !== key) return val;
        }
    } catch (_) {}
    return key;
}

export function plainTextToHtml(text) {
    const raw = String(text ?? '');
    if (!raw.trim()) return '';
    return raw
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map(line => `<p>${foundry.utils.escapeHTML(line) || '<br>'}</p>`)
        .join('');
}

export function detectGoldFields(actor) {
    const schemaFields = actor?.system?.schema?.getField?.('gold')?.fields;
    const rawGold = (schemaFields && typeof schemaFields === 'object')
        ? schemaFields
        : (actor?.system?.gold && typeof actor.system.gold === 'object' ? actor.system.gold : {});

    return {
        coins:    'coins' in rawGold ? 'coins' : ('coin' in rawGold ? 'coin' : null),
        handfuls: 'handfuls' in rawGold ? 'handfuls' : ('handful' in rawGold ? 'handful' : null),
        bags:     'bags' in rawGold ? 'bags' : ('bag' in rawGold ? 'bag' : null),
        chests:   'chests' in rawGold ? 'chests' : ('chest' in rawGold ? 'chest' : null)
    };
}

export function splitCoinsToDenominations(totalCoins) {
    const total = Math.max(0, Math.floor(Number(totalCoins) || 0));
    const chests = Math.floor(total / 1000);
    const remAfterChests = total % 1000;
    const bags = Math.floor(remAfterChests / 100);
    const remAfterBags = remAfterChests % 100;
    const handfuls = Math.floor(remAfterBags / 10);
    const coins = remAfterBags % 10;
    return { total, chests, bags, handfuls, coins };
}

export function readActorTotalCoins(actor) {
    const g = actor?.system?.gold;
    if (typeof g === 'number') return Math.max(0, Math.floor(g));
    if (!g || typeof g !== 'object') return 0;

    const keys = detectGoldFields(actor);
    const coins    = keys.coins    ? (Number(g[keys.coins] ?? 0) || 0) : 0;
    const handfuls = keys.handfuls ? (Number(g[keys.handfuls] ?? 0) || 0) : 0;
    const bags     = keys.bags     ? (Number(g[keys.bags] ?? 0) || 0) : 0;
    const chests   = keys.chests   ? (Number(g[keys.chests] ?? 0) || 0) : 0;

    return Math.max(0, Math.floor(coins + handfuls * 10 + bags * 100 + chests * 1000));
}

export function buildGoldPatchForActor(actor, totalCoins) {
    const total = Math.max(0, Math.floor(Number(totalCoins) || 0));
    const split = splitCoinsToDenominations(total);
    const keys = detectGoldFields(actor);
    const hasMulti = Boolean(keys.handfuls || keys.bags || keys.chests);

    const patch = {};
    if (hasMulti) {
        if (keys.chests)   patch[`system.gold.${keys.chests}`]   = split.chests;
        if (keys.bags)     patch[`system.gold.${keys.bags}`]     = split.bags;
        if (keys.handfuls) patch[`system.gold.${keys.handfuls}`] = split.handfuls;
        if (keys.coins)    patch[`system.gold.${keys.coins}`]    = split.coins;
    } else {
        patch[`system.gold.${keys.coins || 'coins'}`] = total;
    }
    return { patch, split, keys, hasMulti };
}

export function getActorMoveLimit(actor) {
    const raw = Number.parseInt(actor?.getFlag?.(MODULE_ID, FLAG_MOVE_LIMIT), 10);
    if (!Number.isFinite(raw) || raw < 1) return DEFAULT_MOVE_LIMIT;
    return Math.min(50, raw);
}

export function getActorMovesRemaining(actor) {
    const limit = getActorMoveLimit(actor);
    const raw = actor?.getFlag?.(MODULE_ID, FLAG_MOVES_REMAINING);
    if (raw === undefined || raw === null || raw === '') return limit;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return limit;
    return Math.max(0, Math.min(limit, parsed));
}

export function getFearState() {
    try {
        const fearKey = CONFIG?.DH?.SETTINGS?.gameSettings?.Resources?.Fear;
        const gmFear = fearKey ? Number(game.settings.get(CONFIG.DH.id, fearKey) ?? 0) : 0;
        const gmFearMax = Number(game.system?.settings?.homebrew?.maxFear ?? 12);
        return { gmFear, gmFearMax };
    } catch (err) {
        console.warn(`[${MODULE_ID}] Failed to read Fear setting:`, err);
        return { gmFear: 0, gmFearMax: 12 };
    }
}

export function getItemActionsArray(item) {
    if (!item?.system) return [];
    if (Array.isArray(item.system.actionsList)) return item.system.actionsList.filter(Boolean);
    const raw = item.system.actions;
    if (!raw) return [];
    if (typeof raw.values === 'function') return Array.from(raw.values()).filter(Boolean);
    if (Array.isArray(raw)) return raw.filter(Boolean);
    if (typeof raw === 'object') return Object.values(raw).filter(Boolean);
    return [];
}

export function extractAttackDamage(sys, attack, rollData) {
    const safeRollData = { ...(rollData || {}) };
    if (safeRollData.tier === undefined) {
        safeRollData.tier = Number(sys?.tier ?? Math.ceil((Number(sys?.levelData?.level?.current ?? 1) + 1) / 3)) || 1;
    }
    if (safeRollData.prof === undefined) {
        safeRollData.prof = Number(sys?.proficiency ?? 1) || 1;
    }

    let dmgEntry = attack?.damage?.main ?? null;
    if (!dmgEntry?.value && attack?.damage?.parts) {
        const rawParts = attack.damage.parts;
        const partsArr = typeof rawParts.values === 'function'
            ? Array.from(rawParts.values())
            : (Array.isArray(rawParts) ? rawParts : Object.values(rawParts));
        dmgEntry = partsArr.find(p => p && p.value) ?? null;
    }

    if (!dmgEntry?.value) {
        return { formula: '', typesText: '', typeKeys: [], display: '—', applyTo: '' };
    }

    const val = dmgEntry.value;
    let formula = '';
    try {
        if (val.custom?.enabled && val.custom?.formula) {
            formula = Roll.replaceFormulaData(String(val.custom.formula), safeRollData);
        } else if (typeof val.getFormula === 'function') {
            formula = Roll.replaceFormulaData(String(val.getFormula()), safeRollData);
        } else if (val.dice) {
            const mult = val.multiplier === 'prof'
                ? Number(safeRollData.prof ?? 1)
                : val.multiplier === 'tier'
                    ? Number(safeRollData.tier ?? 1)
                    : val.multiplier === 'cast'
                        ? Number(sys?.spellcastModifierTrait?.value ?? 1)
                        : '';
            const bonus = val.bonus ? (val.bonus > 0 ? `+${val.bonus}` : `${val.bonus}`) : '';
            formula = `${mult}${val.dice}${bonus}`;
        }
    } catch (err) {
        console.warn(`[${MODULE_ID}] Failed to parse damage formula:`, err);
    }

    formula = String(formula || '')
        .replace(/^\s*\+\s*/, '')
        .replace(/\s*\+\s*-\s*/g, ' - ')
        .trim();

    const rawTypes = dmgEntry.type ? Array.from(dmgEntry.type) : [];
    const typesText = rawTypes
        .map(t => {
            const abbr = CONFIG?.DH?.GENERAL?.damageTypes?.[t]?.abbreviation;
            return abbr ? game.i18n.localize(abbr) : t;
        })
        .filter(Boolean)
        .join('/');

    return {
        formula,
        typesText,
        typeKeys: rawTypes,
        display: [formula, typesText].filter(Boolean).join(' ') || '—',
        applyTo: String(dmgEntry.applyTo ?? '')
    };
}

export function calcCritDamageBonus(terms) {
    let bonus = 0;
    for (const term of terms || []) {
        if (term instanceof foundry.dice.terms.Die) {
            bonus += Number(term.number ?? 1) * Number(term.faces ?? 0);
        } else if (term?.roll?.terms) {
            bonus += calcCritDamageBonus(term.roll.terms);
        }
    }
    return bonus;
}

export function getTraitLabel(traitKey) {
    if (!traitKey) return '—';
    const key = CONFIG?.DH?.ACTOR?.traits?.[traitKey]?.label
        || CONFIG?.DH?.ACTOR?.abilities?.[traitKey]?.label
        || `DAGGERHEART.CONFIG.Traits.${traitKey}.name`;
    const locVal = game.i18n.localize(key);
    if (locVal && locVal !== key) return locVal;
    const modKey = `LAR_DH.Traits.${traitKey}`;
    const modVal = loc(modKey);
    return modVal !== modKey ? modVal : traitKey;
}

export async function waitForDice3D(messageId, timeoutMs = 6500) {
    if (!game.dice3d || !messageId) return;
    try {
        await Promise.race([
            game.dice3d.waitFor3DAnimationByMessageID(messageId),
            new Promise(resolve => setTimeout(resolve, timeoutMs))
        ]);
    } catch (err) {
        console.warn(`[${MODULE_ID}] Error waiting for Dice So Nice!:`, err);
    }
}

export function getBurdenLabel(burden) {
    if (!burden) return '';
    const key = CONFIG?.DH?.GENERAL?.burden?.[burden]?.label;
    if (key) {
        const loc = game.i18n.localize(key);
        if (loc && loc !== key) return loc;
    }
    return burden === 'twoHanded' ? 'Двуручное' : (burden === 'oneHanded' ? 'Одноручное' : String(burden));
}

export function extractItemFeaturesList(item, isArmor = false) {
    const raw = item?.system?.itemFeatures;
    if (!raw || typeof raw !== 'object') return [];
    let dict = {};
    try {
        dict = isArmor
            ? (CONFIG?.DH?.ITEM?.allArmorFeatures?.() ?? {})
            : (CONFIG?.DH?.ITEM?.allWeaponFeatures?.() ?? {});
    } catch (_) {}

    const list = [];
    for (const [k, entry] of Object.entries(raw)) {
        const key = entry?.value || k;
        const def = dict[key];
        const rawLabel = def?.label || entry?.label || key;
        const label = rawLabel ? game.i18n.localize(String(rawLabel)) : String(key);
        const rawDesc = def?.description || entry?.description || '';
        const locDesc = rawDesc ? game.i18n.localize(String(rawDesc)) : '';
        list.push({
            name: label || String(key),
            description: locDesc ? stripHtml(locDesc) : ''
        });
    }
    return list;
}
