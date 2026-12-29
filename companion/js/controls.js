// Domain cards, conditions, joystick movement, dice tray, and Death Move.

function toggleCardDescription(cardId) {
    if (expandedCardIds.has(cardId)) expandedCardIds.delete(cardId);
    else expandedCardIds.add(cardId);
    const actor = getCurrentActor();
    if (actor) renderDomainCards(actor);
}

function moveDomainCard(cardId, toVault, payRecallCost) {
    const actor = getCurrentActor();
    if (!actor || !Array.isArray(actor.domainCards)) return;
    const card = actor.domainCards.find(c => c.id === cardId);
    if (!card) return;

    if (!toVault) {
        const maxSlots = actor.loadoutLimit?.max ?? 5;
        const curSlots = actor.domainCards.filter(c => !c.inVault).length;
        if (curSlots >= maxSlots && !card.loadoutIgnore) {
            showToast(t('domains.noSlotsToast', { cur: curSlots, max: maxSlots }), 'error');
            return;
        }
    }

    if (appState.mode === 'ws') {
        bridge.send({
            type: 'domain_card_vault',
            actorId: actor.id,
            cardId,
            toVault,
            payRecallCost: Boolean(payRecallCost)
        });
        pulseSyncIndicator();
        return;
    }

    card.inVault = toVault;
    if (!toVault && payRecallCost && (card.recallCost ?? 0) > 0) {
        const st = actor.resources.stress;
        const next = Math.min(st.max, st.value + card.recallCost);
        const overflow = (st.value + card.recallCost) - st.max;
        st.value = next;
        showToast(
            overflow > 0
                ? t('domains.recalledOverflow', { name: card.name, overflow })
                : t('domains.recalled', { name: card.name, cost: card.recallCost }),
            overflow > 0 ? 'info' : 'success'
        );
    } else {
        showToast(toVault ? t('domains.movedToVault', { name: card.name }) : t('domains.movedToLoadout', { name: card.name }), 'success');
    }
    const newCount = actor.domainCards.filter(c => !c.inVault).length;
    actor.loadoutLimit = { current: newCount, max: actor.loadoutLimit?.max ?? 5, available: newCount < (actor.loadoutLimit?.max ?? 5) };
    saveDemoState();
    renderActiveCharacter();
}

function changeCardResource(cardId, delta) {
    const actor = getCurrentActor();
    if (!actor || !Array.isArray(actor.domainCards)) return;
    const card = actor.domainCards.find(c => c.id === cardId);
    if (!card || !card.resource) return;

    const max = Number(card.resource.max ?? 0);
    const nextVal = Math.max(0, max > 0 ? Math.min(max, (card.resource.value ?? 0) + delta) : (card.resource.value ?? 0) + delta);
    card.resource.value = nextVal;
    renderDomainCards(actor);
    if (appState.focusedCardId === cardId && !document.getElementById('modal-card-focus').classList.contains('hidden')) {
        renderFocusedDomainCard(cardId);
    }
    bridge.send({ type: 'domain_card_resource', actorId: actor.id, cardId, value: nextVal });
    pulseSyncIndicator();
}

function sendDomainCardToChat(cardId) {
    const actor = getCurrentActor();
    if (!actor) return;
    const card = (actor.domainCards || []).find(c => c.id === cardId);
    if (!card) return;

    if (appState.mode === 'ws') {
        bridge.send({ type: 'domain_card_to_chat', actorId: actor.id, cardId });
        pulseSyncIndicator();
    } else {
        showToast(t('domains.sentDemo', { name: card.name }), 'info');
    }
}

function toggleRangeRings() {
    const actor = getCurrentActor();
    if (!actor) return;
    const next = !actor.rangesActive;
    actor.rangesActive = next;
    updateRangesButtonUI();
    if (appState.mode === 'ws') {
        bridge.send({ type: 'toggle_ranges', actorId: actor.id, active: next });
        pulseSyncIndicator();
    } else {
        showToast(next ? t('panel.rangesOnDemo') : t('panel.rangesOffDemo'), 'info');
    }
}

function toggleCondition(conditionId) {
    const actor = getCurrentActor();
    if (!actor) return;
    if (appState.mode === 'ws') {
        bridge.send({ type: 'toggle_condition', actorId: actor.id, conditionId });
        pulseSyncIndicator();
        return;
    }
    const t = (actor.toggleableConditions || []).find(x => x.id === conditionId);
    if (!t) return;
    t.active = !t.active;
    if (t.active) {
        if (!Array.isArray(actor.statuses)) actor.statuses = [];
        actor.statuses.push({ id: `status-${t.id}`, statusId: t.id, name: t.name, img: '', description: t.description });
    } else {
        actor.statuses = (actor.statuses || []).filter(s => s.statusId !== t.id);
    }
    saveDemoState();
    renderStatuses(actor);
}

function changeFeatureResource(featureId, delta) {
    const actor = getCurrentActor();
    if (!actor) return;
    let target = null;
    for (const g of (actor.featureGroups || [])) {
        const found = (g.items || []).find(f => f.id === featureId);
        if (found) { target = found; break; }
    }
    if (!target || !target.resource) return;
    const max = Number(target.resource.max ?? 0);
    const nextVal = Math.max(0, max > 0 ? Math.min(max, (target.resource.value ?? 0) + delta) : (target.resource.value ?? 0) + delta);
    target.resource.value = nextVal;
    renderFeatures(actor);
    bridge.send({ type: 'feature_resource', actorId: actor.id, featureId, value: nextVal });
    pulseSyncIndicator();
}

function sendFeatureToChat(featureId) {
    const actor = getCurrentActor();
    if (!actor) return;
    if (appState.mode === 'ws') {
        bridge.send({ type: 'feature_to_chat', actorId: actor.id, featureId });
        pulseSyncIndicator();
    } else {
        showToast(t('roll.featureSentDemo'), 'info');
    }
}

function transformMoveBySeat(dx, dy, seat) {
    if (seat === 'top') return { dx: -dx, dy: -dy };
    if (seat === 'left') return { dx: -dy, dy: dx };
    if (seat === 'right') return { dx: dy, dy: -dx };
    return { dx, dy };
}

function updateJoystickSeatLabel() {
    const lbl = document.getElementById('joystick-seat-label');
    if (!lbl) return;
    const map = {
        bottom: '',
        top: t('panel.seatTop'),
        left: t('panel.seatLeft'),
        right: t('panel.seatRight')
    };
    const text = map[appState.prefs.seatPosition] || '';
    lbl.textContent = text;
    lbl.classList.toggle('hidden', !text);
}

function updateFloatingControlsVisibility() {
    const panelWidget = document.getElementById('control-panel-widget');
    const handFabWrap = document.getElementById('hand-cards-fab-wrap');
    const mindmapBtn = document.getElementById('header-mindmap-btn');
    const gmNote = document.getElementById('joystick-gm-note');
    const hasActor = Boolean(getCurrentActor());
    if (mindmapBtn) mindmapBtn.classList.toggle('hidden', !hasActor || !appState.gmMindmapEnabled);

    if (panelWidget) panelWidget.classList.toggle('hidden', !hasActor);
    if (handFabWrap) handFabWrap.classList.toggle('hidden', !hasActor);
    if (!hasActor) {
        appState.controlPanelOpen = false;
        document.getElementById('control-panel-card')?.classList.add('hidden');
    }
    if (gmNote) gmNote.classList.toggle('hidden', appState.gmJoystickEnabled);
    updateJoystickSeatLabel();

    const actor = getCurrentActor();
    if (actor) renderControlPanel(actor);
}

function toggleControlPanel() {
    const card = document.getElementById('control-panel-card');
    if (!card) return;
    appState.controlPanelOpen = !appState.controlPanelOpen;
    card.classList.toggle('hidden', !appState.controlPanelOpen);
    if (appState.controlPanelOpen) {
        const actor = getCurrentActor();
        if (actor) renderControlPanel(actor);
    }
}

function triggerPrimaryWeaponAttack() {
    const actor = getCurrentActor();
    if (!actor) return;
    const w = getPrimaryWeapon(actor);
    if (!w) {
        showToast(t('panel.noWeaponToast'), 'info');
        return;
    }
    appState.controlPanelOpen = false;
    document.getElementById('control-panel-card')?.classList.add('hidden');
    openRollModal({
        traitKey: w.traitKey || '',
        label: t('roll.attackPrefix', { name: w.name }),
        weaponId: w.id || ''
    });
}

function openDiceTrayFromPanel() {
    appState.controlPanelOpen = false;
    document.getElementById('control-panel-card')?.classList.add('hidden');
    openDiceTrayModal();
}

function sendTokenMove(rawDx, rawDy) {
    const actor = getCurrentActor();
    if (!actor) return;

    const move = getActorMovement(actor);
    if (move.remaining <= 0) {
        showToast(t('panel.noMovesToast'), 'info');
        return;
    }

    const now = Date.now();
    if (now - appState.lastMoveTs < 120) return;
    appState.lastMoveTs = now;

    const { dx, dy } = transformMoveBySeat(rawDx, rawDy, appState.prefs.seatPosition);

    if (appState.mode === 'ws') {
        bridge.send({ type: 'move_token', actorId: actor.id, dx, dy });
        pulseSyncIndicator();
    } else {
        actor.movement = { ...move, remaining: Math.max(0, move.remaining - 1) };
        saveDemoState();
        renderControlPanel(actor);
        showToast(t('panel.moveStepDemo', { dx, dy, rem: actor.movement.remaining, max: move.max }), 'info');
    }
}

function handleJoystickCenterClick() {
    const actor = getCurrentActor();
    if (!actor) return;
    const move = getActorMovement(actor);
    if (move.remaining > 0) {
        showToast(t('panel.stepsTitle', { rem: move.remaining, max: move.max, feet: move.remaining * move.feetPerStep }), 'info');
        return;
    }
    resetCharacterMovement();
}

function resetCharacterMovement() {
    const actor = getCurrentActor();
    if (!actor) return;
    const move = getActorMovement(actor);

    if (appState.mode === 'ws') {
        bridge.send({ type: 'reset_movement', actorId: actor.id });
        pulseSyncIndicator();
    } else {
        actor.movement = { ...move, remaining: move.max };
        saveDemoState();
        renderControlPanel(actor);
        showToast(t('panel.moveResetDemo', { name: actor.name }), 'success');
    }
}

function openDiceTrayModal() {
    renderDiceTrayUI();
    document.getElementById('modal-dice-tray').classList.remove('hidden');
}

function closeDiceTrayModal() {
    document.getElementById('modal-dice-tray').classList.add('hidden');
}

function renderDiceTrayUI() {
    const grid = document.getElementById('tray-dice-grid');
    const preview = document.getElementById('tray-formula-preview');
    const modVal = document.getElementById('tray-mod-val');
    if (!grid || !preview || !modVal) return;

    grid.innerHTML = '';
    const parts = [];
    TRAY_FACES.forEach(faces => {
        const count = appState.tray.dice[faces] || 0;
        if (count > 0) parts.push(`${count}d${faces}`);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `relative py-3 rounded-xl border font-serif-dh text-sm font-bold active:scale-90 transition ${
            count > 0
                ? 'bg-[#38bdf8]/20 border-[#38bdf8] text-[#e0f2fe]'
                : 'bg-[#161820] border-[#2f3342] text-[#cbd5e1] hover:border-[#38bdf8]/50'
        }`;
        btn.textContent = `d${faces}`;
        btn.onclick = () => {
            appState.tray.dice[faces] = Math.min(20, (appState.tray.dice[faces] || 0) + 1);
            renderDiceTrayUI();
        };
        if (count > 0) {
            const badge = document.createElement('span');
            badge.className = 'absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#38bdf8] text-[#0c121e] font-sans text-[10px] font-bold flex items-center justify-center';
            badge.textContent = count;
            btn.appendChild(badge);
        }
        grid.appendChild(btn);
    });

    const mod = appState.tray.flatBonus;
    modVal.textContent = mod > 0 ? `+${mod}` : `${mod}`;
    if (parts.length && mod !== 0) {
        preview.textContent = `${parts.join(' + ')} ${mod > 0 ? '+' : '−'} ${Math.abs(mod)}`;
    } else if (parts.length) {
        preview.textContent = parts.join(' + ');
    } else {
        preview.textContent = t('tray.empty');
    }
}

function changeTrayMod(d) {
    appState.tray.flatBonus = Math.max(-99, Math.min(99, appState.tray.flatBonus + d));
    renderDiceTrayUI();
}

function clearDiceTray() {
    TRAY_FACES.forEach(f => appState.tray.dice[f] = 0);
    appState.tray.flatBonus = 0;
    const inp = document.getElementById('tray-label-input');
    if (inp) inp.value = '';
    renderDiceTrayUI();
}

function submitCustomDiceRoll() {
    const actor = getCurrentActor();
    if (!actor) return;
    const totalDice = TRAY_FACES.reduce((acc, f) => acc + (appState.tray.dice[f] || 0), 0);
    if (!totalDice) {
        showToast(t('tray.needDie'), 'error');
        return;
    }
    const label = (document.getElementById('tray-label-input')?.value || '').trim() || t('tray.title');
    const diceCopy = { ...appState.tray.dice };
    const flatBonus = appState.tray.flatBonus;
    closeDiceTrayModal();

    if (appState.mode === 'ws') {
        showRollingOverlay(label);
        bridge.send({ type: 'roll_custom', actorId: actor.id, dice: diceCopy, flatBonus, label });
        pulseSyncIndicator();
        return;
    }

    showRollingOverlay(label);
    setTimeout(() => {
        hideRollingOverlay();
        const diceGroups = [];
        let total = flatBonus;
        TRAY_FACES.forEach(f => {
            const cnt = diceCopy[f] || 0;
            if (!cnt) return;
            const res = Array.from({ length: cnt }, () => 1 + Math.floor(Math.random() * f));
            total += res.reduce((a, b) => a + b, 0);
            diceGroups.push({ faces: f, number: cnt, results: res });
        });
        const formula = diceGroups.map(g => `${g.number}d${g.faces}`).join('+') + (flatBonus ? (flatBonus > 0 ? `+${flatBonus}` : `-${Math.abs(flatBonus)}`) : '');
        showRollResult({
            rollKind: 'custom',
            label,
            total,
            formula,
            diceGroups,
            flatBonus,
            diceBreakdown: diceGroups.map(g => `${g.number}d${g.faces}: [${g.results.join(', ')}]`).join(' • ')
        });
    }, 500);
}

function openDeathMoveModal() {
    document.getElementById('modal-death-move').classList.remove('hidden');
}

function closeDeathMoveModal() {
    document.getElementById('modal-death-move').classList.add('hidden');
}

function submitDeathMove(move) {
    const actor = getCurrentActor();
    closeDeathMoveModal();
    if (!actor) return;
    if (appState.mode === 'ws') {
        bridge.send({ type: 'death_move', actorId: actor.id, move });
        pulseSyncIndicator();
    } else {
        showToast(t('death.demoToast', { move }), 'info');
    }
}

function openMindmapPage() {
    window.location.href = '/mindmap';
}

function getSpecialResource(actor, resId) {
    if (!actor || !Array.isArray(actor.specialResources)) return null;
    return actor.specialResources.find(r => r.id === resId) || null;
}

function setSpecialResourceValue(resId, nextVal) {
    const actor = getCurrentActor();
    const res = getSpecialResource(actor, resId);
    if (!actor || !res) return;

    const clamped = Math.max(0, Math.min(20, Math.floor(Number(nextVal) || 0)));
    res.value = clamped;
    res.max = Math.max(res.baseMax || res.max || 6, clamped);
    renderSpecialResources(actor);

    if (appState.mode === 'ws') {
        bridge.send({ type: 'special_resource_set', actorId: actor.id, resourceId: resId, value: clamped });
        pulseSyncIndicator();
    } else {
        saveDemoState();
    }
}

function toggleSpecialResourceSlot(resId, slotIndex) {
    const actor = getCurrentActor();
    const res = getSpecialResource(actor, resId);
    if (!res) return;
    const nextVal = res.value === slotIndex ? slotIndex - 1 : slotIndex;
    setSpecialResourceValue(resId, nextVal);
}

function adjustSpecialResource(resId, delta) {
    const actor = getCurrentActor();
    const res = getSpecialResource(actor, resId);
    if (!res) return;
    setSpecialResourceValue(resId, (Number(res.value) || 0) + delta);
}

function openPrayerDieModal(slotIndex) {
    const actor = getCurrentActor();
    const res = getSpecialResource(actor, 'prayerDice');
    if (!res) return;

    appState.prayerModalSlotIndex = slotIndex;
    const curVal = res.dice?.[slotIndex];
    const hasVal = curVal !== null && curVal !== undefined && Number(curVal) > 0;

    const titleEl = document.getElementById('prayer-modal-title');
    if (titleEl) titleEl.textContent = t('special.prayerDieNum', { num: slotIndex + 1 });

    const spendRow = document.getElementById('prayer-spend-row');
    if (spendRow) spendRow.classList.toggle('hidden', !hasVal);

    document.querySelectorAll('.prayer-pick-btn').forEach((btn, idx) => {
        const active = hasVal && Number(curVal) === idx + 1;
        btn.className = `prayer-pick-btn py-2.5 rounded-xl border font-serif-dh text-base font-bold active:scale-95 transition ${
            active
                ? 'bg-[#f0c050]/30 border-[#f0c050] text-[#fff3d1]'
                : 'bg-[#161820] hover:bg-[#d4a84f]/25 border-[#2f3342] hover:border-[#d4a84f] text-[#f3e6c4]'
        }`;
    });

    document.getElementById('modal-prayer-die')?.classList.remove('hidden');
}

function closePrayerDieModal() {
    appState.prayerModalSlotIndex = null;
    document.getElementById('modal-prayer-die')?.classList.add('hidden');
}

function rollCurrentPrayerDie() {
    const actor = getCurrentActor();
    const idx = appState.prayerModalSlotIndex;
    if (!actor || idx === null || idx === undefined) return;
    closePrayerDieModal();

    if (appState.mode === 'ws') {
        showRollingOverlay(t('special.prayerTitle'));
        bridge.send({ type: 'prayer_die_roll', actorId: actor.id, slotIndex: idx, rollAll: false });
        pulseSyncIndicator();
        return;
    }

    const res = getSpecialResource(actor, 'prayerDice');
    if (!res) return;
    const val = 1 + Math.floor(Math.random() * 4);
    res.dice[idx] = val;
    saveDemoState();
    renderSpecialResources(actor);
    showToast(t('special.prayerRolledToast', { val }), 'success');
}

function rollAllPrayerDice() {
    const actor = getCurrentActor();
    const res = getSpecialResource(actor, 'prayerDice');
    if (!actor || !res) return;

    if (appState.mode === 'ws') {
        showRollingOverlay(t('special.prayerTitle'));
        bridge.send({ type: 'prayer_die_roll', actorId: actor.id, rollAll: true });
        pulseSyncIndicator();
        return;
    }

    let rolledAny = false;
    for (let i = 0; i < res.count; i++) {
        if (!res.dice[i]) {
            res.dice[i] = 1 + Math.floor(Math.random() * 4);
            rolledAny = true;
        }
    }
    if (!rolledAny) {
        for (let i = 0; i < res.count; i++) res.dice[i] = 1 + Math.floor(Math.random() * 4);
    }
    saveDemoState();
    renderSpecialResources(actor);
}

function setCurrentPrayerDieValue(val) {
    const actor = getCurrentActor();
    const idx = appState.prayerModalSlotIndex;
    if (!actor || idx === null || idx === undefined) return;
    closePrayerDieModal();

    const res = getSpecialResource(actor, 'prayerDice');
    if (res) {
        res.dice[idx] = val;
        renderSpecialResources(actor);
    }

    if (appState.mode === 'ws') {
        bridge.send({ type: 'prayer_die_set', actorId: actor.id, slotIndex: idx, value: val, spend: false });
        pulseSyncIndicator();
    } else {
        saveDemoState();
    }
}

function spendCurrentPrayerDie() {
    const actor = getCurrentActor();
    const idx = appState.prayerModalSlotIndex;
    if (!actor || idx === null || idx === undefined) return;
    const res = getSpecialResource(actor, 'prayerDice');
    const prevVal = res?.dice?.[idx] || 0;
    closePrayerDieModal();

    if (res) {
        res.dice[idx] = null;
        renderSpecialResources(actor);
    }

    if (appState.mode === 'ws') {
        bridge.send({ type: 'prayer_die_set', actorId: actor.id, slotIndex: idx, value: null, spend: true });
        pulseSyncIndicator();
    } else {
        saveDemoState();
        if (prevVal) showToast(t('special.prayerSpentToast', { val: prevVal }), 'info');
    }
}

function clearCurrentPrayerDie() {
    const actor = getCurrentActor();
    const idx = appState.prayerModalSlotIndex;
    if (!actor || idx === null || idx === undefined) return;
    closePrayerDieModal();

    const res = getSpecialResource(actor, 'prayerDice');
    if (res) {
        res.dice[idx] = null;
        renderSpecialResources(actor);
    }

    if (appState.mode === 'ws') {
        bridge.send({ type: 'prayer_die_set', actorId: actor.id, slotIndex: idx, value: null, spend: false });
        pulseSyncIndicator();
    } else {
        saveDemoState();
    }
}

function resetAllPrayerDice() {
    const actor = getCurrentActor();
    const res = getSpecialResource(actor, 'prayerDice');
    if (!actor || !res) return;

    res.dice = Array.from({ length: res.count }, () => null);
    renderSpecialResources(actor);

    if (appState.mode === 'ws') {
        bridge.send({ type: 'prayer_dice_reset', actorId: actor.id });
        pulseSyncIndicator();
    } else {
        saveDemoState();
        showToast(t('special.prayerResetToast'), 'info');
    }
}
