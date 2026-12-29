// Character sheet, cards, features, statuses, and control panel rendering.

function renderAll() {
    renderFearBar();
    renderCharacterSelection();

    const actor = getCurrentActor();
    if (actor && actor.enabledForPlayers !== false) {
        showScreen('sheet');
        renderActiveCharacter();
    } else {
        if (appState.hasSyncedRoster) {
            appState.selectedActorId = null;
            safeStorageRemove(STORAGE_KEY_ACTOR);
        }
        showScreen('select');
    }
    updateFloatingControlsVisibility();
}

function avatarFallbackHtml(imgUrl, initials, altText) {
    const safeInit = escapeHtml(initials || '??');
    if (!imgUrl) return safeInit;
    return `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(altText || '')}" data-init="${safeInit}" class="w-full h-full object-cover" onerror="const p=this.parentElement;if(p){const t=this.dataset.init||'';this.remove();p.textContent=t;}" />`;
}

function showScreen(name) {
    document.getElementById('screen-select').classList.toggle('hidden', name !== 'select');
    document.getElementById('screen-sheet').classList.toggle('hidden', name !== 'sheet');
}

function renderCharacterSelection() {
    const container = document.getElementById('character-list');
    const emptyBox  = document.getElementById('character-empty');
    const available = appState.actors.filter(a => a.enabledForPlayers !== false);

    container.innerHTML = '';
    if (available.length === 0) {
        emptyBox.classList.remove('hidden');
        return;
    }
    emptyBox.classList.add('hidden');

    available.forEach(actor => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'dh-card-gold rounded-xl p-4 text-left hover:border-[#d4a84f] active:scale-[0.98] transition-all flex items-center gap-3.5 w-full';
        card.onclick = () => selectCharacter(actor.id);

        const hp = actor.resources?.hitPoints || { value: 0, max: 6 };
        const ar = actor.resources?.armorScore || { value: 0, max: 0 };
        const ho = actor.resources?.hope || { value: 0, max: 6 };

        card.innerHTML = `
            <div class="w-12 h-12 rounded-xl bg-[#2a2d3d] border border-[#d4a84f]/60 flex items-center justify-center font-serif-dh text-lg font-bold text-[#f3e6c4] flex-shrink-0 overflow-hidden">
                ${avatarFallbackHtml(actor.img, actor.initials || actor.name.slice(0, 2).toUpperCase(), actor.name)}
            </div>
            <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                    <span class="font-serif-dh text-base font-bold text-[#f3e6c4] truncate">${escapeHtml(actor.name)}</span>
                    <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#d4a84f]/20 border border-[#d4a84f]/40 text-[#f0c050]">${escapeHtml(t('common.lvShort', { lv: actor.level }))}</span>
                </div>
                <div class="text-xs text-[#9b9fb2] truncate mt-0.5">${escapeHtml(actor.className)} • ${escapeHtml(actor.ancestry)}</div>
                <div class="flex items-center gap-3 mt-2 text-[11px]">
                    <span class="text-[#fca5a5]">${escapeHtml(t('select.hp', { val: hp.value, max: hp.max }))}</span>
                    <span class="text-[#7dd3fc]">${escapeHtml(t('select.armor', { val: ar.value, max: ar.max }))}</span>
                    <span class="text-[#fde047]">${escapeHtml(t('select.hope', { val: ho.value }))}</span>
                </div>
            </div>
        `;
        container.appendChild(card);
    });
}

function renderFearBar() {
    const container = document.getElementById('fear-skulls');
    const counter   = document.getElementById('fear-counter');

    container.innerHTML = '';
    for (let i = 0; i < appState.gmFearMax; i++) {
        const active = i < appState.gmFear;
        const span = document.createElement('span');
        span.className = `fear-skull ${active ? 'active' : ''}`;
        if (active) {
            const deg = Math.round((i / Math.max(1, appState.gmFearMax)) * 75);
            span.style.filter = `hue-rotate(${deg}deg) drop-shadow(0 0 6px var(--fear-glow))`;
        }
        span.innerHTML = `<svg class="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C7.03 2 3 5.8 3 10.5c0 2.75 1.38 5.2 3.55 6.76L7 20.5c0 .83.67 1.5 1.5 1.5h7c.83 0 1.5-.67 1.5-1.5l.45-3.24C19.62 15.7 21 13.25 21 10.5 21 5.8 16.97 2 12 2zm-3 10a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm6 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm-4.5 6v-2h3v2h-3z"/></svg>`;
        container.appendChild(span);
    }
    counter.textContent = `${appState.gmFear} / ${appState.gmFearMax}`;
}

function updateRangesButtonUI() {
    const btn = document.getElementById('panel-btn-ranges');
    const stateEl = document.getElementById('panel-ranges-state');
    const actor = getCurrentActor();
    const active = Boolean(actor?.rangesActive);
    if (btn) btn.classList.toggle('ranges-btn-active', active);
    if (stateEl) {
        stateEl.textContent = active ? t('panel.rangesOn') : t('panel.rangesOff');
        stateEl.className = `text-[9.5px] truncate mt-0.5 ${active ? 'text-sky-200 font-semibold' : 'text-[#8c90a3]'}`;
    }
}

function renderControlPanel(actor) {
    const move = getActorMovement(actor);
    const joySection = document.getElementById('joystick-section');
    const showJoy = appState.gmJoystickEnabled && appState.prefs.showJoystick;
    if (joySection) joySection.classList.toggle('hidden', !showJoy);

    const canMove = move.remaining > 0;
    document.querySelectorAll('.joy-dir-btn').forEach(btn => {
        btn.disabled = !canMove;
    });

    const centerBtn = document.getElementById('joy-center-btn');
    if (centerBtn) {
        if (canMove) {
            centerBtn.className = 'joy-btn joy-center-active font-serif-dh font-extrabold text-base';
            centerBtn.textContent = String(move.remaining);
            centerBtn.title = t('panel.stepsTitle', { rem: move.remaining, max: move.max, feet: move.remaining * move.feetPerStep });
        } else {
            centerBtn.className = 'joy-btn joy-center-refresh';
            centerBtn.title = t('panel.refreshTitle');
            centerBtn.innerHTML = `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"/></svg>`;
        }
    }

    const feetCaption = document.getElementById('joy-feet-caption');
    if (feetCaption) {
        feetCaption.textContent = canMove
            ? t('panel.feetCaption', { fps: move.feetPerStep, feet: move.remaining * move.feetPerStep })
            : t('panel.feetEmpty', { max: move.max });
        feetCaption.className = `text-[9.5px] mt-1.5 text-center leading-tight ${canMove ? 'text-[#8c90a3]' : 'text-rose-300 font-semibold'}`;
    }

    const fabBadge = document.getElementById('panel-fab-move-badge');
    if (fabBadge) {
        if (showJoy) {
            fabBadge.classList.remove('hidden');
            fabBadge.textContent = canMove ? String(move.remaining) : '↻';
            fabBadge.className = `absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full text-[10px] font-extrabold flex items-center justify-center shadow ${
                canMove ? 'bg-sky-500 text-white' : 'bg-rose-600 text-white'
            }`;
        } else {
            fabBadge.classList.add('hidden');
        }
    }

    const limitInfo = document.getElementById('settings-move-limit-info');
    if (limitInfo) {
        limitInfo.textContent = t('settings.moveLimitInfo', {
            max: move.max,
            maxFeet: move.max * move.feetPerStep,
            fps: move.feetPerStep,
            rem: move.remaining
        });
    }

    const primaryWeapon = getPrimaryWeapon(actor);
    const atkBtn = document.getElementById('panel-btn-primary-atk');
    const atkName = document.getElementById('panel-primary-weapon-name');
    if (atkBtn && atkName) {
        if (primaryWeapon) {
            atkBtn.disabled = false;
            atkBtn.classList.remove('opacity-45', 'cursor-not-allowed');
            atkName.textContent = primaryWeapon.name;
        } else {
            atkBtn.disabled = true;
            atkBtn.classList.add('opacity-45', 'cursor-not-allowed');
            atkName.textContent = t('panel.noWeapon');
        }
    }

    updateRangesButtonUI();
}

function renderActiveCharacter() {
    const actor = getCurrentActor();
    if (!actor) return;

    const avatarEl = document.getElementById('char-avatar');
    avatarEl.innerHTML = avatarFallbackHtml(
        actor.img,
        actor.initials || actor.name.slice(0, 2).toUpperCase(),
        actor.name
    );

    document.getElementById('char-name').textContent = actor.name;
    document.getElementById('char-level').textContent = t('common.lvShort', { lv: actor.level });
    const heritageParts = [actor.ancestry, actor.community].filter(Boolean).join(' • ');
    const classPart = actor.subclass ? `${actor.className} (${actor.subclass})` : actor.className;
    document.getElementById('char-subtitle').textContent = [classPart, heritageParts].filter(Boolean).join(' • ');

    const hp = actor.resources?.hitPoints || { value: 0, max: 6 };
    const deathBanner = document.getElementById('death-move-banner');
    if (deathBanner) {
        const isDeath = Boolean(actor.deathMoveViable) || (hp.max > 0 && hp.value >= hp.max);
        deathBanner.classList.toggle('hidden', !isDeath);
    }

    document.getElementById('stat-evasion').textContent = actor.evasion ?? 10;
    document.getElementById('stat-proficiency').textContent = actor.proficiency ?? 1;
    document.getElementById('stat-thr-minor').textContent = '1+';
    document.getElementById('stat-thr-major').textContent = `${actor.damageThresholds?.major ?? 7}+`;
    document.getElementById('stat-thr-severe').textContent = `${actor.damageThresholds?.severe ?? 14}+`;

    const traitsGrid = document.getElementById('traits-grid');
    traitsGrid.innerHTML = '';
    TRAIT_META.forEach(tr => {
        const rawTrait = actor.traits?.[tr.key];
        const val = typeof rawTrait === 'object' ? (rawTrait.value ?? 0) : (rawTrait ?? 0);
        const tierMarked = typeof rawTrait === 'object' ? Boolean(rawTrait.tierMarked) : false;
        const formatted = val >= 0 ? `+${val}` : `${val}`;
        const isKey = actor.spellcastingTrait === tr.key;
        const label = localizeTrait(tr.key);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `trait-btn rounded-lg bg-[#161820] border border-[#2f3342] hover:border-[#d4a84f]/70 p-2 text-center relative w-full ${isKey ? 'trait-key' : ''}`;
        if (isKey) btn.title = t('traits.spellcast');
        btn.onclick = () => openRollModal({ traitKey: tr.key, label });
        btn.innerHTML = `
            ${tierMarked ? `<span title="${escapeHtml(t('traits.tierMarked'))}" class="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#d4a84f]"></span>` : ''}
            <div class="text-[10px] uppercase tracking-wider ${isKey ? 'text-[#f0c050] font-semibold' : 'text-[#9b9fb2]'}">${escapeHtml(label)}</div>
            <div class="font-serif-dh text-lg font-bold ${isKey ? 'text-[#fff3d1]' : 'text-[#ebe9f2]'} mt-0.5">${formatted}</div>
        `;
        traitsGrid.appendChild(btn);
    });

    renderSlotRow('hp', 'hitPoints', actor.resources.hitPoints, 'slot-hp', 'bg-[#161820] border-[#452429] text-[#5c3037]', '✕');
    renderSlotRow('armor', 'armorScore', actor.resources.armorScore, 'slot-armor', 'bg-[#161820] border-[#1e3a4c] text-[#294c63]', '🛡');
    renderSlotRow('stress', 'stress', actor.resources.stress, 'slot-stress', 'bg-[#161820] border-[#39244d] text-[#4e3269]', '⚡');
    renderHopeRow(actor.resources.hope, actor.scars || 0);
    renderSpecialResources(actor);

    const weaponsList = document.getElementById('weapons-list');
    weaponsList.innerHTML = '';
    const equippedWeapons = Array.isArray(actor.weapons) ? actor.weapons : [];
    const unequippedWeapons = (actor.inventory || []).filter(i => getInventoryKind(i) === 'weapon' && !i.equipped);

    if (equippedWeapons.length) {
        equippedWeapons.forEach(w => {
            const row = document.createElement('div');
            row.className = 'bg-[#161820] border border-[#d4a84f]/30 rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2';

            const tags = [];
            if (!w.isUnarmed && w.isSecondary) tags.push(`<span class="text-[9px] px-1.5 py-0.2 rounded bg-slate-500/20 border border-slate-500/35 text-slate-300 flex-shrink-0">${escapeHtml(t('weapons.secondary'))}</span>`);
            if (!w.isUnarmed && w.burden) tags.push(`<span class="text-[9px] px-1.5 py-0.2 rounded bg-[#d4a84f]/15 border border-[#d4a84f]/35 text-[#f0c050] flex-shrink-0">${escapeHtml(w.burden === 'twoHanded' ? t('weapons.2h') : t('weapons.1h'))}</span>`);

            const traitDisp = localizeTrait(w.traitKey, w.trait);
            const rangeDisp = localizeRange(w.rangeKey, w.range);
            const dmgDisp = localizeDamageDisplay(w.damageFormula, w.damageTypeKeys, w.damage);

            const info = document.createElement('div');
            info.className = 'min-w-0';
            info.innerHTML = `
                <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span class="text-xs sm:text-sm font-semibold text-[#ebe9f2] truncate">${escapeHtml(w.name)}</span>
                    ${tags.join('')}
                </div>
                <div class="text-[11px] text-[#8c90a3]">${escapeHtml(traitDisp)} • ${escapeHtml(rangeDisp)} • <span class="text-[#f3e6c4]">${escapeHtml(dmgDisp)}</span></div>
            `;

            const actions = document.createElement('div');
            actions.className = 'flex items-center gap-1.5 flex-shrink-0';

            const atkBtn = document.createElement('button');
            atkBtn.type = 'button';
            atkBtn.className = 'flex-1 sm:flex-initial px-3 py-1.5 rounded-lg bg-[#d4a84f]/20 hover:bg-[#d4a84f]/30 border border-[#d4a84f]/55 text-[11px] font-bold text-[#f3e6c4] active:scale-95 transition';
            atkBtn.textContent = t('weapons.attackBtn');
            atkBtn.onclick = () => openRollModal({
                traitKey: w.traitKey || '',
                label: t('roll.attackPrefix', { name: w.name }),
                weaponId: w.id || ''
            });

            const dmgBtn = document.createElement('button');
            dmgBtn.type = 'button';
            dmgBtn.className = 'flex-1 sm:flex-initial px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/45 text-[11px] font-bold text-rose-200 active:scale-95 transition';
            dmgBtn.textContent = t('weapons.damageBtn');
            dmgBtn.onclick = () => executeDamageRoll(w.id || '', false);

            actions.append(atkBtn, dmgBtn);

            if (!w.isUnarmed && w.id) {
                const unequipBtn = document.createElement('button');
                unequipBtn.type = 'button';
                unequipBtn.title = t('weapons.unequipTitle');
                unequipBtn.className = 'px-2 py-1.5 rounded-lg bg-[#222530] hover:bg-[#2f3342] border border-[#3a3f52] text-[11px] font-semibold text-[#cbd5e1] active:scale-95 transition';
                unequipBtn.textContent = '↓';
                unequipBtn.onclick = () => toggleEquipItem(w.id);
                actions.appendChild(unequipBtn);
            }

            row.append(info, actions);
            weaponsList.appendChild(row);
        });
    } else {
        weaponsList.innerHTML = `<div class="text-xs text-[#6d7285] italic">${escapeHtml(t('weapons.empty'))}</div>`;
    }

    if (unequippedWeapons.length) {
        const subWrap = document.createElement('div');
        subWrap.className = 'pt-2 mt-2 border-t border-[#262936] space-y-1.5';

        const toggleHeader = document.createElement('button');
        toggleHeader.type = 'button';
        toggleHeader.className = 'w-full flex items-center justify-between text-[11px] font-semibold text-[#9b9fb2] hover:text-[#f3e6c4] py-0.5 transition';
        toggleHeader.onclick = () => toggleUnequippedWeaponsSection();
        toggleHeader.innerHTML = `
            <span>${escapeHtml(t('weapons.bagSwap', { count: unequippedWeapons.length }))}</span>
            <svg class="w-3.5 h-3.5 transition-transform duration-150 ${appState.showUnequippedWeapons ? 'rotate-180 text-[#d4a84f]' : ''}" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/>
            </svg>
        `;
        subWrap.appendChild(toggleHeader);

        if (appState.showUnequippedWeapons) {
            const list = document.createElement('div');
            list.className = 'space-y-1.5';

            unequippedWeapons.forEach(w => {
                const row = document.createElement('div');
                row.className = 'bg-[#12141b] border border-[#2a2d3a] rounded-lg px-2.5 py-2 flex items-center justify-between gap-2';

                const tags = [];
                if (w.secondary) tags.push(`<span class="text-[9px] px-1 rounded bg-slate-500/20 text-slate-300">${escapeHtml(t('weapons.secondary'))}</span>`);
                if (w.burden) tags.push(`<span class="text-[9px] px-1 rounded bg-[#222530] text-[#9b9fb2]">${escapeHtml(w.burden === 'twoHanded' ? t('weapons.2h') : t('weapons.1h'))}</span>`);

                const traitDisp = localizeTrait(w.traitKey, w.trait);
                const rangeDisp = localizeRange(w.rangeKey, w.range);
                const dmgDisp = localizeDamageDisplay(w.damageFormula, w.damageTypeKeys, w.damage);

                const info = document.createElement('div');
                info.className = 'min-w-0 flex-1';
                info.innerHTML = `
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-xs font-medium text-[#cbd5e1] truncate">${escapeHtml(w.name)}</span>
                        ${tags.join('')}
                    </div>
                    <div class="text-[10.5px] text-[#7c8094] truncate">${escapeHtml(traitDisp)} • ${escapeHtml(rangeDisp)} • ${escapeHtml(dmgDisp)}</div>
                `;

                const btns = document.createElement('div');
                btns.className = 'flex items-center gap-1 flex-shrink-0';

                const equipBtn = document.createElement('button');
                equipBtn.type = 'button';
                equipBtn.className = 'px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/45 text-[11px] font-semibold text-emerald-200 active:scale-95 transition';
                equipBtn.textContent = t('weapons.takeBtn');
                equipBtn.onclick = () => toggleEquipItem(w.id);

                const quickRollBtn = document.createElement('button');
                quickRollBtn.type = 'button';
                quickRollBtn.title = t('weapons.quickRollTitle', { name: w.name });
                quickRollBtn.className = 'px-2 py-1.5 rounded-lg bg-[#1d202b] hover:bg-[#2a2e3d] border border-[#d4a84f]/40 text-[11px] text-[#f3e6c4] active:scale-95 transition';
                quickRollBtn.textContent = '🎲';
                quickRollBtn.onclick = () => openRollModal({
                    traitKey: w.traitKey || '',
                    label: t('roll.attackPrefix', { name: w.name }),
                    weaponId: w.id || ''
                });

                btns.append(equipBtn, quickRollBtn);
                row.append(info, btns);
                list.appendChild(row);
            });

            subWrap.appendChild(list);
        }

        weaponsList.appendChild(subWrap);
    }

    const expList = document.getElementById('experiences-list');
    expList.innerHTML = '';
    if (actor.experiences && actor.experiences.length) {
        actor.experiences.forEach(exp => {
            const bonus = exp.value ?? exp.bonus ?? 0;
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'w-full text-left flex items-center justify-between gap-2 bg-[#161820] hover:bg-[#1c1f2a] border border-[#2f3342] hover:border-[#d4a84f]/45 rounded-lg px-3 py-2 transition';
            row.title = exp.description || '';
            row.onclick = () => openRollModal({ traitKey: actor.spellcastingTrait || 'agility', label: t('exp.rollLabel'), experienceId: exp.id });
            row.innerHTML = `
                <span class="text-xs sm:text-sm text-[#ebe9f2]">${escapeHtml(exp.name)}</span>
                <span class="font-serif-dh text-xs font-bold px-2 py-0.5 rounded bg-[#d4a84f]/20 border border-[#d4a84f]/45 text-[#f0c050] flex-shrink-0">${bonus >= 0 ? '+' : ''}${bonus}</span>
            `;
            expList.appendChild(row);
        });
    } else {
        expList.innerHTML = `<div class="text-xs text-[#6d7285] italic">${escapeHtml(t('exp.empty'))}</div>`;
    }

    renderStatuses(actor);
    renderFeatures(actor);
    renderDomainCards(actor);
    renderCurrency(actor);
    renderControlPanel(actor);

    if (!document.getElementById('modal-hand-cards').classList.contains('hidden')) {
        renderHandCardsGrid(actor);
    }
    if (appState.focusedCardId && !document.getElementById('modal-card-focus').classList.contains('hidden')) {
        renderFocusedDomainCard(appState.focusedCardId);
    }

    const handCount = (actor.domainCards || []).filter(c => !c.inVault).length;
    const handBadge = document.getElementById('hand-fab-badge');
    if (handBadge) handBadge.textContent = String(handCount);

    renderInventory(actor);

    const notesEl = document.getElementById('player-notes');
    if (notesEl && document.activeElement !== notesEl) {
        notesEl.value = actor.notes || '';
    }
}

function renderCurrency(actor) {
    const box = document.getElementById('currency-container');
    if (!box) return;
    const total = Math.max(0, Math.floor(typeof actor.gold === 'number' ? actor.gold : (actor.gold?.total ?? actor.gold?.coins ?? 0)));
    const s = splitCoins(total);

    if (appState.prefs.currencyMode === 'denominations') {
        const tiers = [
            { label: t('gold.chests'),   sub: '×1000', value: s.chests,   step: 1000, color: 'text-amber-200' },
            { label: t('gold.bags'),     sub: '×100',  value: s.bags,     step: 100,  color: 'text-yellow-300' },
            { label: t('gold.handfuls'), sub: '×10',   value: s.handfuls, step: 10,   color: 'text-[#f3e6c4]' },
            { label: t('gold.coins'),    sub: '×1',    value: s.coins,    step: 1,    color: 'text-[#ebe9f2]' }
        ];

        box.innerHTML = `
            <div class="flex items-center justify-between gap-2 mb-2.5">
                <span class="font-serif-dh text-xs font-bold text-[#f3e6c4] uppercase tracking-wider">${escapeHtml(t('gold.wallet'))}</span>
                <button type="button" onclick="promptExactCoins()" class="text-[11px] text-[#f0c050] hover:underline font-semibold">${escapeHtml(t('gold.total', { total }))}</button>
            </div>
            <div class="grid grid-cols-2 gap-2">
                ${tiers.map(tr => `
                    <div class="bg-[#161820] border border-[#2f3342] rounded-lg px-2.5 py-2 flex flex-col gap-1.5">
                        <div class="flex items-baseline justify-between gap-1">
                            <span class="text-[11px] font-semibold text-[#cbd5e1]">${escapeHtml(tr.label)}</span>
                            <span class="text-[9px] text-[#8c90a3]">${tr.sub}</span>
                        </div>
                        <div class="flex items-center justify-between gap-1">
                            <button type="button" onclick="changeCoin(-${tr.step})" class="w-8 h-8 rounded-md bg-[#262936] hover:bg-[#323646] border border-[#d4a84f]/40 text-sm font-bold text-[#f3e6c4] active:scale-90 transition">−</button>
                            <span class="font-serif-dh text-lg font-bold ${tr.color}">${tr.value}</span>
                            <button type="button" onclick="changeCoin(${tr.step})" class="w-8 h-8 rounded-md bg-[#262936] hover:bg-[#323646] border border-[#d4a84f]/40 text-sm font-bold text-[#f3e6c4] active:scale-90 transition">+</button>
                        </div>
                    </div>
                `).join('')}
            </div>
            <div class="text-[10px] text-[#8c90a3] mt-2 text-center">${escapeHtml(t('gold.convertHint'))}</div>
        `;
        return;
    }

    box.innerHTML = `
        <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2.5">
                <div class="w-9 h-9 rounded-full bg-[#d4a84f]/20 border border-[#d4a84f]/60 flex items-center justify-center text-[#f0c050] shadow-[0_0_10px_rgba(240,192,80,0.22)] flex-shrink-0">
                    <svg class="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.5-13h-1v1.1c-1.45.24-2.5 1.18-2.5 2.4 0 1.44 1.16 2.17 2.84 2.55 1.32.3 1.66.72 1.66 1.25 0 .64-.65 1.1-1.5 1.1-1.01 0-1.64-.46-1.82-1.22l-1.36.32c.24 1.18 1.15 1.98 2.68 2.2V17h1v-1.08c1.55-.25 2.5-1.22 2.5-2.52 0-1.55-1.15-2.26-2.88-2.64-1.28-.29-1.62-.64-1.62-1.16 0-.55.55-.98 1.4-.98.88 0 1.38.42 1.54 1.02l1.33-.35C14.03 8.21 13.3 7.45 12.5 7.12V7z"/>
                    </svg>
                </div>
                <div>
                    <div class="font-serif-dh text-xs font-bold text-[#f3e6c4] uppercase tracking-wider">${escapeHtml(t('gold.coins'))}</div>
                    <div class="text-[10px] text-[#d4a84f]">${escapeHtml(formatGoldSummary(total))}</div>
                </div>
            </div>
            <div class="flex items-center gap-1.5">
                <button type="button" onclick="changeCoin(-10)" class="px-2 h-9 rounded-lg bg-[#1d202b] hover:bg-[#2a2e3d] border border-[#3a3f52] text-[11px] font-bold text-[#cbd5e1] active:scale-90 transition">−10</button>
                <button type="button" onclick="changeCoin(-1)" class="w-9 h-9 rounded-lg bg-[#262936] hover:bg-[#323646] border border-[#d4a84f]/45 text-base font-bold text-[#f3e6c4] active:scale-90 transition">−</button>
                <button type="button" onclick="promptExactCoins()" title="${escapeHtml(t('gold.enterTitle'))}" class="min-w-[3.4rem] h-9 px-2 rounded-lg bg-[#12141b] border border-[#2f3342] hover:border-[#d4a84f]/60 text-center font-serif-dh text-lg font-bold text-[#fff3d1]">${total}</button>
                <button type="button" onclick="changeCoin(1)" class="w-9 h-9 rounded-lg bg-[#262936] hover:bg-[#323646] border border-[#d4a84f]/45 text-base font-bold text-[#f3e6c4] active:scale-90 transition">+</button>
                <button type="button" onclick="changeCoin(10)" class="px-2 h-9 rounded-lg bg-[#1d202b] hover:bg-[#2a2e3d] border border-[#3a3f52] text-[11px] font-bold text-[#cbd5e1] active:scale-90 transition">+10</button>
            </div>
        </div>
    `;
}

function createActionButtonsRow(item, actions, largeMode = false) {
    if (!Array.isArray(actions) || !actions.length) return null;
    const wrap = document.createElement('div');
    wrap.className = largeMode
        ? 'flex flex-col gap-2'
        : 'flex flex-wrap gap-1.5 px-3 pb-2.5 pt-1.5 border-t border-[#232633] bg-[#161822]';
    wrap.onclick = (e) => e.stopPropagation();

    actions.forEach(act => {
        const pairWrap = largeMode && act.hasRoll && act.damageFormula ? document.createElement('div') : null;
        if (pairWrap) pairWrap.className = 'flex gap-2';

        const btn = document.createElement('button');
        btn.type = 'button';

        let cls = 'bg-[#d4a84f]/20 hover:bg-[#d4a84f]/30 border-[#d4a84f]/55 text-[#f3e6c4]';
        let icon = '⚡';
        if (act.isSpellcast) {
            cls = 'bg-purple-500/20 hover:bg-purple-500/30 border-purple-400/55 text-purple-100';
            icon = '✨';
        } else if (act.isAttack) {
            cls = 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/55 text-rose-100';
            icon = '⚔';
        } else if (act.hasRoll) {
            icon = '🎲';
        }

        btn.className = largeMode
            ? `flex-1 py-3 px-4 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition ${cls}`
            : `px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 active:scale-95 transition ${cls}`;

        const meta = [];
        if (act.traitKey) {
            const trLabel = localizeTrait(act.traitKey, act.traitLabel);
            meta.push(act.isSpellcast ? `${t('traits.spellcast')} (${trLabel})` : trLabel);
        } else if (act.traitLabel) {
            meta.push(act.traitLabel);
        }
        if (act.damageFormula || act.damage) {
            meta.push(localizeDamageDisplay(act.damageFormula, act.damageTypeKeys, act.damage));
        }
        if (act.costs?.length) {
            meta.push(act.costs.map(c => `${c.value} ${localizeCostLabel(c.key, c.label)}`).join(', '));
        }

        btn.innerHTML = `<span>${icon} ${escapeHtml(act.name)}</span>${meta.length ? `<span class="opacity-80 ${largeMode ? 'text-[11px]' : 'text-[10px]'} font-normal">(${escapeHtml(meta.join(' • '))})</span>` : ''}`;
        btn.onclick = () => triggerItemAction(item, act);

        if (pairWrap) {
            pairWrap.appendChild(btn);
            const dmgBtn = document.createElement('button');
            dmgBtn.type = 'button';
            dmgBtn.className = 'py-3 px-4 rounded-xl border border-rose-500/50 bg-rose-950/60 hover:bg-rose-900/60 text-xs sm:text-sm font-bold text-rose-100 active:scale-[0.98] transition flex-shrink-0';
            dmgBtn.title = localizeDamageDisplay(act.damageFormula, act.damageTypeKeys, act.damage);
            dmgBtn.textContent = t('roll.damageBtn');
            dmgBtn.onclick = () => executeDamageRoll({
                itemId: item.id,
                actionId: act.id,
                label: `${item.name}: ${act.name}`,
                formula: act.damageFormula,
                damageTypes: act.damageTypes,
                damageTypeKeys: act.damageTypeKeys,
                isCritical: false
            });
            pairWrap.appendChild(dmgBtn);
            wrap.appendChild(pairWrap);
        } else {
            wrap.appendChild(btn);
            if (act.hasRoll && act.damageFormula) {
                const dmgBtn = document.createElement('button');
                dmgBtn.type = 'button';
                dmgBtn.className = 'px-2 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/50 hover:bg-rose-900/50 text-[11px] font-semibold text-rose-200 active:scale-95 transition';
                dmgBtn.title = localizeDamageDisplay(act.damageFormula, act.damageTypeKeys, act.damage);
                dmgBtn.textContent = t('roll.damageBtn');
                dmgBtn.onclick = () => executeDamageRoll({
                    itemId: item.id,
                    actionId: act.id,
                    label: `${item.name}: ${act.name}`,
                    formula: act.damageFormula,
                    damageTypes: act.damageTypes,
                    damageTypeKeys: act.damageTypeKeys,
                    isCritical: false
                });
                wrap.appendChild(dmgBtn);
            }
        }
    });

    return wrap;
}

function triggerItemAction(item, act) {
    const actor = getCurrentActor();
    if (!actor || !item || !act) return;

    if (act.hasRoll) {
        openRollModal({
            traitKey: act.traitKey || '',
            label: `${item.name}: ${act.name}`,
            itemId: item.id,
            actionId: act.id,
            actionType: act.actionType || 'action',
            isSpellcast: Boolean(act.isSpellcast),
            damageFormula: act.damageFormula || '',
            costs: Array.isArray(act.costs) ? act.costs : []
        });
        return;
    }

    if (appState.mode === 'ws') {
        bridge.send({
            type: 'item_action_use',
            actorId: actor.id,
            itemId: item.id,
            actionId: act.id,
            spendActionCosts: true
        });
        pulseSyncIndicator();
    } else {
        showToast(t('roll.actionUsedDemo', { item: item.name, action: act.name }), 'info');
    }
}

function renderStatuses(actor) {
    const listEl = document.getElementById('active-statuses-list');
    const countEl = document.getElementById('statuses-count');
    const toggleRow = document.getElementById('toggleable-conditions-row');
    if (!listEl || !countEl || !toggleRow) return;

    const activeList = Array.isArray(actor.statuses) ? actor.statuses : [];
    countEl.textContent = activeList.length ? t('status.count', { count: activeList.length }) : t('status.none');
    listEl.innerHTML = '';

    if (!activeList.length) {
        listEl.innerHTML = `<div class="text-xs text-[#6d7285] italic">${escapeHtml(t('status.empty'))}</div>`;
    } else {
        activeList.forEach(st => {
            const isExpanded = expandedStatusIds.has(st.id);
            const box = document.createElement('div');
            box.className = 'bg-[#161820] border border-[#e04f7a]/35 rounded-lg overflow-hidden';

            const row = document.createElement('div');
            row.className = 'px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-[#1c1f2a] transition';
            row.onclick = () => {
                if (expandedStatusIds.has(st.id)) expandedStatusIds.delete(st.id);
                else expandedStatusIds.add(st.id);
                renderStatuses(actor);
            };

            const iconHtml = st.img
                ? `<img src="${escapeHtml(st.img)}" alt="" class="w-6 h-6 rounded object-cover flex-shrink-0" onerror="this.remove();" />`
                : `<span class="w-6 h-6 rounded bg-[#e04f7a]/20 border border-[#e04f7a]/40 flex items-center justify-center text-[11px] flex-shrink-0">!</span>`;

            row.innerHTML = `
                <div class="flex items-center gap-2 min-w-0">
                    ${iconHtml}
                    <span class="text-xs font-semibold text-[#f3e6c4] truncate">${escapeHtml(localizeConditionName(st.statusId, st.name))}</span>
                </div>
                <span class="text-[10px] text-[#8c90a3]">${st.description ? (isExpanded ? '▲' : '▼') : ''}</span>
            `;
            box.appendChild(row);

            if (st.description && isExpanded) {
                const desc = document.createElement('div');
                desc.className = `px-3 pb-2.5 pt-1.5 border-t border-[#262936] bg-[#12141b] ${appState.prefs.applyFontAll ? 'card-readable-text' : 'text-xs'} text-[#cbd5e1] whitespace-pre-line`;
                desc.textContent = st.description;
                box.appendChild(desc);
            }
            listEl.appendChild(box);
        });
    }

    toggleRow.innerHTML = '';
    const toggles = Array.isArray(actor.toggleableConditions) ? actor.toggleableConditions : [];
    toggles.forEach(c => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition active:scale-95 ${
            c.active
                ? 'bg-[#e04f7a]/25 border-[#e04f7a] text-[#ffd6e4]'
                : 'bg-[#161820] border-[#2f3342] text-[#9b9fb2] hover:border-[#d4a84f]/50'
        }`;
        btn.textContent = (c.active ? '● ' : '○ ') + localizeConditionName(c.id, c.name);
        btn.onclick = () => toggleCondition(c.id);
        toggleRow.appendChild(btn);
    });
}

function renderFeatures(actor) {
    const box = document.getElementById('features-groups-list');
    if (!box) return;
    box.innerHTML = '';

    const groups = Array.isArray(actor.featureGroups) ? actor.featureGroups : [];
    if (!groups.length) {
        box.innerHTML = `<div class="dh-card rounded-xl p-5 text-center text-xs text-[#6d7285] italic">${escapeHtml(t('features.empty'))}</div>`;
        return;
    }

    const formColors = {
        passive: 'bg-slate-500/20 border-slate-500/35 text-slate-300',
        action: 'bg-amber-500/20 border-amber-500/40 text-amber-200',
        reaction: 'bg-sky-500/20 border-sky-500/40 text-sky-200',
        evolution: 'bg-purple-500/20 border-purple-500/40 text-purple-200'
    };

    groups.forEach(grp => {
        const section = document.createElement('div');
        section.className = 'dh-card-gold rounded-xl p-3.5 space-y-2.5';

        const titleEl = document.createElement('div');
        titleEl.className = 'font-serif-dh text-xs sm:text-sm font-bold text-[#f0c050] uppercase tracking-wider';
        titleEl.textContent = localizeGroupTitle(grp);
        section.appendChild(titleEl);

        (grp.items || []).forEach(feat => {
            const isExpanded = expandedFeatureIds.has(feat.id);
            const card = document.createElement('div');
            card.className = 'bg-[#161820] border border-[#2f3342] rounded-lg overflow-hidden';

            const header = document.createElement('div');
            header.className = 'p-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-[#1c1f2a] transition';
            header.onclick = () => {
                if (expandedFeatureIds.has(feat.id)) expandedFeatureIds.delete(feat.id);
                else expandedFeatureIds.add(feat.id);
                renderFeatures(actor);
            };

            const badgeCls = formColors[feat.featureForm] || formColors.passive;
            header.innerHTML = `
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="font-serif-dh ${appState.prefs.applyFontAll ? 'card-readable-title' : 'text-sm'} font-bold text-[#f3e6c4]">${escapeHtml(feat.name)}</span>
                        <span class="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${badgeCls}">${escapeHtml(localizeFeatureForm(feat.featureForm, feat.featureFormLabel))}</span>
                    </div>
                </div>
                <svg class="w-4 h-4 text-[#8c90a3] flex-shrink-0 transition-transform duration-150 ${isExpanded ? 'rotate-180 text-[#d4a84f]' : ''}" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/>
                </svg>
            `;
            card.appendChild(header);

            if (isExpanded) {
                const body = document.createElement('div');
                body.className = 'px-3 pb-3 pt-2 border-t border-[#262936] bg-[#12141b] space-y-2.5';

                const desc = document.createElement('div');
                desc.className = `${appState.prefs.applyFontAll ? 'card-readable-text' : 'text-xs leading-relaxed'} text-[#cbd5e1] whitespace-pre-line`;
                if (feat.description) desc.textContent = feat.description;
                else desc.innerHTML = `<span class="text-[#6d7285] italic">${escapeHtml(t('common.noDesc'))}</span>`;
                body.appendChild(desc);

                if (feat.resource) {
                    const resRow = document.createElement('div');
                    resRow.className = 'flex items-center justify-between bg-[#1a1c24] border border-[#2f3342] rounded-lg px-3 py-1.5';
                    const labelSpan = document.createElement('span');
                    labelSpan.className = 'text-xs text-[#cbd5e1]';
                    labelSpan.textContent = feat.resource.label || t('features.counter');

                    const ctrl = document.createElement('div');
                    ctrl.className = 'flex items-center gap-2';
                    const mBtn = document.createElement('button');
                    mBtn.type = 'button';
                    mBtn.className = 'w-7 h-7 rounded bg-[#262936] border border-[#3a3f52] text-xs font-bold';
                    mBtn.textContent = '−';
                    mBtn.onclick = () => changeFeatureResource(feat.id, -1);

                    const valSpan = document.createElement('span');
                    valSpan.className = 'text-xs font-bold text-[#f3e6c4] min-w-[2.2rem] text-center';
                    valSpan.textContent = `${feat.resource.value ?? 0}${feat.resource.max > 0 ? ' / ' + feat.resource.max : ''}`;

                    const pBtn = document.createElement('button');
                    pBtn.type = 'button';
                    pBtn.className = 'w-7 h-7 rounded bg-[#262936] border border-[#3a3f52] text-xs font-bold';
                    pBtn.textContent = '+';
                    pBtn.onclick = () => changeFeatureResource(feat.id, 1);

                    ctrl.append(mBtn, valSpan, pBtn);
                    resRow.append(labelSpan, ctrl);
                    body.appendChild(resRow);
                }

                const chatBtn = document.createElement('button');
                chatBtn.type = 'button';
                chatBtn.className = 'py-1.5 px-3 rounded-lg bg-[#1c2430] hover:bg-[#263244] border border-[#38bdf8]/40 text-xs font-semibold text-[#bae6fd] transition';
                chatBtn.textContent = t('features.toChat');
                chatBtn.onclick = () => sendFeatureToChat(feat.id);
                body.appendChild(chatBtn);

                card.appendChild(body);
            }

            const actionStrip = createActionButtonsRow(feat, feat.actions, false);
            if (actionStrip) card.appendChild(actionStrip);

            section.appendChild(card);
        });

        box.appendChild(section);
    });
}

function renderDomainCards(actor) {
    const allCards = Array.isArray(actor.domainCards) ? actor.domainCards : [];
    const loadoutCards = allCards.filter(c => !c.inVault);
    const vaultCards = allCards.filter(c => c.inVault);
    const maxSlots = actor.loadoutLimit?.max ?? 5;
    const curSlots = actor.loadoutLimit?.current ?? loadoutCards.length;

    const counterEl = document.getElementById('loadout-counter');
    const progressEl = document.getElementById('loadout-progress');
    if (counterEl) {
        counterEl.textContent = `${curSlots} / ${maxSlots}`;
        counterEl.className = `font-serif-dh text-base font-bold ${curSlots >= maxSlots ? 'text-rose-400' : 'text-[#f0c050]'}`;
    }
    if (progressEl) {
        progressEl.style.width = `${Math.min(100, Math.round((curSlots / Math.max(1, maxSlots)) * 100))}%`;
        progressEl.className = curSlots >= maxSlots
            ? 'h-full bg-gradient-to-r from-rose-500 to-amber-500 transition-all duration-300'
            : 'h-full bg-gradient-to-r from-[#d4a84f] to-[#f0c050] transition-all duration-300';
    }

    document.querySelectorAll('.domain-filter-btn').forEach(btn => {
        const f = btn.dataset.domainFilter;
        if (f === 'loadout') btn.textContent = t('domains.filterLoadout', { count: loadoutCards.length });
        else if (f === 'vault') btn.textContent = t('domains.filterVault', { count: vaultCards.length });
        else btn.textContent = t('domains.filterAll', { count: allCards.length });

        const active = f === appState.domainFilter;
        btn.className = `domain-filter-btn py-1.5 rounded-md text-[11px] font-semibold transition ${
            active
                ? 'bg-[#d4a84f]/25 text-[#f3e6c4] border border-[#d4a84f]/50'
                : 'text-[#8c90a3] hover:text-[#ebe9f2] border border-transparent'
        }`;
    });

    const listEl = document.getElementById('domain-cards-list');
    listEl.innerHTML = '';

    const shown = appState.domainFilter === 'loadout'
        ? loadoutCards
        : appState.domainFilter === 'vault'
            ? vaultCards
            : allCards;

    if (!shown.length) {
        listEl.innerHTML = `<div class="dh-card rounded-xl p-5 text-center text-xs text-[#6d7285] italic">${escapeHtml(
            appState.domainFilter === 'loadout'
                ? t('domains.emptyLoadout')
                : appState.domainFilter === 'vault'
                    ? t('domains.emptyVault')
                    : t('domains.emptyAll')
        )}</div>`;
        return;
    }

    shown.forEach(card => {
        const isExpanded = expandedCardIds.has(card.id);
        const dColor = card.domainColor || '#d4a84f';
        const el = document.createElement('div');
        el.className = 'dh-card rounded-xl overflow-hidden';
        el.style.borderLeft = `4px solid ${dColor}`;

        const header = document.createElement('div');
        header.className = 'p-3 flex items-center gap-3 cursor-pointer select-none hover:bg-[#1c1f2a] transition';
        header.onclick = () => toggleCardDescription(card.id);

        const thumb = card.img
            ? `<img src="${escapeHtml(card.img)}" alt="" class="w-10 h-10 rounded-lg object-cover border border-[#343848] flex-shrink-0" onerror="this.style.display='none';" />`
            : `<div class="w-10 h-10 rounded-lg flex items-center justify-center text-sm font-bold flex-shrink-0 border border-white/10" style="background:${dColor}22;color:${dColor};">✦</div>`;

        const statusBadge = card.inVault
            ? `<span class="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-500/20 border border-slate-500/35 text-slate-300">${escapeHtml(t('domains.vault'))}</span>`
            : `<span class="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#d4a84f]/20 border border-[#d4a84f]/45 text-[#f0c050]">${escapeHtml(t('domains.inHand'))}</span>`;

        header.innerHTML = `
            ${thumb}
            <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-serif-dh card-readable-title font-bold text-[#f3e6c4]">${escapeHtml(card.name)}</span>
                    ${statusBadge}
                </div>
                <div class="flex items-center gap-2 mt-0.5 text-[10px] text-[#9b9fb2] flex-wrap">
                    <span style="color:${dColor};font-weight:600;">${escapeHtml(localizeDomain(card.domain, card.domainLabel))}</span>
                    <span>•</span>
                    <span>${escapeHtml(localizeCardType(card.type, card.typeLabel))}</span>
                    <span>•</span>
                    <span>${escapeHtml(t('common.lvShort', { lv: card.level ?? 1 }))}</span>
                </div>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0">
                <span title="${escapeHtml(t('domains.recallTitle'))}" class="px-2 py-1 rounded-lg bg-[#2a1d36] border border-[#a855f7]/45 text-[11px] font-bold text-[#e9d5ff]">⚡ ${card.recallCost ?? 0}</span>
                <svg class="w-4 h-4 text-[#8c90a3] transition-transform duration-150 ${isExpanded ? 'rotate-180 text-[#d4a84f]' : ''}" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/>
                </svg>
            </div>
        `;

        const body = document.createElement('div');
        body.className = `${isExpanded ? 'block' : 'hidden'} px-3.5 pb-3.5 pt-2.5 border-t border-[#262936] bg-[#12141b] space-y-3`;

        const descEl = document.createElement('div');
        descEl.className = 'card-readable-text text-[#cbd5e1] whitespace-pre-line';
        if (card.description) descEl.textContent = card.description;
        else descEl.innerHTML = `<span class="text-[#6d7285] italic">${escapeHtml(t('common.noDesc'))}</span>`;
        body.appendChild(descEl);

        if (card.resource) {
            const resRow = document.createElement('div');
            resRow.className = 'flex items-center justify-between bg-[#1a1c24] border border-[#2f3342] rounded-lg px-3 py-2';
            const resLabel = card.resource.label || t('domains.tokens');
            const maxTxt = card.resource.max > 0 ? ` / ${card.resource.max}` : '';

            const labelSpan = document.createElement('span');
            labelSpan.className = 'text-xs text-[#cbd5e1]';
            labelSpan.textContent = resLabel;

            const ctrl = document.createElement('div');
            ctrl.className = 'flex items-center gap-2';

            const mBtn = document.createElement('button');
            mBtn.type = 'button';
            mBtn.className = 'w-7 h-7 rounded bg-[#262936] hover:bg-[#323646] border border-[#3a3f52] text-xs font-bold';
            mBtn.textContent = '−';
            mBtn.onclick = () => changeCardResource(card.id, -1);

            const valSpan = document.createElement('span');
            valSpan.className = 'text-xs font-bold text-[#f3e6c4] min-w-[2.4rem] text-center';
            valSpan.textContent = `${card.resource.value ?? 0}${maxTxt}`;

            const pBtn = document.createElement('button');
            pBtn.type = 'button';
            pBtn.className = 'w-7 h-7 rounded bg-[#262936] hover:bg-[#323646] border border-[#3a3f52] text-xs font-bold';
            pBtn.textContent = '+';
            pBtn.onclick = () => changeCardResource(card.id, 1);

            ctrl.append(mBtn, valSpan, pBtn);
            resRow.append(labelSpan, ctrl);
            body.appendChild(resRow);
        }

        const btns = document.createElement('div');
        btns.className = 'flex flex-wrap gap-2';

        if (card.inVault) {
            if ((card.recallCost ?? 0) > 0) {
                const recallBtn = document.createElement('button');
                recallBtn.type = 'button';
                recallBtn.className = 'flex-1 py-2 px-3 rounded-lg bg-[#a855f7]/25 hover:bg-[#a855f7]/35 border border-[#a855f7]/55 text-xs font-semibold text-[#e9d5ff] transition';
                recallBtn.textContent = t('domains.recallBtn', { cost: card.recallCost });
                recallBtn.onclick = () => moveDomainCard(card.id, false, true);

                const freeBtn = document.createElement('button');
                freeBtn.type = 'button';
                freeBtn.className = 'py-2 px-2.5 rounded-lg bg-[#222530] hover:bg-[#2f3342] border border-[#3a3f52] text-xs font-semibold text-[#cbd5e1] transition';
                freeBtn.textContent = t('domains.freeBtn');
                freeBtn.title = t('domains.freeTitle');
                freeBtn.onclick = () => moveDomainCard(card.id, false, false);

                btns.append(recallBtn, freeBtn);
            } else {
                const toLoadoutBtn = document.createElement('button');
                toLoadoutBtn.type = 'button';
                toLoadoutBtn.className = 'flex-1 py-2 px-3 rounded-lg bg-[#d4a84f]/25 hover:bg-[#d4a84f]/35 border border-[#d4a84f]/55 text-xs font-semibold text-[#f3e6c4] transition';
                toLoadoutBtn.textContent = t('domains.toLoadoutBtn');
                toLoadoutBtn.onclick = () => moveDomainCard(card.id, false, false);
                btns.appendChild(toLoadoutBtn);
            }
        } else {
            const toVaultBtn = document.createElement('button');
            toVaultBtn.type = 'button';
            toVaultBtn.className = 'flex-1 py-2 px-3 rounded-lg bg-[#222530] hover:bg-[#2f3342] border border-[#3a3f52] text-xs font-semibold text-[#cbd5e1] transition';
            toVaultBtn.textContent = t('domains.toVaultBtn');
            toVaultBtn.onclick = () => moveDomainCard(card.id, true, false);
            btns.appendChild(toVaultBtn);
        }

        const chatBtn = document.createElement('button');
        chatBtn.type = 'button';
        chatBtn.className = 'py-2 px-3 rounded-lg bg-[#1c2430] hover:bg-[#263244] border border-[#38bdf8]/40 text-xs font-semibold text-[#bae6fd] transition';
        chatBtn.textContent = t('domains.toChatBtn');
        chatBtn.onclick = () => sendDomainCardToChat(card.id);
        btns.appendChild(chatBtn);

        body.appendChild(btns);
        el.appendChild(header);
        const actionStrip = createActionButtonsRow(card, card.actions, false);
        if (actionStrip) el.appendChild(actionStrip);
        el.appendChild(body);
        listEl.appendChild(el);
    });
}

function openHandCardsModal() {
    const actor = getCurrentActor();
    if (!actor) return;
    appState.controlPanelOpen = false;
    document.getElementById('control-panel-card')?.classList.add('hidden');
    renderHandCardsGrid(actor);
    document.getElementById('modal-hand-cards').classList.remove('hidden');
}

function closeHandCardsModal() {
    document.getElementById('modal-hand-cards').classList.add('hidden');
}

function renderHandCardsGrid(actor) {
    const grid = document.getElementById('hand-cards-grid');
    const counter = document.getElementById('hand-modal-counter');
    if (!grid || !counter) return;

    const loadoutCards = (actor.domainCards || []).filter(c => !c.inVault);
    const maxSlots = actor.loadoutLimit?.max ?? 5;
    counter.textContent = `${loadoutCards.length} / ${maxSlots}`;
    grid.innerHTML = '';

    if (!loadoutCards.length) {
        grid.innerHTML = `
            <div class="col-span-full text-center py-8 space-y-3">
                <div class="text-sm text-[#9b9fb2]">${escapeHtml(t('hand.empty'))}</div>
                <button type="button" onclick="closeHandCardsModal(); switchTab('domains'); setDomainFilter('vault');" class="px-4 py-2 rounded-lg bg-[#d4a84f]/20 border border-[#d4a84f]/55 text-xs font-semibold text-[#f3e6c4]">
                    ${escapeHtml(t('hand.openVault'))}
                </button>
            </div>
        `;
        return;
    }

    loadoutCards.forEach(card => {
        const dColor = card.domainColor || '#d4a84f';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'text-left dh-card rounded-xl overflow-hidden hover:brightness-110 active:scale-[0.98] transition flex flex-col';
        btn.style.borderTop = `3px solid ${dColor}`;
        btn.onclick = () => openFocusedDomainCard(card.id);

        const thumb = card.img
            ? `<img src="${escapeHtml(card.img)}" alt="" class="w-11 h-11 rounded-lg object-cover border border-[#343848] flex-shrink-0" onerror="this.style.display='none';" />`
            : `<div class="w-11 h-11 rounded-lg flex items-center justify-center text-base font-bold flex-shrink-0 border border-white/10" style="background:${dColor}22;color:${dColor};">✦</div>`;

        const actionCount = Array.isArray(card.actions) ? card.actions.length : 0;
        const actionBadge = actionCount > 0
            ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/45 text-rose-200 font-semibold">${escapeHtml(t('hand.actionsBadge', { count: actionCount }))}</span>`
            : '';

        const snippet = (card.description || '').slice(0, 120) + ((card.description || '').length > 120 ? '…' : '');

        btn.innerHTML = `
            <div class="p-3 space-y-2 flex-1 flex flex-col">
                <div class="flex items-start gap-2.5">
                    ${thumb}
                    <div class="min-w-0 flex-1">
                        <div class="font-serif-dh card-readable-title font-bold text-[#f3e6c4] leading-snug">${escapeHtml(card.name)}</div>
                        <div class="flex items-center gap-1.5 text-[10px] text-[#9b9fb2] mt-0.5 flex-wrap">
                            <span style="color:${dColor};font-weight:600;">${escapeHtml(localizeDomain(card.domain, card.domainLabel))}</span>
                            <span>•</span>
                            <span>${escapeHtml(t('common.lvShort', { lv: card.level ?? 1 }))}</span>
                        </div>
                    </div>
                    <span class="px-1.5 py-0.5 rounded bg-[#2a1d36] border border-[#a855f7]/45 text-[10px] font-bold text-[#e9d5ff] flex-shrink-0">⚡ ${card.recallCost ?? 0}</span>
                </div>
                ${snippet ? `<div class="text-[11px] text-[#cbd5e1]/85 leading-snug line-clamp-2 flex-1">${escapeHtml(snippet)}</div>` : ''}
                <div class="flex items-center justify-between gap-2 pt-1 mt-auto">
                    <span class="text-[10px] text-[#8c90a3]">${escapeHtml(localizeCardType(card.type, card.typeLabel))}</span>
                    <div class="flex items-center gap-1.5">
                        ${actionBadge}
                        <span class="text-[10px] text-[#d4a84f] font-semibold">${escapeHtml(t('hand.openArrow'))}</span>
                    </div>
                </div>
            </div>
        `;
        grid.appendChild(btn);
    });
}

function openFocusedDomainCard(cardId) {
    appState.focusedCardId = cardId;
    if (!renderFocusedDomainCard(cardId)) return;
    document.getElementById('modal-hand-cards').classList.add('hidden');
    document.getElementById('modal-card-focus').classList.remove('hidden');
}

function renderFocusedDomainCard(cardId) {
    const actor = getCurrentActor();
    const card = (actor?.domainCards || []).find(c => c.id === cardId);
    if (!card) {
        closeFocusedDomainCard();
        return false;
    }

    const dColor = card.domainColor || '#d4a84f';
    const shell = document.getElementById('card-focus-shell');
    shell.style.borderColor = dColor;
    shell.style.boxShadow = `0 0 40px ${dColor}33, inset 0 0 24px rgba(0,0,0,0.4)`;

    document.getElementById('card-focus-recall').textContent = t('domains.recallShort', { cost: card.recallCost ?? 0 });
    document.getElementById('card-focus-title').textContent = card.name;
    document.getElementById('card-focus-meta').innerHTML = `
        <span style="color:${dColor};font-weight:700;">${escapeHtml(localizeDomain(card.domain, card.domainLabel))}</span>
        <span>•</span>
        <span>${escapeHtml(localizeCardType(card.type, card.typeLabel))}</span>
        <span>•</span>
        <span>${escapeHtml(t('common.levelFull', { lv: card.level ?? 1 }))}</span>
        ${card.inVault
            ? `<span class="px-1.5 py-0.5 rounded bg-slate-500/20 border border-slate-500/35 text-slate-300 text-[10px]">${escapeHtml(t('domains.vault'))}</span>`
            : `<span class="px-1.5 py-0.5 rounded bg-[#d4a84f]/20 border border-[#d4a84f]/45 text-[#f0c050] text-[10px]">${escapeHtml(t('domains.inHand'))}</span>`}
    `;

    const artEl = document.getElementById('card-focus-art');
    artEl.innerHTML = card.img
        ? `<img src="${escapeHtml(card.img)}" alt="" class="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover border border-white/15 shadow-lg" onerror="this.remove();" />`
        : `<div class="w-16 h-16 sm:w-20 sm:h-20 rounded-xl flex items-center justify-center text-3xl font-bold border border-white/15" style="background:${dColor}22;color:${dColor};">✦</div>`;

    const descEl = document.getElementById('card-focus-desc');
    if (card.description) descEl.textContent = card.description;
    else descEl.innerHTML = `<span class="text-[#6d7285] italic">${escapeHtml(t('common.noDesc'))}</span>`;

    const resWrap = document.getElementById('card-focus-resource');
    resWrap.innerHTML = '';
    if (card.resource) {
        const resRow = document.createElement('div');
        resRow.className = 'flex items-center justify-between bg-[#1a1c24] border border-[#2f3342] rounded-xl px-3.5 py-2.5';
        const maxTxt = card.resource.max > 0 ? ` / ${card.resource.max}` : '';

        const labelSpan = document.createElement('span');
        labelSpan.className = 'text-xs font-semibold text-[#cbd5e1]';
        labelSpan.textContent = card.resource.label || t('domains.tokens');

        const ctrl = document.createElement('div');
        ctrl.className = 'flex items-center gap-2.5';

        const mBtn = document.createElement('button');
        mBtn.type = 'button';
        mBtn.className = 'w-9 h-9 rounded-lg bg-[#262936] hover:bg-[#323646] border border-[#3a3f52] text-sm font-bold';
        mBtn.textContent = '−';
        mBtn.onclick = () => changeCardResource(card.id, -1);

        const valSpan = document.createElement('span');
        valSpan.className = 'font-serif-dh text-base font-bold text-[#f3e6c4] min-w-[3rem] text-center';
        valSpan.textContent = `${card.resource.value ?? 0}${maxTxt}`;

        const pBtn = document.createElement('button');
        pBtn.type = 'button';
        pBtn.className = 'w-9 h-9 rounded-lg bg-[#262936] hover:bg-[#323646] border border-[#3a3f52] text-sm font-bold';
        pBtn.textContent = '+';
        pBtn.onclick = () => changeCardResource(card.id, 1);

        ctrl.append(mBtn, valSpan, pBtn);
        resRow.append(labelSpan, ctrl);
        resWrap.appendChild(resRow);
    }

    const actionsBox = document.getElementById('card-focus-actions');
    actionsBox.innerHTML = '';
    const largeRow = createActionButtonsRow(card, card.actions, true);
    if (largeRow) {
        actionsBox.appendChild(largeRow);
    } else {
        actionsBox.innerHTML = `<div class="text-center text-xs text-[#6d7285] italic py-1">${escapeHtml(t('hand.noActions'))}</div>`;
    }

    document.getElementById('card-focus-chat-btn').onclick = () => sendDomainCardToChat(card.id);
    const vaultBtn = document.getElementById('card-focus-vault-btn');
    if (card.inVault) {
        vaultBtn.textContent = (card.recallCost ?? 0) > 0
            ? t('domains.recallShortBtn', { cost: card.recallCost })
            : t('domains.toLoadoutShort');
        vaultBtn.onclick = () => {
            moveDomainCard(card.id, false, (card.recallCost ?? 0) > 0);
        };
    } else {
        vaultBtn.textContent = t('domains.toVaultBtn');
        vaultBtn.onclick = () => {
            moveDomainCard(card.id, true, false);
            backToHandCardsModal();
        };
    }

    return true;
}

function backToHandCardsModal() {
    appState.focusedCardId = null;
    document.getElementById('modal-card-focus').classList.add('hidden');
    const actor = getCurrentActor();
    if (actor) renderHandCardsGrid(actor);
    document.getElementById('modal-hand-cards').classList.remove('hidden');
}

function closeFocusedDomainCard() {
    appState.focusedCardId = null;
    document.getElementById('modal-card-focus').classList.add('hidden');
}

function renderSlotRow(domPrefix, resourceKey, stat, filledClass, emptyClasses, icon) {
    const container = document.getElementById(`${domPrefix}-slots`);
    const label     = document.getElementById(`${domPrefix}-label`);
    const max = stat?.max ?? 0;
    const val = stat?.value ?? 0;
    label.textContent = `${val} / ${max}`;
    container.innerHTML = '';

    if (max === 0) {
        container.innerHTML = `<span class="text-xs text-[#6d7285] italic">${escapeHtml(t('res.noSlots'))}</span>`;
        return;
    }
    for (let i = 1; i <= max; i++) {
        const filled = i <= val;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `stat-slot ${filledClass} w-9 h-9 rounded-lg border text-xs font-bold ${filled ? 'filled' : emptyClasses}`;
        btn.textContent = filled ? icon : '';
        btn.onclick = () => toggleResourceSlot(resourceKey, i);
        container.appendChild(btn);
    }
}

function renderHopeRow(stat, scars = 0) {
    const container = document.getElementById('hope-slots');
    const label     = document.getElementById('hope-label');
    const max = stat?.max ?? 6;
    const val = stat?.value ?? 0;
    label.textContent = scars > 0 ? t('res.scarsLabel', { val, max, scars }) : `${val} / ${max}`;
    container.innerHTML = '';

    for (let i = 1; i <= max; i++) {
        const filled = i <= val;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `stat-slot slot-hope w-7 h-7 border ${filled ? 'filled' : 'bg-[#161820] border-[#4f4222]'}`;
        btn.onclick = () => toggleResourceSlot('hope', i);
        container.appendChild(btn);
    }
    for (let s = 0; s < scars; s++) {
        const scarEl = document.createElement('span');
        scarEl.title = t('res.scarTitle');
        scarEl.className = 'w-7 h-7 rotate-45 rounded-[5px] border border-rose-500/45 bg-rose-950/40 flex items-center justify-center text-rose-400 text-[11px] font-bold select-none';
        scarEl.innerHTML = '<span class="-rotate-45">⊘</span>';
        container.appendChild(scarEl);
    }
}

function renderSpecialResources(actor) {
    const container = document.getElementById('special-resources-slot');
    if (!container) return;

    const list = Array.isArray(actor.specialResources) ? actor.specialResources : [];
    container.innerHTML = '';
    if (!list.length) {
        container.classList.add('hidden');
        return;
    }
    container.classList.remove('hidden');

    list.forEach(res => {
        const block = document.createElement('div');
        block.className = 'pt-2.5 border-t border-[#2f3342]';

        if (res.kind === 'slots') {
            const isBlood = res.id === 'bloodTokens';
            const title = isBlood ? t('special.bloodTokens') : t('special.favor');
            const dotCls = isBlood ? 'bg-rose-500' : 'bg-emerald-400';
            const textCls = isBlood ? 'text-rose-300' : 'text-emerald-300';
            const slotCls = isBlood ? 'slot-blood' : 'slot-favor';
            const emptyCls = isBlood
                ? 'bg-[#161820] border-[#4c1d2b] text-[#6b2639]'
                : 'bg-[#161820] border-[#1c4237] text-[#285e4e]';
            const icon = isBlood ? '🩸' : '✦';
            const val = Math.max(0, Number(res.value ?? 0) || 0);
            const max = Math.max(Number(res.max ?? 6) || 6, val);

            const header = document.createElement('div');
            header.className = 'flex items-center justify-between mb-1.5 gap-2';
            header.innerHTML = `
                <span class="text-xs font-semibold ${textCls} uppercase tracking-wider flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full ${dotCls}"></span><span>${escapeHtml(title)}</span>
                </span>
                <div class="flex items-center gap-1.5">
                    <button type="button" onclick="adjustSpecialResource('${res.id}', -1)" class="w-6 h-6 rounded bg-[#161820] hover:bg-[#222530] border border-[#2f3342] text-xs font-bold text-[#cbd5e1] active:scale-90 transition">−</button>
                    <span class="text-xs font-bold ${textCls} min-w-[2.4rem] text-center">${val} / ${max}</span>
                    <button type="button" onclick="adjustSpecialResource('${res.id}', 1)" class="w-6 h-6 rounded bg-[#161820] hover:bg-[#222530] border border-[#2f3342] text-xs font-bold text-[#cbd5e1] active:scale-90 transition">+</button>
                </div>
            `;
            block.appendChild(header);

            const row = document.createElement('div');
            row.className = 'flex flex-wrap gap-1.5';
            for (let i = 1; i <= max; i++) {
                const filled = i <= val;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `stat-slot ${slotCls} w-8 h-8 rounded-lg border text-xs font-bold ${filled ? 'filled' : emptyCls}`;
                btn.textContent = filled ? icon : '';
                btn.onclick = () => toggleSpecialResourceSlot(res.id, i);
                row.appendChild(btn);
            }
            block.appendChild(row);
        } else if (res.kind === 'dicePool') {
            const dice = Array.isArray(res.dice) ? res.dice : [];
            const count = Math.max(1, Number(res.count ?? dice.length) || 1);
            const filledCount = dice.filter(v => v !== null && v !== undefined && Number(v) > 0).length;

            const header = document.createElement('div');
            header.className = 'flex items-center justify-between gap-2 mb-2 flex-wrap';
            header.innerHTML = `
                <span class="text-xs font-semibold text-[#fde047] uppercase tracking-wider flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-[#f0c050]"></span>
                    <span>${escapeHtml(t('special.prayerDice'))}</span>
                    <span class="text-[10px] opacity-80">(${filledCount}/${count})</span>
                </span>
                <div class="flex items-center gap-1.5">
                    <button type="button" onclick="rollAllPrayerDice()" class="px-2 py-1 rounded-md bg-[#d4a84f]/20 hover:bg-[#d4a84f]/30 border border-[#d4a84f]/55 text-[10px] font-bold text-[#f3e6c4] active:scale-95 transition">${escapeHtml(t('special.rollAll'))}</button>
                    <button type="button" onclick="resetAllPrayerDice()" class="px-2 py-1 rounded-md bg-[#161820] hover:bg-[#222530] border border-[#2f3342] text-[10px] font-semibold text-[#9b9fb2] hover:text-rose-300 active:scale-95 transition">${escapeHtml(t('special.resetAll'))}</button>
                </div>
            `;
            block.appendChild(header);

            const row = document.createElement('div');
            row.className = 'flex flex-wrap gap-2';
            for (let i = 0; i < count; i++) {
                const val = dice[i];
                const hasVal = val !== null && val !== undefined && Number(val) > 0;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `prayer-die-slot ${hasVal ? 'filled' : 'empty'}`;
                btn.onclick = () => openPrayerDieModal(i);
                btn.innerHTML = hasVal
                    ? `<span class="font-serif-dh text-lg font-extrabold leading-none">${val}</span><span class="text-[8.5px] text-[#f0c050]/85 uppercase mt-0.5">d4</span>`
                    : `<span class="text-[11px] font-bold">d4</span><span class="text-[9px] opacity-60">+</span>`;
                row.appendChild(btn);
            }
            block.appendChild(row);
        }

        container.appendChild(block);
    });
}
