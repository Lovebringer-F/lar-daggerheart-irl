// Application state, storage helpers, demo data, and responsive slots.

const FOUNDRY_RESOURCE_PATHS = {
    hitPoints:  'system.resources.hitPoints.value',
    stress:     'system.resources.stress.value',
    hope:       'system.resources.hope.value',
    armorScore: 'system.armorScore.value'
};

const expandedItemIds = new Set();
const expandedCardIds = new Set();
const expandedFeatureIds = new Set();
const expandedStatusIds = new Set();
const TRAY_FACES = [4, 6, 8, 10, 12, 20, 100];

function safeStorageGet(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
function safeStorageSet(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
function safeStorageRemove(k) { try { localStorage.removeItem(k); } catch (_) {} }
function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }

function splitCoins(totalCoins) {
    const total = Math.max(0, Math.floor(Number(totalCoins) || 0));
    const chests = Math.floor(total / 1000);
    const rem1 = total % 1000;
    const bags = Math.floor(rem1 / 100);
    const rem2 = rem1 % 100;
    const handfuls = Math.floor(rem2 / 10);
    const coins = rem2 % 10;
    return { total, chests, bags, handfuls, coins };
}

function formatGoldSummary(totalCoins) {
    const s = splitCoins(totalCoins);
    const parts = [];
    if (s.chests > 0) parts.push(`${s.chests} ${t('gold.uChest')}`);
    if (s.bags > 0) parts.push(`${s.bags} ${t('gold.uBag')}`);
    if (s.handfuls > 0) parts.push(`${s.handfuls} ${t('gold.uHandful')}`);
    if (s.coins > 0 || parts.length === 0) parts.push(`${s.coins} ${t('gold.uCoin')}`);
    return parts.join(' • ');
}

function getActorMovement(actor) {
    const m = actor?.movement;
    const max = Math.max(1, Number(m?.max ?? 6) || 6);
    const remRaw = m?.remaining;
    const remaining = (remRaw === undefined || remRaw === null || Number.isNaN(Number(remRaw)))
        ? max
        : Math.max(0, Math.min(max, Math.floor(Number(remRaw))));
    const feetPerStep = Math.max(1, Number(m?.feetPerStep ?? 5) || 5);
    return { remaining, max, feetPerStep };
}

function getPrimaryWeapon(actor) {
    const list = Array.isArray(actor?.weapons) ? actor.weapons : [];
    if (!list.length) return null;
    return list.find(w => !w.isSecondary && !w.isUnarmed)
        || list.find(w => !w.isSecondary)
        || list[0];
}

const DEFAULT_DEMO_STATE = {
    gmFear: 4,
    gmFearMax: 12,
    actors: [
        {
            id: 'actor-kaelen',
            enabledForPlayers: true,
            name: 'Каэлен Вейн',
            img: '',
            initials: 'КВ',
            level: 2,
            proficiency: 2,
            className: 'Следопыт',
            subclass: 'Странник',
            community: 'Странствующий',
            ancestry: 'Эльф',
            spellcastingTrait: 'agility',
            evasion: 12,
            damageThresholds: { major: 8, severe: 16 },
            traits: {
                agility:   { value: 2, tierMarked: true },
                strength:  { value: 0, tierMarked: false },
                finesse:   { value: 1, tierMarked: false },
                instinct:  { value: 1, tierMarked: true },
                presence:  { value: -1, tierMarked: false },
                knowledge: { value: 0, tierMarked: false }
            },
            resources: {
                hitPoints:  { value: 1, max: 6 },
                armorScore: { value: 1, max: 3 },
                stress:     { value: 2, max: 6 },
                hope:       { value: 3, max: 6 }
            },
            scars: 1,
            experiences: [
                { id: 'e1', name: 'Охотник на теней', value: 2, description: 'Выслеживание и засады в темноте' },
                { id: 'e2', name: 'Тихая поступь в руинах', value: 2, description: '' }
            ],
            weapons: [
                { id: 'w1', name: 'Длинный лук из тиса', traitKey: 'agility', trait: 'Проворность', range: 'Дальняя', damage: '2d8+3 физ.', damageFormula: '2d8+3', damageTypes: 'физ.', isSecondary: false, equipped: true, burden: 'twoHanded', burdenLabel: 'Двуручное', tier: 1 }
            ],
            featureGroups: [
                {
                    id: 'grp-class',
                    title: 'Класс — Следопыт',
                    groupType: 'class',
                    items: [
                        { id: 'f1', name: 'Фокус следопыта', img: '', featureForm: 'action', featureFormLabel: 'Действие', description: 'Потратьте 1 Надежду при атаке, чтобы объявить цель своей добычей. Пока цель жива, вы знаете её точное направление.', resource: null, actions: [] }
                    ]
                },
                {
                    id: 'grp-ancestry',
                    title: 'Происхождение (Наследие) — Эльф',
                    groupType: 'ancestry',
                    items: [
                        { id: 'f2', name: 'Быстрый транс', img: '', featureForm: 'passive', featureFormLabel: 'Пассивное', description: 'Во время привала вы можете погрузиться в транс и выбрать один дополнительный ход отдыха.', resource: null, actions: [] }
                    ]
                }
            ],
            statuses: [],
            toggleableConditions: [
                { id: 'vulnerable', name: 'Уязвимость', img: '', description: 'Броски против вас совершаются с преимуществом.', active: false },
                { id: 'hidden', name: 'Скрытность', img: '', description: 'Враги не видят вас до первого раскрытия.', active: false },
                { id: 'restrained', name: 'Обездвижен', img: '', description: 'Вы не можете перемещаться по карте.', active: false }
            ],
            deathMoveViable: false,
            rangesActive: false,
            movement: { remaining: 6, max: 6, feetPerStep: 5 },
            loadoutLimit: { current: 2, max: 5, available: true },
            domainCards: [
                {
                    id: 'dc1',
                    name: 'Кошачье изящество',
                    img: '',
                    domain: 'grace',
                    domainLabel: 'Изящество',
                    domainColor: '#e05a9a',
                    type: 'ability',
                    typeLabel: 'Способность',
                    level: 1,
                    recallCost: 1,
                    inVault: false,
                    loadoutIgnore: false,
                    description: 'Потратьте 1 Надежду, чтобы совершить прыжок, кувырок или манёвр через врага с преимуществом на Проворность.',
                    resource: null,
                    actions: [
                        { id: 'dca1', name: 'Акробатика', type: 'trait', rollType: 'trait', isSpellcast: false, isAttack: false, hasRoll: true, traitKey: 'agility', traitLabel: 'Проворность', range: '', damage: '', damageFormula: '', damageTypes: '', actionType: 'action', costs: [{ key: 'hope', value: 1, label: 'Надежда' }], description: '' }
                    ]
                },
                {
                    id: 'dc2',
                    name: 'Отмеченная добыча',
                    img: '',
                    domain: 'bone',
                    domainLabel: 'Кость',
                    domainColor: '#9ca3af',
                    type: 'ability',
                    typeLabel: 'Способность',
                    level: 1,
                    recallCost: 0,
                    inVault: false,
                    loadoutIgnore: false,
                    description: 'Поставьте метку на цель в поле зрения. Вы знаете её точное направление и получаете бонус к следующему урону по ней.',
                    resource: { type: 'simple', value: 2, max: 3, label: 'Метки' },
                    actions: []
                },
                {
                    id: 'dc3',
                    name: 'Вихрь клинков',
                    img: '',
                    domain: 'blade',
                    domainLabel: 'Клинок',
                    domainColor: '#dc2626',
                    type: 'ability',
                    typeLabel: 'Способность',
                    level: 2,
                    recallCost: 2,
                    inVault: true,
                    loadoutIgnore: false,
                    description: 'Отметьте 1 Стресс, чтобы атаковать всех противников в Ближней дистанции одним броском Искусности.',
                    resource: null,
                    actions: [
                        { id: 'dca3', name: 'Вихревая атака', type: 'attack', rollType: 'attack', isSpellcast: false, isAttack: true, hasRoll: true, traitKey: 'finesse', traitLabel: 'Искусность', range: 'Ближняя', damage: '2d8 физ.', damageFormula: '2d8', damageTypes: 'физ.', actionType: 'action', costs: [{ key: 'stress', value: 1, label: 'Стресс' }], description: '' }
                    ]
                }
            ],
            gold: { coins: 124, total: 124, breakdown: { chests: 0, bags: 1, handfuls: 2, coins: 4 } },
            inventory: [
                { id: 'w1', name: 'Длинный лук из тиса', img: '', qty: 1, itemType: 'weapon', type: 'Оружие', equipped: true, secondary: false, burden: 'twoHanded', burdenLabel: 'Двуручное', tier: 1, traitKey: 'agility', trait: 'Проворность', range: 'Дальняя', damage: '2d8+3 физ.', damageFormula: '2d8+3', damageTypes: 'физ.', price: 15, features: [{ name: 'Надёжный', description: '+1 к броскам атаки с Дальней дистанции.' }], description: 'Гибкий лук из старого тиса, вырезанный мастерами лесного круга.' },
                { id: 'w2', name: 'Парные кинжалы', img: '', qty: 1, itemType: 'weapon', type: 'Оружие', equipped: false, secondary: true, burden: 'oneHanded', burdenLabel: 'Одноручное', tier: 1, traitKey: 'finesse', trait: 'Искусность', range: 'Вплотную', damage: '2d8 физ.', damageFormula: '2d8', damageTypes: 'физ.', price: 8, features: [], description: 'Лёгкие клинки для быстрого боя в тесных коридорах.' },
                { id: 'w4', name: 'Охотничье копьё', img: '', qty: 1, itemType: 'weapon', type: 'Оружие', equipped: false, secondary: false, burden: 'oneHanded', burdenLabel: 'Одноручное', tier: 1, traitKey: 'agility', trait: 'Проворность', range: 'Очень близко', damage: '2d6+1 физ.', damageFormula: '2d6+1', damageTypes: 'физ.', price: 10, features: [], description: 'Длинное древко позволяет держать врага на расстоянии.' },
                { id: 'a1', name: 'Кожаный доспех', img: '', qty: 1, itemType: 'armor', type: 'Броня', equipped: true, tier: 1, armorScore: 3, thresholds: { major: 8, severe: 16 }, price: 12, features: [], description: 'Проклёпанная кожа, не стесняющая движений.' },
                { id: 'a2', name: 'Кольчуга стража', img: '', qty: 1, itemType: 'armor', type: 'Броня', equipped: false, tier: 1, armorScore: 4, thresholds: { major: 10, severe: 20 }, price: 25, features: [{ name: 'Тяжёлая', description: '−1 к Уклонению.' }], description: 'Прочные стальные кольца, защищающие от рубящих ударов.' },
                { id: 'i1', name: 'Зелье малого лечения', qty: 2, itemType: 'consumable', type: 'Расходник', equipped: false, price: 5, description: 'Выпейте действием, чтобы немедленно снять 1d4 Раны.' },
                { id: 'i2', name: 'Верёвка с кошкой (15 м)', qty: 1, itemType: 'loot', type: 'Предмет', equipped: false, price: 2, description: 'Даёт преимущество на проверки Проворности при подъёме.' }
            ],
            notes: 'Встретиться с кузнецом Бранном на рассвете.'
        },
        {
            id: 'actor-mira',
            enabledForPlayers: true,
            name: 'Мира Соларис',
            img: '',
            initials: 'МС',
            level: 2,
            proficiency: 2,
            className: 'Серафим',
            subclass: 'Крылатый страж',
            community: 'Высшее общество',
            ancestry: 'Человек',
            spellcastingTrait: 'strength',
            evasion: 9,
            damageThresholds: { major: 10, severe: 20 },
            traits: {
                agility:   { value: 0, tierMarked: false },
                strength:  { value: 2, tierMarked: true },
                finesse:   { value: -1, tierMarked: false },
                instinct:  { value: 1, tierMarked: false },
                presence:  { value: 1, tierMarked: true },
                knowledge: { value: 0, tierMarked: false }
            },
            resources: {
                hitPoints:  { value: 0, max: 7 },
                armorScore: { value: 0, max: 4 },
                stress:     { value: 1, max: 6 },
                hope:       { value: 4, max: 6 }
            },
            scars: 0,
            specialResources: [{ id: 'prayerDice', kind: 'dicePool', theme: 'prayer', faces: 4, count: 2, itemId: '', dice: [null, null] }],
            experiences: [
                { id: 'e3', name: 'Клятва щита', value: 2, description: '' },
                { id: 'e4', name: 'Храмовый этикет', value: 2, description: '' }
            ],
            weapons: [
                { id: 'w3', name: 'Боевой молот рассвета', traitKey: 'strength', trait: 'Сила', range: 'Ближняя', damage: '2d12+2 физ.', damageFormula: '2d12+2', damageTypes: 'физ.', isSecondary: false, equipped: true, burden: 'twoHanded', burdenLabel: 'Двуручное', tier: 1 }
            ],
            featureGroups: [],
            statuses: [],
            toggleableConditions: [
                { id: 'vulnerable', name: 'Уязвимость', img: '', description: 'Броски против вас совершаются с преимуществом.', active: false },
                { id: 'hidden', name: 'Скрытность', img: '', description: 'Враги не видят вас до первого раскрытия.', active: false },
                { id: 'restrained', name: 'Обездвижен', img: '', description: 'Вы не можете перемещаться по карте.', active: false }
            ],
            deathMoveViable: false,
            rangesActive: false,
            movement: { remaining: 6, max: 6, feetPerStep: 5 },
            loadoutLimit: { current: 1, max: 5, available: true },
            domainCards: [
                {
                    id: 'dc4',
                    name: 'Исцеляющие руки',
                    img: '',
                    domain: 'splendor',
                    domainLabel: 'Сияние',
                    domainColor: '#eab308',
                    type: 'spell',
                    typeLabel: 'Заклинание',
                    level: 1,
                    recallCost: 1,
                    inVault: false,
                    loadoutIgnore: false,
                    description: 'Прикоснитесь к союзнику и отметьте 1 Стресс, чтобы снять 2 Раны или 2 Стресса.',
                    resource: null,
                    actions: [
                        { id: 'dca4', name: 'Исцелить', type: 'spellcast', rollType: 'spellcast', isSpellcast: true, isAttack: false, hasRoll: true, traitKey: 'strength', traitLabel: 'Закл. (Сила)', range: 'Вплотную', damage: '', damageFormula: '', damageTypes: '', actionType: 'action', costs: [{ key: 'stress', value: 1, label: 'Стресс' }], description: '' }
                    ]
                },
                {
                    id: 'dc5',
                    name: 'Божественный оплот',
                    img: '',
                    domain: 'valor',
                    domainLabel: 'Доблесть',
                    domainColor: '#f97316',
                    type: 'ability',
                    typeLabel: 'Способность',
                    level: 1,
                    recallCost: 2,
                    inVault: true,
                    loadoutIgnore: false,
                    description: 'Когда союзник рядом получает удар, перехватите урон на себя с уменьшением на 1 ячейку брони.',
                    resource: null,
                    actions: []
                }
            ],
            gold: { coins: 22, total: 22, breakdown: { chests: 0, bags: 0, handfuls: 2, coins: 2 } },
            inventory: [
                { id: 'w3', name: 'Боевой молот рассвета', img: '', qty: 1, itemType: 'weapon', type: 'Оружие', equipped: true, secondary: false, burden: 'twoHanded', burdenLabel: 'Двуручное', tier: 1, traitKey: 'strength', trait: 'Сила', range: 'Ближняя', damage: '2d12+2 физ.', damageFormula: '2d12+2', damageTypes: 'физ.', price: 20, features: [], description: 'Освящённый молот ордена.' },
                { id: 'a3', name: 'Кираса рассвета', img: '', qty: 1, itemType: 'armor', type: 'Броня', equipped: true, tier: 1, armorScore: 4, thresholds: { major: 10, severe: 20 }, price: 30, features: [], description: 'Нагрудник с золотым солнцем.' },
                { id: 'i4', name: 'Священное масло', qty: 1, itemType: 'consumable', type: 'Расходник', equipped: false, price: 6, description: 'Атаки наносят магический урон и +2 к урону по нежити.' }
            ],
            notes: 'Защитить артефакт до столицы.'
        }
    ]
};

const STORAGE_KEY_ACTOR     = 'lar_dh_selected_actor';
const STORAGE_KEY_WS        = 'lar_dh_ws_url';
const STORAGE_KEY_DEMO      = 'lar_dh_demo_state';
const STORAGE_KEY_CARD_FONT = 'lar_dh_card_font_px';
const STORAGE_KEY_FONT_ALL  = 'lar_dh_font_all';
const STORAGE_KEY_JOYSTICK  = 'lar_dh_show_joystick';
const STORAGE_KEY_CURRENCY    = 'lar_dh_currency_mode';
const STORAGE_KEY_SEAT        = 'lar_dh_seat_pos';
const STORAGE_KEY_LANG        = 'lar_dh_lang';
const STORAGE_KEY_ACTOR_PREFS = 'lar_dh_actor_prefs_v1';

function readGlobalDefaultPrefs() {
    return {
        cardFontPx: Math.max(11, Math.min(24, Number.parseInt(safeStorageGet(STORAGE_KEY_CARD_FONT), 10) || 13)),
        applyFontAll: safeStorageGet(STORAGE_KEY_FONT_ALL) !== '0',
        showJoystick: safeStorageGet(STORAGE_KEY_JOYSTICK) !== '0',
        currencyMode: safeStorageGet(STORAGE_KEY_CURRENCY) === 'denominations' ? 'denominations' : 'coins',
        seatPosition: ['bottom', 'top', 'left', 'right'].includes(safeStorageGet(STORAGE_KEY_SEAT))
            ? safeStorageGet(STORAGE_KEY_SEAT)
            : 'bottom',
        lang: safeStorageGet(STORAGE_KEY_LANG) === 'en' ? 'en' : 'ru'
    };
}

function readAllActorPrefsMap() {
    try {
        const raw = safeStorageGet(STORAGE_KEY_ACTOR_PREFS);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
        return {};
    }
}

function normalizePrefs(raw, fallback) {
    const base = fallback || readGlobalDefaultPrefs();
    const src = (raw && typeof raw === 'object') ? raw : {};
    return {
        cardFontPx: Math.max(11, Math.min(24, Number.parseInt(src.cardFontPx, 10) || base.cardFontPx)),
        applyFontAll: typeof src.applyFontAll === 'boolean' ? src.applyFontAll : base.applyFontAll,
        showJoystick: typeof src.showJoystick === 'boolean' ? src.showJoystick : base.showJoystick,
        currencyMode: src.currencyMode === 'denominations' ? 'denominations' : (src.currencyMode === 'coins' ? 'coins' : base.currencyMode),
        seatPosition: ['bottom', 'top', 'left', 'right'].includes(src.seatPosition) ? src.seatPosition : base.seatPosition,
        lang: src.lang === 'en' ? 'en' : (src.lang === 'ru' ? 'ru' : base.lang)
    };
}

function loadPrefsForActor(actorId) {
    const defaults = readGlobalDefaultPrefs();
    if (!actorId) return defaults;
    const map = readAllActorPrefsMap();
    return normalizePrefs(map[actorId], defaults);
}

function savePrefsForCurrentActor() {
    const prefs = normalizePrefs(appState.prefs);
    if (appState.selectedActorId) {
        const map = readAllActorPrefsMap();
        map[appState.selectedActorId] = prefs;
        safeStorageSet(STORAGE_KEY_ACTOR_PREFS, JSON.stringify(map));
    } else {
        safeStorageSet(STORAGE_KEY_CARD_FONT, String(prefs.cardFontPx));
        safeStorageSet(STORAGE_KEY_FONT_ALL, prefs.applyFontAll ? '1' : '0');
        safeStorageSet(STORAGE_KEY_JOYSTICK, prefs.showJoystick ? '1' : '0');
        safeStorageSet(STORAGE_KEY_CURRENCY, prefs.currencyMode);
        safeStorageSet(STORAGE_KEY_SEAT, prefs.seatPosition);
        safeStorageSet(STORAGE_KEY_LANG, prefs.lang);
    }
}

const appState = {
    mode: 'demo',
    connStatus: 'demo',
    wsConnected: false,
    hasSyncedRoster: false,
    wsUrl: safeStorageGet(STORAGE_KEY_WS) || 'ws://localhost:30001/dh-companion',
    selectedActorId: safeStorageGet(STORAGE_KEY_ACTOR) || null,
    activeTab: 'status',
    domainFilter: 'loadout',
    inventoryFilter: 'all',
    showUnequippedWeapons: true,
    focusedCardId: null,
    itemModalCtx: {
        itemId: null,
        itemName: '',
        itemType: '',
        equipped: false,
        price: 0
    },
    gmFear: 4,
    gmFearMax: 12,
    gmJoystickEnabled: true,
    gmMindmapEnabled: false,
    prayerModalSlotIndex: null,
    prefs: loadPrefsForActor(safeStorageGet(STORAGE_KEY_ACTOR) || null),
    controlPanelOpen: false,
    lastMoveTs: 0,
    tray: {
        dice: { 4: 0, 6: 0, 8: 0, 10: 0, 12: 0, 20: 0, 100: 0 },
        flatBonus: 0
    },
    actors: [],
    rollCtx: {
        traitKey: '',
        label: '',
        weaponId: '',
        itemId: '',
        actionId: '',
        isSpellcast: false,
        damageFormula: '',
        costs: [],
        spendActionCosts: true,
        advantage: 0,
        experienceId: '',
        flatBonus: 0,
        actionType: 'action'
    },
    lastResult: null,
    rollTimeout: null
};

function loadDemoState() {
    try {
        const raw = safeStorageGet(STORAGE_KEY_DEMO);
        if (raw) {
            const parsed = JSON.parse(raw);
            appState.gmFear = parsed.gmFear ?? DEFAULT_DEMO_STATE.gmFear;
            appState.gmFearMax = parsed.gmFearMax ?? DEFAULT_DEMO_STATE.gmFearMax;
            appState.actors = Array.isArray(parsed.actors) ? parsed.actors : deepClone(DEFAULT_DEMO_STATE.actors);
            return;
        }
    } catch (_) {}
    appState.gmFear = DEFAULT_DEMO_STATE.gmFear;
    appState.gmFearMax = DEFAULT_DEMO_STATE.gmFearMax;
    appState.actors = deepClone(DEFAULT_DEMO_STATE.actors);
}

function saveDemoState() {
    safeStorageSet(STORAGE_KEY_DEMO, JSON.stringify({
        gmFear: appState.gmFear,
        gmFearMax: appState.gmFearMax,
        actors: appState.actors
    }));
}

function getCurrentActor() {
    return appState.actors.find(a => a.id === appState.selectedActorId) || null;
}

const mqTabletPortrait  = window.matchMedia('(min-width: 700px) and (orientation: portrait)');
const mqTabletLandscape = window.matchMedia('(min-width: 900px) and (orientation: landscape), (min-width: 1024px)');

function syncResponsiveSlots() {
    const isPinned = mqTabletPortrait.matches || mqTabletLandscape.matches;
    const cHeader = document.getElementById('comp-header');
    const cTraits = document.getElementById('comp-traits');
    const cRes    = document.getElementById('comp-resources');
    if (!cHeader || !cTraits || !cRes) return;

    if (isPinned) {
        document.getElementById('pinned-header-slot').appendChild(cHeader);
        document.getElementById('pinned-traits-slot').appendChild(cTraits);
        document.getElementById('pinned-resources-slot').appendChild(cRes);
    } else {
        document.getElementById('mobile-header-slot').appendChild(cHeader);
        document.getElementById('mobile-traits-slot').appendChild(cTraits);
        document.getElementById('mobile-resources-slot').appendChild(cRes);
    }
}
mqTabletPortrait.addEventListener('change', syncResponsiveSlots);
mqTabletLandscape.addEventListener('change', syncResponsiveSlots);
