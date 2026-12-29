// Duality and damage roll modal, execution, and result presentation.

function openRollModal({
    traitKey = '',
    label = '',
    weaponId = '',
    experienceId = '',
    itemId = '',
    actionId = '',
    actionType = 'action',
    isSpellcast = false,
    damageFormula = '',
    costs = []
}) {
    const actor = getCurrentActor();
    if (!actor) return;

    appState.rollCtx = {
        traitKey,
        label: label || (traitKey ? localizeTrait(traitKey) : t('roll.checkFallback')),
        weaponId: weaponId || '',
        itemId: itemId || '',
        actionId: actionId || '',
        isSpellcast: Boolean(isSpellcast),
        damageFormula: damageFormula || '',
        costs: Array.isArray(costs) ? costs : [],
        spendActionCosts: true,
        advantage: 0,
        experienceId: experienceId || '',
        flatBonus: 0,
        actionType: actionType === 'reaction' ? 'reaction' : 'action'
    };

    refreshRollModalUI();
    document.getElementById('modal-roll').classList.remove('hidden');
}

function closeRollModal() {
    document.getElementById('modal-roll').classList.add('hidden');
}

function refreshRollModalUI() {
    const actor = getCurrentActor();
    if (!actor) return;
    const ctx = appState.rollCtx;
    const rawTrait = actor.traits?.[ctx.traitKey];
    const tVal = ctx.traitKey ? (typeof rawTrait === 'object' ? (rawTrait.value ?? 0) : (rawTrait ?? 0)) : 0;
    const tText = ctx.traitKey ? ` (${tVal >= 0 ? '+' : ''}${tVal})` : '';
    const tLabel = ctx.traitKey ? localizeTrait(ctx.traitKey) : '';

    document.getElementById('roll-modal-title').textContent = `${ctx.label}${tLabel && (ctx.weaponId || ctx.itemId) ? ` • ${tLabel}` : ''}${tText}`;
    document.getElementById('roll-flat-val').textContent = ctx.flatBonus > 0 ? `+${ctx.flatBonus}` : `${ctx.flatBonus}`;
    document.getElementById('roll-hope-avail').textContent = t('roll.hopeAvail', { val: actor.resources?.hope?.value ?? 0 });

    const costBox = document.getElementById('roll-action-costs-box');
    const costText = document.getElementById('roll-action-costs-text');
    const costChk = document.getElementById('roll-spend-costs');
    if (costBox && costText && costChk) {
        if (Array.isArray(ctx.costs) && ctx.costs.length > 0) {
            const costsStr = ctx.costs.map(c => `${c.value} ${localizeCostLabel(c.key, c.label)}`).join(' • ');
            costText.textContent = t('roll.costLabel', { costs: costsStr });
            costChk.checked = ctx.spendActionCosts;
            costChk.onchange = (e) => { ctx.spendActionCosts = Boolean(e.target.checked); };
            costBox.classList.remove('hidden');
        } else {
            costBox.classList.add('hidden');
        }
    }

    document.querySelectorAll('.roll-adv-btn').forEach(btn => {
        const v = Number(btn.dataset.adv);
        const active = v === ctx.advantage;
        let cls = 'bg-[#161820] border-[#2f3342] text-[#9b9fb2]';
        if (active && v === 0) cls = 'bg-[#d4a84f]/25 border-[#d4a84f] text-[#f3e6c4]';
        if (active && v === 1) cls = 'bg-emerald-500/25 border-emerald-400 text-emerald-200';
        if (active && v === -1) cls = 'bg-rose-500/25 border-rose-400 text-rose-200';
        btn.className = `roll-adv-btn py-2 rounded-lg text-xs font-semibold border transition ${cls}`;
    });

    document.querySelectorAll('.roll-type-btn').forEach(btn => {
        const active = btn.dataset.rtype === ctx.actionType;
        btn.className = `roll-type-btn h-8 rounded text-[11px] font-semibold transition ${
            active ? 'bg-[#d4a84f]/25 text-[#f3e6c4] border border-[#d4a84f]/50' : 'text-[#8c90a3] border border-transparent'
        }`;
    });

    const expBox = document.getElementById('roll-exp-list');
    expBox.innerHTML = '';
    const exps = actor.experiences || [];
    if (!exps.length) {
        expBox.innerHTML = `<span class="text-[11px] text-[#6d7285] italic">${escapeHtml(t('roll.noExp'))}</span>`;
    } else {
        const canAfford = (actor.resources?.hope?.value ?? 0) >= 1;
        exps.forEach(exp => {
            const active = ctx.experienceId === exp.id;
            const bonus = exp.value ?? 0;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `px-2.5 py-1.5 rounded-lg text-xs border transition ${
                active
                    ? 'bg-[#f0c050]/25 border-[#f0c050] text-[#fff3d1] font-semibold'
                    : canAfford
                        ? 'bg-[#161820] border-[#2f3342] text-[#cbd5e1] hover:border-[#d4a84f]/50'
                        : 'bg-[#161820] border-[#2f3342] text-[#6d7285] opacity-60'
            }`;
            btn.textContent = `${exp.name} (${bonus >= 0 ? '+' : ''}${bonus})`;
            btn.onclick = () => {
                if (!active && !canAfford) {
                    showToast(t('roll.noHopeToast'), 'error');
                    return;
                }
                ctx.experienceId = active ? '' : exp.id;
                refreshRollModalUI();
            };
            expBox.appendChild(btn);
        });
    }
}

function setRollAdvantage(val) { appState.rollCtx.advantage = val; refreshRollModalUI(); }
function setRollActionType(t) { appState.rollCtx.actionType = t; refreshRollModalUI(); }
function changeRollFlatMod(d) {
    appState.rollCtx.flatBonus = Math.max(-20, Math.min(20, appState.rollCtx.flatBonus + d));
    refreshRollModalUI();
}

function executeDualityRoll() {
    const actor = getCurrentActor();
    if (!actor) return;
    const ctx = appState.rollCtx;
    closeRollModal();

    if (appState.mode === 'ws') {
        showRollingOverlay(ctx.label);
        bridge.send({
            type: 'roll_duality',
            actorId: actor.id,
            traitKey: ctx.traitKey,
            label: ctx.label,
            weaponId: ctx.weaponId,
            itemId: ctx.itemId,
            actionId: ctx.actionId,
            isSpellcast: ctx.isSpellcast,
            spendActionCosts: Boolean(ctx.costs?.length && ctx.spendActionCosts),
            advantage: ctx.advantage,
            experienceId: ctx.experienceId,
            useHopeForExp: Boolean(ctx.experienceId),
            flatBonus: ctx.flatBonus,
            actionType: ctx.actionType
        });
        pulseSyncIndicator();
        return;
    }

    showRollingOverlay(ctx.label);
    setTimeout(() => {
        hideRollingOverlay();
        const hopeVal = 1 + Math.floor(Math.random() * 12);
        const fearVal = 1 + Math.floor(Math.random() * 12);
        const advVal = ctx.advantage !== 0 ? (1 + Math.floor(Math.random() * 6)) : 0;
        const rawT = actor.traits?.[ctx.traitKey];
        const traitValue = ctx.traitKey ? (typeof rawT === 'object' ? (rawT.value ?? 0) : (rawT ?? 0)) : 0;
        const exp = (actor.experiences || []).find(e => e.id === ctx.experienceId);
        const expBonus = exp ? Number(exp.value ?? 0) : 0;
        const isCritical = hopeVal === fearVal;
        const withHope = !isCritical && hopeVal > fearVal;
        const outcome = isCritical ? 'critical' : (withHope ? 'hope' : 'fear');
        const total = hopeVal + fearVal + (ctx.advantage * advVal) + traitValue + expBonus + ctx.flatBonus;

        const changes = [];
        if (exp) {
            actor.resources.hope.value = Math.max(0, actor.resources.hope.value - 1);
            changes.push(t('roll.chgSpendHopeExp'));
        }
        if (ctx.actionType !== 'reaction') {
            if (isCritical) {
                actor.resources.hope.value = Math.min(actor.resources.hope.max, actor.resources.hope.value + 1);
                if (actor.resources.stress.value > 0) actor.resources.stress.value -= 1;
                changes.push(t('roll.chgGainHopeCrit'), t('roll.chgClearStressCrit'));
            } else if (withHope) {
                actor.resources.hope.value = Math.min(actor.resources.hope.max, actor.resources.hope.value + 1);
                changes.push(t('roll.chgGainHope'));
            } else {
                appState.gmFear = Math.min(appState.gmFearMax, appState.gmFear + 1);
                changes.push(t('roll.chgGainFear'));
            }
        }
        saveDemoState();
        renderFearBar();
        renderActiveCharacter();

        const weapon = ctx.weaponId ? (actor.weapons || []).find(w => w.id === ctx.weaponId) : null;
        showRollResult({
            rollKind: 'duality',
            label: ctx.label,
            total,
            hopeVal,
            fearVal,
            hopeFaces: 12,
            fearFaces: 12,
            outcome,
            isCritical,
            isReaction: ctx.actionType === 'reaction',
            advantage: ctx.advantage,
            advVal,
            advFaces: 6,
            traitLabel: ctx.traitKey ? localizeTrait(ctx.traitKey) : '',
            traitValue,
            expName: exp?.name ?? '',
            expBonus,
            flatBonus: ctx.flatBonus,
            changes,
            weaponId: weapon?.id || '',
            itemId: ctx.itemId || '',
            actionId: ctx.actionId || '',
            weaponName: weapon?.name || ctx.label || '',
            weaponDamageFormula: weapon?.damageFormula || ctx.damageFormula || ''
        });
    }, 650);
}

function executeDamageRoll(targetOrWeaponId, isCriticalArg) {
    const actor = getCurrentActor();
    if (!actor) return;

    const opts = (targetOrWeaponId && typeof targetOrWeaponId === 'object')
        ? targetOrWeaponId
        : { weaponId: targetOrWeaponId || '', isCritical: Boolean(isCriticalArg) };

    const isCritical = Boolean(opts.isCritical);
    const w = opts.weaponId ? (actor.weapons || []).find(x => x.id === opts.weaponId) : null;
    const displayLabel = opts.label || w?.name || t('roll.damageWord');

    if (appState.mode === 'ws') {
        showRollingOverlay(t('roll.damagePrefix', { name: displayLabel }));
        bridge.send({
            type: 'roll_damage',
            actorId: actor.id,
            weaponId: opts.weaponId || '',
            itemId: opts.itemId || '',
            actionId: opts.actionId || '',
            isCritical
        });
        pulseSyncIndicator();
        return;
    }

    const formula = opts.formula || w?.damageFormula || '1d8';
    showRollingOverlay(t('roll.damagePrefix', { name: displayLabel }));
    setTimeout(() => {
        hideRollingOverlay();
        const m = formula.match(/(\d*)d(\d+)([+-]\d+)?/i);
        const count = m ? (parseInt(m[1], 10) || 1) : 1;
        const faces = m ? parseInt(m[2], 10) : 8;
        const mod = m && m[3] ? parseInt(m[3], 10) : 0;
        const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * faces));
        const critBonus = isCritical ? count * faces : 0;
        const total = rolls.reduce((a, b) => a + b, 0) + mod + critBonus;

        showRollResult({
            rollKind: 'damage',
            label: displayLabel,
            total,
            formula: isCritical ? `${formula}+${critBonus}` : formula,
            damageTypes: opts.damageTypes || w?.damageTypes || '',
            isCritical,
            critBonus,
            diceBreakdown: `${count}d${faces}: [${rolls.join(', ')}]`
        });
    }, 550);
}

function showRollingOverlay(label) {
    document.getElementById('rolling-label').textContent = t('roll.rollingSub', { label });
    document.getElementById('overlay-rolling').classList.remove('hidden');
    clearTimeout(appState.rollTimeout);
    appState.rollTimeout = setTimeout(() => hideRollingOverlay(), 8000);
}

function hideRollingOverlay() {
    clearTimeout(appState.rollTimeout);
    document.getElementById('overlay-rolling').classList.add('hidden');
}

function showRollResult(res) {
    appState.lastResult = res;
    const card = document.getElementById('roll-result-card');
    const kindEl = document.getElementById('res-kind-label');
    const titleEl = document.getElementById('res-title');
    const outcomeEl = document.getElementById('res-outcome');
    const totalEl = document.getElementById('res-total');
    const breakEl = document.getElementById('res-breakdown');
    const detailEl = document.getElementById('res-detail-line');
    const changesEl = document.getElementById('res-changes');
    const dmgBtn = document.getElementById('res-damage-btn');

    card.className = 'dh-card-gold rounded-2xl w-full max-w-sm p-5 text-center space-y-3.5';
    titleEl.textContent = res.label || 'Бросок';
    totalEl.textContent = res.total;
    breakEl.innerHTML = '';
    changesEl.innerHTML = '';
    dmgBtn.classList.add('hidden');

    if (res.rollKind === 'damage') {
        card.classList.add('roll-card-damage');
        kindEl.textContent = t('roll.damageTitle');
        const dmgTypeDisp = Array.isArray(res.damageTypeKeys) && res.damageTypeKeys.length
            ? res.damageTypeKeys.map(k => I18N.ru[`dmgType.${k}`] ? t(`dmgType.${k}`) : k).join('/')
            : (res.damageTypes || t('roll.damageWord'));
        outcomeEl.textContent = res.isCritical ? t('roll.critShort', { bonus: res.critBonus }) : dmgTypeDisp;
        outcomeEl.className = res.isCritical
            ? 'inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase border border-amber-400 text-amber-200 bg-amber-500/20'
            : 'inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase border border-rose-400/70 text-rose-200 bg-rose-500/20';
        breakEl.innerHTML = `
            <div class="col-span-2 bg-[#14161d] border border-[#2f3342] rounded-lg px-3 py-2 text-[#cbd5e1]">
                <div class="text-[10px] text-[#8c90a3] uppercase">${escapeHtml(t('roll.damageFormula'))}</div>
                <div class="font-bold text-sm text-[#f3e6c4]">${escapeHtml(res.formula || '')}</div>
            </div>
        `;
        detailEl.textContent = res.diceBreakdown || '';
    } else if (res.rollKind === 'custom') {
        card.classList.add('roll-card-custom');
        kindEl.textContent = t('tray.title');
        outcomeEl.textContent = res.formula || t('panel.dice');
        outcomeEl.className = 'inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider border border-sky-400/70 text-sky-200 bg-sky-500/20';
        breakEl.innerHTML = `
            <div class="col-span-2 bg-[#14161d] border border-[#2f3342] rounded-lg px-3 py-2 text-[#cbd5e1] text-left space-y-1">
                ${(res.diceGroups || []).map(g => `<div class="flex justify-between gap-2"><span class="text-[#7dd3fc] font-semibold">${g.number}d${g.faces}</span><span class="text-[#f3e6c4]">[${g.results.join(', ')}]</span></div>`).join('')}
                ${res.flatBonus ? `<div class="flex justify-between gap-2 border-t border-[#262936] pt-1"><span class="text-[#9b9fb2]">${escapeHtml(t('tray.mod'))}</span><span class="text-[#f3e6c4]">${res.flatBonus > 0 ? '+' : ''}${res.flatBonus}</span></div>` : ''}
            </div>
        `;
        detailEl.textContent = '';
    } else {
        kindEl.textContent = res.isReaction ? t('roll.dualityReaction') : t('roll.dualityTitle');
        if (res.outcome === 'critical') {
            card.classList.add('roll-card-critical');
            outcomeEl.textContent = t('roll.critOutcome');
            outcomeEl.className = 'inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase border border-yellow-300 text-yellow-200 bg-yellow-500/20';
        } else if (res.outcome === 'hope') {
            card.classList.add('roll-card-hope');
            outcomeEl.textContent = t('roll.hopeOutcome');
            outcomeEl.className = 'inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase border border-[#f0c050]/70 text-[#fde047] bg-[#f0c050]/15';
        } else {
            card.classList.add('roll-card-fear');
            outcomeEl.textContent = t('roll.fearOutcome');
            outcomeEl.className = 'inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase border border-[#e04f7a]/70 text-[#f9a8c4] bg-[#e04f7a]/15';
        }

        breakEl.innerHTML = `
            <div class="bg-[#1b1810] border border-[#f0c050]/45 rounded-lg p-2">
                <div class="text-[10px] uppercase text-[#f0c050]">${escapeHtml(t('roll.hopeDie', { faces: res.hopeFaces || 12 }))}</div>
                <div class="font-serif-dh text-xl font-bold text-[#fff3d1]">${res.hopeVal}</div>
            </div>
            <div class="bg-[#1d1218] border border-[#e04f7a]/45 rounded-lg p-2">
                <div class="text-[10px] uppercase text-[#e492aa]">${escapeHtml(t('roll.fearDie', { faces: res.fearFaces || 12 }))}</div>
                <div class="font-serif-dh text-xl font-bold text-[#ffd6e4]">${res.fearVal}</div>
            </div>
        `;

        const details = [];
        if (res.traitLabel && res.traitValue) details.push(`${res.traitLabel}: ${res.traitValue > 0 ? '+' : ''}${res.traitValue}`);
        if (res.advantage === 1) details.push(t('roll.detailAdv', { val: res.advVal }));
        if (res.advantage === -1) details.push(t('roll.detailDisadv', { val: res.advVal }));
        if (res.expName) details.push(`${res.expName}: ${res.expBonus >= 0 ? '+' : ''}${res.expBonus}`);
        if (res.flatBonus) details.push(t('roll.detailBonus', { val: `${res.flatBonus > 0 ? '+' : ''}${res.flatBonus}` }));
        detailEl.textContent = details.join(' • ');

        if (Array.isArray(res.changes)) {
            res.changes.forEach(ch => {
                const badge = document.createElement('span');
                badge.className = 'text-[10px] px-2 py-0.5 rounded bg-[#161820] border border-[#343848] text-[#cbd5e1]';
                badge.textContent = ch;
                changesEl.appendChild(badge);
            });
        }

        if ((res.weaponId || (res.itemId && res.actionId)) && res.weaponDamageFormula) {
            dmgBtn.classList.remove('hidden');
            dmgBtn.textContent = res.isCritical ? t('roll.damageCritBtn') : t('roll.damageRollBtn');
        }
    }

    document.getElementById('modal-roll-result').classList.remove('hidden');
}

function rollDamageFromResult() {
    const res = appState.lastResult;
    closeRollResultModal();
    if (res?.weaponId) {
        executeDamageRoll({ weaponId: res.weaponId, isCritical: Boolean(res.isCritical) });
    } else if (res?.itemId && res?.actionId) {
        executeDamageRoll({
            itemId: res.itemId,
            actionId: res.actionId,
            label: res.weaponName || res.label,
            formula: res.weaponDamageFormula,
            isCritical: Boolean(res.isCritical)
        });
    }
}

function closeRollResultModal() {
    document.getElementById('modal-roll-result').classList.add('hidden');
}
