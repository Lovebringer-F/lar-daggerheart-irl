// Serializes Daggerheart character documents for the web companion.

import { MODULE_ID } from './constants.js';
import {
    resolveAssetUrl,
    stripHtml,
    loc,
    splitCoinsToDenominations,
    readActorTotalCoins,
    getActorMoveLimit,
    getActorMovesRemaining,
    getItemActionsArray,
    extractAttackDamage,
    getTraitLabel,
    getBurdenLabel,
    extractItemFeaturesList
} from './utils.js';
import { rangeOverlays } from './movement.js';
import { serializeSpecialResources } from './special-resources.js';

export function serializeItemActions(actor, item) {
    const sys = actor.system;
    const rawActions = getItemActionsArray(item);
    const rollData = typeof item.system?.getRollData === 'function'
        ? item.system.getRollData()
        : (actor.getRollData ? actor.getRollData() : {});

    return rawActions
        .filter(a => a && !a.isGrouped)
        .map(a => {
            const id = String(a.id ?? a._id ?? '');
            const type = String(a.type ?? 'effect');
            const rollType = String(a.roll?.type ?? '');
            const rawTrait = String(a.roll?.trait ?? '');

            let resolvedTrait = '';
            if (rawTrait && typeof sys.resolveTrait === 'function') {
                resolvedTrait = sys.resolveTrait(rawTrait) ?? rawTrait;
            } else {
                resolvedTrait = rawTrait;
            }
            if ((rollType === 'spellcast' || resolvedTrait === 'spellcast') && sys.spellcastModifierTrait?.key) {
                resolvedTrait = sys.spellcastModifierTrait.key;
            }

            const rangeKey = a.range ?? '';
            const rangeLabelKey = CONFIG?.DH?.GENERAL?.range?.[rangeKey]?.label;
            const rangeText = rangeLabelKey ? game.i18n.localize(rangeLabelKey) : (rangeKey || '');

            const dmg = extractAttackDamage(sys, a, rollData);
            const rawCosts = Array.isArray(a.cost) ? a.cost : (a.cost ? Object.values(a.cost) : []);
            const costs = rawCosts
                .filter(c => c && c.key && Number(c.value) > 0)
                .map(c => ({
                    key: String(c.key),
                    value: Number(c.value),
                    label: c.key === 'hope' ? 'Надежда'
                        : c.key === 'stress' ? 'Стресс'
                            : c.key === 'hitPoints' ? 'Раны'
                                : c.key === 'armor' ? 'Броня'
                                    : c.key === 'resource' ? 'Жетон' : String(c.key)
                }));

            const isSpellcast = rollType === 'spellcast';
            const isAttack = type === 'attack' || rollType === 'attack';
            const hasRoll = isAttack || isSpellcast || rollType === 'trait' || rollType === 'reaction';
            const traitLabel = isSpellcast
                ? (resolvedTrait ? `Закл. (${getTraitLabel(resolvedTrait)})` : 'Заклинание')
                : (resolvedTrait ? getTraitLabel(resolvedTrait) : '');

            const defaultName = isSpellcast
                ? (game.i18n.lang?.startsWith('en') ? 'Cast' : 'Сотворить')
                : isAttack
                    ? (game.i18n.lang?.startsWith('en') ? 'Attack' : 'Атака')
                    : type === 'healing'
                        ? (game.i18n.lang?.startsWith('en') ? 'Heal' : 'Исцелить')
                        : type === 'damage'
                            ? loc('LAR_DH.Roll.DamageTitle')
                            : (game.i18n.lang?.startsWith('en') ? 'Use' : 'Применить');

            return {
                id,
                name: String(a.name || defaultName),
                type,
                rollType,
                isSpellcast,
                isAttack,
                hasRoll,
                traitKey: resolvedTrait || '',
                traitLabel,
                rangeKey: String(rangeKey || ''),
                range: rangeText,
                damage: dmg.display !== '—' ? dmg.display : '',
                damageFormula: dmg.formula,
                damageTypes: dmg.typesText,
                damageTypeKeys: dmg.typeKeys,
                applyTo: dmg.applyTo,
                actionType: a.actionType === 'reaction' ? 'reaction' : 'action',
                costs,
                description: stripHtml(a.description ?? '')
            };
        });
}

export function serializeFeatureGroups(actor) {
    const sys = actor.system;
    const allFeatures = actor.itemTypes?.feature ?? actor.items.filter(i => i.type === 'feature');
    const isAvailable = (item) => {
        try {
            if (typeof sys.isItemAvailable !== 'function') return true;
            return sys.isItemAvailable(item) !== false;
        } catch (_) {
            return true;
        }
    };

    const serializeFeatureItem = (item) => {
        const fSys = item.system ?? {};
        const formKey = String(fSys.featureForm ?? 'passive');
        const formCfgKey = CONFIG?.DH?.ITEM?.featureForm?.[formKey]?.label
            ?? CONFIG?.DH?.ITEM?.featureForm?.[formKey];
        const localizedForm = typeof formCfgKey === 'string' ? game.i18n.localize(formCfgKey) : '';
        const formFallback = formKey === 'passive' ? 'Пассивное'
            : formKey === 'action' ? 'Действие'
                : formKey === 'reaction' ? 'Реакция'
                    : formKey === 'evolution' ? 'Эволюция' : formKey;

        let resource = null;
        const rawRes = fSys.resource;
        if (rawRes && (rawRes.type || typeof rawRes.value === 'number' || Number(rawRes.max) > 0)) {
            resource = {
                type: String(rawRes.type ?? 'simple'),
                value: Number(rawRes.value ?? 0),
                max: Number(rawRes.max ?? 0),
                label: rawRes.label ? game.i18n.localize(rawRes.label) : ''
            };
        }

        return {
            id: item.id,
            name: item.name,
            img: resolveAssetUrl(item.img, 'stars-stack.svg'),
            featureForm: formKey,
            featureFormLabel: (localizedForm && localizedForm !== formCfgKey) ? localizedForm : formFallback,
            description: stripHtml(fSys.description ?? ''),
            resource,
            actions: serializeItemActions(actor, item)
        };
    };

    const { value: classItem, subclass } = sys.class ?? {};
    const { value: multiclass, subclass: multiSubclass } = sys.multiclass ?? {};
    const rawAnchors = [
        ...(actor.itemTypes?.transformation ?? actor.items.filter(i => i.type === 'transformation')),
        sys.ancestry,
        ...actor.items.filter(i => i.type === 'ancestry'),
        sys.community,
        ...actor.items.filter(i => i.type === 'community'),
        classItem,
        ...actor.items.filter(i => i.type === 'class'),
        subclass,
        ...actor.items.filter(i => i.type === 'subclass'),
        multiclass,
        multiSubclass
    ].filter(Boolean);

    const anchorItems = [];
    const seenAnchorIds = new Set();
    for (const a of rawAnchors) {
        if (!a?.id || seenAnchorIds.has(a.id)) continue;
        seenAnchorIds.add(a.id);
        anchorItems.push(a);
    }

    const groups = [];
    const assignedIds = new Set();

    const typeLabelsRu = {
        ancestry: loc('LAR_DH.Groups.ancestry'),
        community: loc('LAR_DH.Groups.community'),
        class: loc('LAR_DH.Groups.class'),
        subclass: loc('LAR_DH.Groups.subclass'),
        multiclass: loc('LAR_DH.Groups.multiclass'),
        multiclassSubclass: loc('LAR_DH.Groups.multiclassSubclass'),
        transformation: loc('LAR_DH.Groups.transformation'),
        companion: loc('LAR_DH.Groups.companion'),
        feature: loc('LAR_DH.Groups.feature')
    };

    for (const anchor of anchorItems) {
        const candidateMap = new Map();

        try {
            if (typeof anchor.system?.getLinkedItems === 'function') {
                const linked = anchor.system.getLinkedItems() || [];
                for (const i of linked) {
                    if (i && i.type === 'feature' && i.id) candidateMap.set(i.id, i);
                }
            }
        } catch (err) {
            console.warn(`[${MODULE_ID}] getLinkedItems failed for ${anchor.name}:`, err);
        }

        for (const f of allFeatures) {
            const gId = f.system?.granter?.id || f.system?.granterItem?.id || '';
            if (gId && gId === anchor.id) {
                candidateMap.set(f.id, f);
            }
        }

        const rawAnchorFeatures = anchor.system?.features;
        if (rawAnchorFeatures) {
            const arr = typeof rawAnchorFeatures.values === 'function'
                ? Array.from(rawAnchorFeatures.values())
                : (Array.isArray(rawAnchorFeatures) ? rawAnchorFeatures : Object.values(rawAnchorFeatures));
            for (const entry of arr) {
                if (!entry) continue;
                const refUuid = typeof entry === 'string' ? entry : (entry.uuid || entry.itemUuid || entry.item?.uuid || '');
                const refId = entry.id || entry._id || '';
                const matched = allFeatures.find(f =>
                    (refId && f.id === refId) ||
                    (refUuid && (f.uuid === refUuid || f._stats?.compendiumSource === refUuid || f.sourceUuid === refUuid))
                );
                if (matched) {
                    candidateMap.set(matched.id, matched);
                }
            }
        }

        const values = Array.from(candidateMap.values())
            .filter(i => !assignedIds.has(i.id) && isAvailable(i))
            .map(i => {
                assignedIds.add(i.id);
                return serializeFeatureItem(i);
            });

        if (!values.length) continue;

        const gType = anchor.system?.isMulticlass
            ? (anchor.type === 'class' ? 'multiclass' : 'multiclassSubclass')
            : anchor.type;
        const typeTitle = typeLabelsRu[gType] || gType;

        groups.push({
            id: `grp-${anchor.id}`,
            title: `${typeTitle} — ${anchor.name}`,
            groupType: gType,
            items: values
        });
    }

    const fallbackBuckets = new Map();
    for (const f of allFeatures) {
        if (assignedIds.has(f.id) || !isAvailable(f)) continue;
        const gType = String(f.system?.granter?.type || 'feature');
        const bucketKey = typeLabelsRu[gType] ? gType : 'feature';
        if (!fallbackBuckets.has(bucketKey)) fallbackBuckets.set(bucketKey, []);
        fallbackBuckets.get(bucketKey).push(serializeFeatureItem(f));
        assignedIds.add(f.id);
    }

    const bucketOrder = ['transformation', 'ancestry', 'community', 'class', 'subclass', 'companion', 'feature'];
    for (const key of bucketOrder) {
        const items = fallbackBuckets.get(key);
        if (!items?.length) continue;
        groups.push({
            id: `grp-fallback-${key}`,
            title: typeLabelsRu[key] || loc('LAR_DH.Groups.feature'),
            groupType: key,
            items
        });
    }

    return groups;
}

export function serializeStatuses(actor) {
    let dhConditions = {};
    try {
        dhConditions = typeof CONFIG?.DH?.GENERAL?.conditions === 'function'
            ? CONFIG.DH.GENERAL.conditions()
            : (CONFIG?.DH?.GENERAL?.conditions ?? {});
    } catch (_) {}

    const condLabelsRu = {
        vulnerable: loc('LAR_DH.Conditions.vulnerable'),
        hidden: loc('LAR_DH.Conditions.hidden'),
        restrained: loc('LAR_DH.Conditions.restrained'),
        deathMove: loc('LAR_DH.Conditions.deathMove'),
        defeated: loc('LAR_DH.Conditions.defeated'),
        unconscious: loc('LAR_DH.Conditions.unconscious'),
        dead: loc('LAR_DH.Conditions.dead')
    };

    const localizeSafe = (key, fallback = '') => {
        if (!key) return fallback;
        const v = game.i18n.localize(key);
        return (v && v !== key) ? v : (fallback || key);
    };

    const activeEffects = [];
    const seenStatusIds = new Set();

    for (const eff of (actor.effects ?? [])) {
        if (eff.disabled) continue;
        const statusId = Array.from(eff.statuses ?? [])[0] || '';
        if (statusId) seenStatusIds.add(statusId);
        const condDef = statusId ? dhConditions[statusId] : null;
        activeEffects.push({
            id: eff.id,
            statusId,
            name: eff.name || localizeSafe(condDef?.name, condLabelsRu[statusId] || statusId),
            img: resolveAssetUrl(eff.img || condDef?.img || ''),
            description: stripHtml(eff.description || localizeSafe(condDef?.description, ''))
        });
    }

    for (const statusId of Array.from(actor.statuses ?? [])) {
        if (seenStatusIds.has(statusId)) continue;
        const condDef = dhConditions[statusId];
        activeEffects.push({
            id: `status-${statusId}`,
            statusId,
            name: localizeSafe(condDef?.name, condLabelsRu[statusId] || statusId),
            img: resolveAssetUrl(condDef?.img || ''),
            description: stripHtml(localizeSafe(condDef?.description, ''))
        });
        seenStatusIds.add(statusId);
    }

    const toggleKeys = ['vulnerable', 'hidden', 'restrained'];
    const toggleableConditions = toggleKeys.map(key => {
        const def = dhConditions[key] ?? {};
        return {
            id: key,
            name: localizeSafe(def.name, condLabelsRu[key] || key),
            img: resolveAssetUrl(def.img || ''),
            description: stripHtml(localizeSafe(def.description, '')),
            active: seenStatusIds.has(key)
        };
    });

    return { statuses: activeEffects, toggleableConditions };
}

export function serializeCharacter(actor, allowedSet) {
    const sys = actor.system;
    const traits = {};
    for (const key of ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge']) {
        const t = sys.traits?.[key];
        traits[key] = {
            value: Number(t?.value ?? 0),
            tierMarked: Boolean(t?.tierMarked)
        };
    }

    const formatAttackEntry = (id, name, attack, rollData, isUnarmed = false, isSecondary = false, meta = {}) => {
        const rawTrait = attack?.roll?.trait ?? '';
        const resolvedTrait = (rawTrait && typeof sys.resolveTrait === 'function')
            ? (sys.resolveTrait(rawTrait) ?? rawTrait)
            : rawTrait;
        const traitText = resolvedTrait ? getTraitLabel(resolvedTrait) : '—';

        const rangeKey = attack?.range ?? '';
        const rangeLabelKey = CONFIG?.DH?.GENERAL?.range?.[rangeKey]?.label;
        const rangeText = rangeLabelKey ? game.i18n.localize(rangeLabelKey) : (rangeKey || '—');

        const dmg = extractAttackDamage(sys, attack, rollData);

        return {
            id,
            name,
            traitKey: resolvedTrait || '',
            trait: traitText,
            rangeKey: String(rangeKey || ''),
            range: rangeText,
            damage: dmg.display,
            damageFormula: dmg.formula,
            damageTypes: dmg.typesText,
            damageTypeKeys: dmg.typeKeys,
            isUnarmed,
            isSecondary,
            equipped: isUnarmed ? true : Boolean(meta.equipped),
            burden: String(meta.burden ?? ''),
            burdenLabel: getBurdenLabel(meta.burden ?? ''),
            tier: Number(meta.tier ?? 1) || 1
        };
    };

    const weapons = [];
    const equippedWeapons = actor.items
        .filter(i => i.type === 'weapon' && i.system?.equipped)
        .sort((a, b) => (a.system?.secondary ? 1 : 0) - (b.system?.secondary ? 1 : 0));

    if (equippedWeapons.length > 0) {
        for (const w of equippedWeapons) {
            const rollData = typeof w.system?.getRollData === 'function' ? w.system.getRollData() : actor.getRollData();
            weapons.push(formatAttackEntry(w.id, w.name, w.system?.attack, rollData, false, Boolean(w.system?.secondary), {
                equipped: true,
                burden: w.system?.burden ?? 'oneHanded',
                tier: w.system?.tier ?? 1
            }));
        }
    } else if (sys.usesUnarmed && sys.attack) {
        weapons.push(formatAttackEntry('unarmed', sys.attack.name || loc('LAR_DH.Roll.Unarmed'), sys.attack, actor.getRollData(), true, false));
    }

    const inventorySortRank = (item) => {
        if (item.type === 'weapon') return item.system?.equipped ? (item.system?.secondary ? 1 : 0) : 3;
        if (item.type === 'armor') return item.system?.equipped ? 2 : 4;
        if (item.type === 'consumable') return 5;
        return 6;
    };

    const inventory = actor.items
        .filter(i => ['weapon', 'armor', 'consumable', 'loot'].includes(i.type))
        .sort((a, b) => {
            const diff = inventorySortRank(a) - inventorySortRank(b);
            return diff !== 0 ? diff : (Number(a.sort ?? 0) - Number(b.sort ?? 0));
        })
        .map(item => {
            const iSys = item.system ?? {};
            const candidatePrice = iSys.price ?? iSys.gold ?? null;
            const parsedPrice = (typeof candidatePrice === 'number' || typeof candidatePrice === 'string') ? Number(candidatePrice) : 0;
            const price = Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.floor(parsedPrice) : 0;

            if (item.type === 'weapon') {
                const rollData = typeof iSys.getRollData === 'function' ? iSys.getRollData() : actor.getRollData();
                const atk = formatAttackEntry(item.id, item.name, iSys.attack, rollData, false, Boolean(iSys.secondary), {
                    equipped: Boolean(iSys.equipped),
                    burden: iSys.burden ?? 'oneHanded',
                    tier: iSys.tier ?? 1
                });
                return {
                    id: item.id,
                    name: item.name,
                    img: resolveAssetUrl(item.img),
                    qty: 1,
                    itemType: 'weapon',
                    type: 'Оружие',
                    equipped: Boolean(iSys.equipped),
                    secondary: Boolean(iSys.secondary),
                    burden: atk.burden,
                    burdenLabel: atk.burdenLabel,
                    tier: atk.tier,
                    traitKey: atk.traitKey,
                    trait: atk.trait,
                    rangeKey: atk.rangeKey,
                    range: atk.range,
                    damage: atk.damage,
                    damageFormula: atk.damageFormula,
                    damageTypes: atk.damageTypes,
                    damageTypeKeys: atk.damageTypeKeys,
                    price,
                    features: extractItemFeaturesList(item, false),
                    description: stripHtml(iSys.description ?? '')
                };
            }

            if (item.type === 'armor') {
                const baseScore = Number(iSys.baseScore ?? iSys.score ?? iSys.armor?.max ?? iSys.armorScore ?? 0) || 0;
                const thMajor = Number(iSys.baseThresholds?.major ?? iSys.thresholds?.major ?? 0) || 0;
                const thSevere = Number(iSys.baseThresholds?.severe ?? iSys.thresholds?.severe ?? 0) || 0;
                return {
                    id: item.id,
                    name: item.name,
                    img: resolveAssetUrl(item.img),
                    qty: 1,
                    itemType: 'armor',
                    type: 'Броня',
                    equipped: Boolean(iSys.equipped),
                    tier: Number(iSys.tier ?? 1) || 1,
                    armorScore: baseScore,
                    thresholds: (thMajor || thSevere) ? { major: thMajor, severe: thSevere } : null,
                    price,
                    features: extractItemFeaturesList(item, true),
                    description: stripHtml(iSys.description ?? '')
                };
            }

            return {
                id: item.id,
                name: item.name,
                img: resolveAssetUrl(item.img),
                qty: Number(iSys.quantity ?? 1),
                itemType: item.type,
                type: item.type === 'consumable' ? 'Расходник' : 'Предмет',
                equipped: false,
                price,
                description: stripHtml(iSys.description ?? '')
            };
        });

    const allDomains = CONFIG?.DH?.DOMAIN?.allDomains?.() ?? {};
    const cardTypes = CONFIG?.DH?.DOMAIN?.cardTypes ?? {};
    const sortedCards = sys.domainCards?.total
        ?? actor.items.filter(i => i.type === 'domainCard').sort((a, b) => a.sort - b.sort);

    const domainCards = sortedCards.map(card => {
        const cSys = card.system;
        const dMeta = allDomains[cSys.domain] ?? {};
        const typeLabelKey = cardTypes[cSys.type]?.label;
        const typeLabel = typeLabelKey ? game.i18n.localize(typeLabelKey) : (cSys.type || '');
        const domainLabel = cSys.domainLabel
            || (dMeta.label ? game.i18n.localize(dMeta.label) : (cSys.domain || ''));

        let resource = null;
        const rawRes = cSys.resource;
        if (rawRes && (rawRes.type || typeof rawRes.value === 'number' || Number(rawRes.max) > 0)) {
            resource = {
                type: String(rawRes.type ?? 'simple'),
                value: Number(rawRes.value ?? 0),
                max: Number(rawRes.max ?? 0),
                label: rawRes.label ? game.i18n.localize(rawRes.label) : ''
            };
        }

        return {
            id: card.id,
            name: card.name,
            img: resolveAssetUrl(card.img, 'card-play.svg'),
            domain: String(cSys.domain ?? ''),
            domainLabel,
            domainColor: dMeta.color ?? '#d4a84f',
            type: String(cSys.type ?? 'ability'),
            typeLabel,
            level: Number(cSys.level ?? 1),
            recallCost: Number(cSys.recallCost ?? 0),
            inVault: Boolean(cSys.inVault),
            vaultActive: Boolean(cSys.vaultActive),
            loadoutIgnore: Boolean(cSys.loadoutIgnore),
            description: stripHtml(cSys.description ?? ''),
            resource,
            actions: serializeItemActions(actor, card)
        };
    });

    const maxLoadoutBase = Number(game.system?.settings?.homebrew?.maxLoadout ?? 5);
    const maxLoadoutBonus = Number(sys.bonuses?.maxLoadout ?? 0);
    const loadoutMax = Math.max(1, maxLoadoutBase + maxLoadoutBonus);
    const loadoutCount = Number(sys.loadoutSlot?.current ?? domainCards.filter(c => !c.inVault).length);

    const experiences = Object.entries(sys.experiences ?? {}).map(([id, exp]) => ({
        id,
        name: exp?.name ?? '',
        value: Number(exp?.value ?? 0),
        description: exp?.description ?? ''
    }));

    const featureGroups = serializeFeatureGroups(actor);
    const specialResources = serializeSpecialResources(actor);
    const { statuses, toggleableConditions } = serializeStatuses(actor);

    const goldTotal = readActorTotalCoins(actor);
    const goldSplit = splitCoinsToDenominations(goldTotal);
    const moveMax = getActorMoveLimit(actor);
    const moveRemaining = getActorMovesRemaining(actor);

    return {
        id: actor.id,
        enabledForPlayers: allowedSet.has(actor.id),
        name: actor.name,
        img: resolveAssetUrl(actor.img, 'mystery-man'),
        initials: actor.name.split(/\s+/).map(p => p[0] || '').join('').slice(0, 2).toUpperCase(),
        level: Number(sys.levelData?.level?.current ?? sys.levelData?.level?.changed ?? 1),
        proficiency: Number(sys.proficiency ?? 1),
        className: sys.class?.value?.name ?? loc('LAR_DH.Menu.Characters.NoClass'),
        subclass: sys.class?.subclass?.name ?? '',
        community: sys.community?.name ?? '',
        ancestry: sys.ancestry?.name ?? '',
        spellcastingTrait: sys.spellcastModifierTrait?.key ?? null,
        evasion: Number(sys.evasion ?? 10),
        damageThresholds: {
            major: Number(sys.damageThresholds?.major ?? 0),
            severe: Number(sys.damageThresholds?.severe ?? 0)
        },
        traits,
        resources: {
            hitPoints: {
                value: Number(sys.resources?.hitPoints?.value ?? 0),
                max: Number(sys.resources?.hitPoints?.max ?? 6)
            },
            armorScore: {
                value: Number(sys.armorScore?.value ?? 0),
                max: Number(sys.armorScore?.max ?? 0)
            },
            stress: {
                value: Number(sys.resources?.stress?.value ?? 0),
                max: Number(sys.resources?.stress?.max ?? 6)
            },
            hope: {
                value: Number(sys.resources?.hope?.value ?? 0),
                max: Number(sys.resources?.hope?.max ?? 6)
            }
        },
        scars: Number(sys.scars ?? 0),
        specialResources,
        experiences,
        weapons,
        domainCards,
        featureGroups,
        statuses,
        toggleableConditions,
        deathMoveViable: Boolean(sys.deathMoveViable),
        rangesActive: rangeOverlays.has(actor.id),
        movement: {
            remaining: moveRemaining,
            max: moveMax,
            feetPerStep: 5
        },
        loadoutLimit: {
            current: loadoutCount,
            max: loadoutMax,
            available: sys.loadoutSlot ? Boolean(sys.loadoutSlot.available) : loadoutCount < loadoutMax
        },
        gold: {
            coins: goldTotal,
            total: goldTotal,
            breakdown: {
                chests: goldSplit.chests,
                bags: goldSplit.bags,
                handfuls: goldSplit.handfuls,
                coins: goldSplit.coins
            }
        },
        inventory,
        notes: stripHtml(sys.biography?.connections ?? '')
    };
}
