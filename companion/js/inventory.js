// Navigation, resources, currency, inventory actions, and notes.

function selectCharacter(actorId) {
    appState.selectedActorId = actorId;
    safeStorageSet(STORAGE_KEY_ACTOR, actorId);
    appState.prefs = loadPrefsForActor(actorId);
    applyStaticI18n();
    applyClientPrefs();
    updateConnectionUI(appState.connStatus || 'demo');
    bridge.send({ type: 'select_actor', actorId });
    showScreen('sheet');
    renderActiveCharacter();
    syncResponsiveSlots();
    updateFloatingControlsVisibility();
}

function switchCharacter() {
    appState.selectedActorId = null;
    appState.controlPanelOpen = false;
    appState.focusedCardId = null;
    document.getElementById('control-panel-card')?.classList.add('hidden');
    document.getElementById('modal-hand-cards')?.classList.add('hidden');
    document.getElementById('modal-card-focus')?.classList.add('hidden');
    safeStorageRemove(STORAGE_KEY_ACTOR);
    renderCharacterSelection();
    showScreen('select');
    updateFloatingControlsVisibility();
}

function switchTab(tabName) {
    appState.activeTab = tabName;
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    document.getElementById(`tab-${tabName}`).classList.remove('hidden');
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
}

function setDomainFilter(filter) {
    appState.domainFilter = filter;
    const actor = getCurrentActor();
    if (actor) renderDomainCards(actor);
}

function toggleResourceSlot(resourceKey, slotIndex) {
    const actor = getCurrentActor();
    if (!actor || !actor.resources[resourceKey]) return;

    const stat = actor.resources[resourceKey];
    const prevValue = stat.value;
    stat.value = (stat.value === slotIndex) ? slotIndex - 1 : slotIndex;
    stat.value = Math.max(0, Math.min(stat.max, stat.value));
    const delta = stat.value - prevValue;

    renderActiveCharacter();
    if (resourceKey === 'armorScore') {
        bridge.send({ type: 'armor_delta', actorId: actor.id, delta });
        pulseSyncIndicator();
    } else {
        const foundryPath = FOUNDRY_RESOURCE_PATHS[resourceKey] || `system.resources.${resourceKey}.value`;
        pushActorPatch({ [foundryPath]: stat.value });
    }
}

function setTotalCoins(nextTotal) {
    const actor = getCurrentActor();
    if (!actor) return;
    const total = Math.max(0, Math.floor(Number(nextTotal) || 0));
    const breakdown = splitCoins(total);
    actor.gold = {
        coins: total,
        total,
        breakdown: {
            chests: breakdown.chests,
            bags: breakdown.bags,
            handfuls: breakdown.handfuls,
            coins: breakdown.coins
        }
    };
    renderCurrency(actor);
    bridge.send({ type: 'set_gold', actorId: actor.id, totalCoins: total });
    pulseSyncIndicator();
}

function changeCoin(delta) {
    const actor = getCurrentActor();
    if (!actor) return;
    const cur = typeof actor.gold === 'number' ? actor.gold : (actor.gold?.total ?? actor.gold?.coins ?? 0);
    setTotalCoins(Math.max(0, Math.floor(cur) + delta));
}

function promptExactCoins() {
    const actor = getCurrentActor();
    if (!actor) return;
    const cur = typeof actor.gold === 'number' ? actor.gold : (actor.gold?.total ?? actor.gold?.coins ?? 0);
    const input = prompt(t('gold.prompt'), String(cur));
    if (input === null) return;
    const parsed = Number.parseInt(input.replace(/[^\d]/g, ''), 10);
    if (!Number.isFinite(parsed)) return;
    setTotalCoins(parsed);
}

function toggleItemDescription(itemId) {
    if (expandedItemIds.has(itemId)) expandedItemIds.delete(itemId);
    else expandedItemIds.add(itemId);
    renderActiveCharacter();
}

function changeItemQty(itemId, delta) {
    const actor = getCurrentActor();
    if (!actor) return;
    const idx = actor.inventory.findIndex(i => i.id === itemId);
    if (idx === -1) return;

    const nextQty = actor.inventory[idx].qty + delta;
    if (nextQty <= 0) {
        actor.inventory.splice(idx, 1);
        expandedItemIds.delete(itemId);
    } else {
        actor.inventory[idx].qty = nextQty;
    }
    renderActiveCharacter();
    bridge.send({ type: 'item_qty', actorId: actor.id, itemId, qty: nextQty });
    pulseSyncIndicator();
}

function openAddItemModal() {
    document.getElementById('new-item-name').value = '';
    document.getElementById('new-item-qty').value = 1;
    document.getElementById('new-item-type').value = 'Предмет';
    document.getElementById('new-item-desc').value = '';
    document.getElementById('modal-add-item').classList.remove('hidden');
    setTimeout(() => document.getElementById('new-item-name').focus(), 50);
}

function closeAddItemModal() {
    document.getElementById('modal-add-item').classList.add('hidden');
}

function confirmAddItem() {
    const actor = getCurrentActor();
    if (!actor) return;

    const name = document.getElementById('new-item-name').value.trim();
    const qty = Math.max(1, parseInt(document.getElementById('new-item-qty').value, 10) || 1);
    const type = document.getElementById('new-item-type').value;
    const description = document.getElementById('new-item-desc').value.trim();

    if (!name) {
        showToast(t('addItem.needName'), 'error');
        return;
    }
    if (!Array.isArray(actor.inventory)) actor.inventory = [];
    actor.inventory.push({
        id: 'item-' + Date.now(),
        name,
        qty,
        itemType: type === 'Расходник' ? 'consumable' : 'loot',
        type,
        equipped: false,
        description
    });

    closeAddItemModal();
    renderActiveCharacter();
    bridge.send({ type: 'item_add', actorId: actor.id, item: { name, qty, type, description } });
    pulseSyncIndicator();
    showToast(t('addItem.added', { name }), 'success');
}

function getInventoryKind(item) {
    if (item?.itemType === 'weapon' || item?.type === 'Оружие') return 'weapon';
    if (item?.itemType === 'armor' || item?.type === 'Броня') return 'armor';
    if (item?.itemType === 'consumable' || item?.type === 'Расходник') return 'consumable';
    return 'loot';
}

function setInventoryFilter(filter) {
    appState.inventoryFilter = ['all', 'weapon', 'armor', 'other'].includes(filter) ? filter : 'all';
    const actor = getCurrentActor();
    if (actor) renderInventory(actor);
}

function toggleUnequippedWeaponsSection() {
    appState.showUnequippedWeapons = !appState.showUnequippedWeapons;
    const actor = getCurrentActor();
    if (actor) renderActiveCharacter();
}

function renderInventory(actor) {
    const invList = document.getElementById('inventory-list');
    if (!invList) return;
    invList.innerHTML = '';

    const allItems = Array.isArray(actor.inventory) ? actor.inventory : [];
    const countWeapon = allItems.filter(i => getInventoryKind(i) === 'weapon').length;
    const countArmor  = allItems.filter(i => getInventoryKind(i) === 'armor').length;
    const countOther  = allItems.filter(i => {
        const k = getInventoryKind(i);
        return k !== 'weapon' && k !== 'armor';
    }).length;

    document.querySelectorAll('.inv-filter-btn').forEach(btn => {
        const f = btn.dataset.invFilter;
        if (f === 'all') btn.textContent = t('inv.filterAll', { count: allItems.length });
        else if (f === 'weapon') btn.textContent = t('inv.filterWeapon', { count: countWeapon });
        else if (f === 'armor') btn.textContent = t('inv.filterArmor', { count: countArmor });
        else btn.textContent = t('inv.filterOther', { count: countOther });

        const active = f === appState.inventoryFilter;
        btn.className = `inv-filter-btn py-1.5 rounded-md text-[10.5px] font-semibold transition ${
            active
                ? 'bg-[#d4a84f]/25 text-[#f3e6c4] border border-[#d4a84f]/50'
                : 'text-[#8c90a3] hover:text-[#ebe9f2] border border-transparent'
        }`;
    });

    const shown = allItems.filter(item => {
        const k = getInventoryKind(item);
        if (appState.inventoryFilter === 'weapon') return k === 'weapon';
        if (appState.inventoryFilter === 'armor') return k === 'armor';
        if (appState.inventoryFilter === 'other') return k !== 'weapon' && k !== 'armor';
        return true;
    });

    if (!shown.length) {
        invList.innerHTML = `<div class="text-xs text-[#6d7285] italic text-center py-3">${escapeHtml(
            allItems.length ? t('inv.emptyCategory') : t('inv.emptyAll')
        )}</div>`;
        return;
    }

    shown.forEach(item => {
        const kind = getInventoryKind(item);
        const isGear = kind === 'weapon' || kind === 'armor';
        const isExpanded = expandedItemIds.has(item.id);
        const hasDesc = Boolean(item.description && item.description.trim());

        const typeColor = kind === 'weapon'
            ? 'text-rose-200 bg-rose-500/15 border-rose-500/35'
            : kind === 'armor'
                ? 'text-sky-200 bg-sky-500/15 border-sky-500/35'
                : kind === 'consumable'
                    ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                    : item.type === 'Квестовый'
                        ? 'text-amber-300 bg-amber-500/15 border-amber-500/30'
                        : 'text-[#9b9fb2] bg-[#222530] border-[#343848]';

        const card = document.createElement('div');
        card.className = `bg-[#161820] border rounded-lg overflow-hidden ${
            isGear && item.equipped ? 'border-[#d4a84f]/55' : 'border-[#2f3342]'
        }`;

        const header = document.createElement('div');
        header.className = 'px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer select-none hover:bg-[#1c1f2a] transition';
        header.onclick = () => toggleItemDescription(item.id);

        const iconHtml = item.img
            ? `<img src="${escapeHtml(item.img)}" alt="" class="w-8 h-8 rounded-md object-cover border border-[#343848] flex-shrink-0" onerror="this.style.display='none';" />`
            : (isGear
                ? `<span class="w-8 h-8 rounded-md bg-[#222530] border border-[#343848] flex items-center justify-center text-sm flex-shrink-0">${kind === 'weapon' ? '⚔' : '🛡'}</span>`
                : '');

        const extraBadges = [];
        if (isGear && item.equipped) {
            extraBadges.push(`<span class="text-[9px] uppercase tracking-wider px-1.5 rounded border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 font-semibold">${escapeHtml(t('inv.equipped'))}</span>`);
        }
        if (kind === 'weapon' && item.burden) {
            extraBadges.push(`<span class="text-[9px] px-1 rounded bg-[#222530] text-[#cbd5e1]">${escapeHtml(item.burden === 'twoHanded' ? t('weapons.2h') : t('weapons.1h'))}</span>`);
        }
        if (kind === 'weapon' && item.secondary) {
            extraBadges.push(`<span class="text-[9px] px-1 rounded bg-slate-500/20 text-slate-300">${escapeHtml(t('weapons.secondary'))}</span>`);
        }
        if (kind === 'armor' && item.armorScore > 0) {
            extraBadges.push(`<span class="text-[9px] px-1 rounded bg-sky-500/15 text-sky-200">${escapeHtml(t('inv.armorBadge', { score: item.armorScore }))}</span>`);
        }

        header.innerHTML = `
            <div class="flex items-center gap-2 min-w-0 flex-1">
                <svg class="w-4 h-4 text-[#8c90a3] flex-shrink-0 transition-transform duration-150 ${isExpanded ? 'rotate-180 text-[#d4a84f]' : ''}" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/>
                </svg>
                ${iconHtml}
                <div class="min-w-0 flex-1">
                    <div class="${appState.prefs.applyFontAll ? 'card-readable-title' : 'text-xs sm:text-sm'} text-[#ebe9f2] font-medium truncate">${escapeHtml(item.name)}</div>
                    <div class="flex items-center gap-1 flex-wrap mt-0.5">
                        <span class="inline-block text-[9px] uppercase tracking-wider px-1.5 rounded border ${typeColor}">${escapeHtml(localizeItemType(kind, item.type))}</span>
                        ${extraBadges.join('')}
                    </div>
                </div>
            </div>
        `;

        if (!isGear) {
            const qtyBox = document.createElement('div');
            qtyBox.className = 'flex items-center gap-1.5 flex-shrink-0';
            qtyBox.onclick = (e) => e.stopPropagation();

            const minusBtn = document.createElement('button');
            minusBtn.type = 'button';
            minusBtn.className = 'w-7 h-7 rounded bg-[#262936] hover:bg-[#323646] border border-[#3a3f52] text-xs font-bold active:scale-90 transition';
            minusBtn.textContent = '−';
            minusBtn.onclick = () => changeItemQty(item.id, -1);

            const qtySpan = document.createElement('span');
            qtySpan.className = 'w-6 text-center text-xs font-bold text-[#f3e6c4]';
            qtySpan.textContent = item.qty;

            const plusBtn = document.createElement('button');
            plusBtn.type = 'button';
            plusBtn.className = 'w-7 h-7 rounded bg-[#262936] hover:bg-[#323646] border border-[#3a3f52] text-xs font-bold active:scale-90 transition';
            plusBtn.textContent = '+';
            plusBtn.onclick = () => changeItemQty(item.id, 1);

            qtyBox.append(minusBtn, qtySpan, plusBtn);
            header.appendChild(qtyBox);
        } else {
            const tierSpan = document.createElement('span');
            tierSpan.className = 'text-[10px] font-semibold text-[#8c90a3] flex-shrink-0';
            tierSpan.textContent = t('common.tierShort', { tier: item.tier ?? 1 });
            header.appendChild(tierSpan);
        }

        const body = document.createElement('div');
        body.className = `${isExpanded ? 'block' : 'hidden'} px-3.5 pb-3 pt-2.5 border-t border-[#262936] bg-[#12141b] space-y-2.5`;

        if (kind === 'weapon') {
            const stats = document.createElement('div');
            stats.className = 'grid grid-cols-2 gap-1.5 text-[11px]';
            const traitDisp = localizeTrait(item.traitKey, item.trait);
            const rangeDisp = localizeRange(item.rangeKey, item.range);
            const dmgDisp = localizeDamageDisplay(item.damageFormula, item.damageTypeKeys, item.damage);
            const burdenDisp = localizeBurden(item.burden, item.burdenLabel);
            stats.innerHTML = `
                <div class="bg-[#181b24] border border-[#2a2e3d] rounded px-2.5 py-1.5"><span class="text-[#8c90a3]">${escapeHtml(t('inv.traitLabel'))}</span> <span class="text-[#ebe9f2] font-medium">${escapeHtml(traitDisp)}</span></div>
                <div class="bg-[#181b24] border border-[#2a2e3d] rounded px-2.5 py-1.5"><span class="text-[#8c90a3]">${escapeHtml(t('inv.rangeLabel'))}</span> <span class="text-[#ebe9f2] font-medium">${escapeHtml(rangeDisp)}</span></div>
                <div class="bg-[#181b24] border border-[#2a2e3d] rounded px-2.5 py-1.5"><span class="text-[#8c90a3]">${escapeHtml(t('inv.damageLabel'))}</span> <span class="text-[#f3e6c4] font-semibold">${escapeHtml(dmgDisp)}</span></div>
                <div class="bg-[#181b24] border border-[#2a2e3d] rounded px-2.5 py-1.5"><span class="text-[#8c90a3]">${escapeHtml(t('inv.burdenLabel'))}</span> <span class="text-[#ebe9f2] font-medium">${escapeHtml(burdenDisp)}</span></div>
            `;
            body.appendChild(stats);
        } else if (kind === 'armor') {
            const stats = document.createElement('div');
            stats.className = 'grid grid-cols-2 gap-1.5 text-[11px]';
            const thrText = item.thresholds ? `${item.thresholds.major} / ${item.thresholds.severe}` : '—';
            stats.innerHTML = `
                <div class="bg-[#181b24] border border-[#2a2e3d] rounded px-2.5 py-1.5"><span class="text-[#8c90a3]">${escapeHtml(t('inv.armorScoreLabel'))}</span> <span class="text-[#7dd3fc] font-bold">${item.armorScore ?? 0}</span></div>
                <div class="bg-[#181b24] border border-[#2a2e3d] rounded px-2.5 py-1.5"><span class="text-[#8c90a3]">${escapeHtml(t('inv.thresholdsLabel'))}</span> <span class="text-[#ebe9f2] font-medium">${escapeHtml(thrText)}</span></div>
            `;
            body.appendChild(stats);
        }

        const descEl = document.createElement('div');
        descEl.className = `${appState.prefs.applyFontAll ? 'card-readable-text' : 'text-xs leading-relaxed'} text-[#cbd5e1] whitespace-pre-line`;
        if (hasDesc) descEl.textContent = item.description;
        else descEl.innerHTML = `<span class="text-[#6d7285] italic">${escapeHtml(t('common.noDesc'))}</span>`;
        body.appendChild(descEl);

        if (isGear && Array.isArray(item.features) && item.features.length) {
            const featBox = document.createElement('div');
            featBox.className = 'space-y-1 pt-1 border-t border-[#232633]';
            item.features.forEach(f => {
                const fRow = document.createElement('div');
                fRow.className = 'text-[11px] text-[#cbd5e1]';
                fRow.innerHTML = `<span class="text-[#d4a84f] font-semibold">${escapeHtml(f.name)}</span>${f.description ? `: ${escapeHtml(f.description)}` : ''}`;
                featBox.appendChild(fRow);
            });
            body.appendChild(featBox);
        }

        if (isGear) {
            const actionRow = document.createElement('div');
            actionRow.className = 'flex flex-wrap gap-1.5 pt-2 border-t border-[#232633]';
            actionRow.onclick = (e) => e.stopPropagation();

            const eqBtn = document.createElement('button');
            eqBtn.type = 'button';
            eqBtn.className = item.equipped
                ? 'flex-1 py-2 px-2.5 rounded-lg bg-[#222530] hover:bg-[#2f3342] border border-[#3a3f52] text-[11px] font-semibold text-[#cbd5e1] transition active:scale-95'
                : 'flex-1 py-2 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/55 text-[11px] font-bold text-emerald-200 transition active:scale-95';
            eqBtn.textContent = item.equipped ? t('inv.unequipBtn') : t('inv.equipBtn');
            eqBtn.onclick = () => toggleEquipItem(item.id);

            const sellBtn = document.createElement('button');
            sellBtn.type = 'button';
            sellBtn.className = 'py-2 px-3 rounded-lg bg-[#d4a84f]/20 hover:bg-[#d4a84f]/30 border border-[#d4a84f]/55 text-[11px] font-semibold text-[#f3e6c4] transition active:scale-95';
            sellBtn.textContent = t('inv.sellBtn');
            sellBtn.onclick = () => openSellItemModal(item.id);

            const dropBtn = document.createElement('button');
            dropBtn.type = 'button';
            dropBtn.className = 'py-2 px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/45 text-[11px] font-semibold text-rose-200 transition active:scale-95';
            dropBtn.textContent = t('inv.dropBtn');
            dropBtn.onclick = () => openDropItemModal(item.id);

            actionRow.append(eqBtn, sellBtn, dropBtn);
            body.appendChild(actionRow);
        }

        card.append(header, body);
        invList.appendChild(card);
    });
}

function rebuildDemoWeapons(actor) {
    const eq = (actor.inventory || [])
        .filter(i => getInventoryKind(i) === 'weapon' && i.equipped)
        .sort((a, b) => (a.secondary ? 1 : 0) - (b.secondary ? 1 : 0));

    actor.weapons = eq.map(w => ({
        id: w.id,
        name: w.name,
        traitKey: w.traitKey || '',
        trait: w.trait || '—',
        range: w.range || '—',
        damage: w.damage || '—',
        damageFormula: w.damageFormula || '',
        damageTypes: w.damageTypes || '',
        isUnarmed: false,
        isSecondary: Boolean(w.secondary),
        equipped: true,
        burden: w.burden || 'oneHanded',
        burdenLabel: w.burdenLabel || 'Одноручное',
        tier: w.tier || 1
    }));
}

function toggleEquipItem(itemId) {
    const actor = getCurrentActor();
    if (!actor) return;

    if (appState.mode === 'ws') {
        bridge.send({ type: 'toggle_equip_item', actorId: actor.id, itemId });
        pulseSyncIndicator();
        return;
    }

    const item = (actor.inventory || []).find(i => i.id === itemId);
    if (!item) return;
    const kind = getInventoryKind(item);
    if (kind !== 'weapon' && kind !== 'armor') return;

    if (item.equipped) {
        item.equipped = false;
        showToast(t('toast.unequipped', { name: item.name }), 'info');
    } else if (kind === 'armor') {
        (actor.inventory || []).forEach(other => {
            if (getInventoryKind(other) === 'armor') other.equipped = false;
        });
        item.equipped = true;
        showToast(t('toast.armorOn', { name: item.name }), 'success');
    } else {
        const isTwoHanded = item.burden === 'twoHanded';
        const isSecondary = Boolean(item.secondary);
        (actor.inventory || []).forEach(other => {
            if (getInventoryKind(other) !== 'weapon' || other.id === item.id || !other.equipped) return;
            if (isTwoHanded || other.burden === 'twoHanded' || Boolean(other.secondary) === isSecondary) {
                other.equipped = false;
            }
        });
        item.equipped = true;
        showToast(t('toast.weaponOn', { name: item.name }), 'success');
    }

    rebuildDemoWeapons(actor);
    saveDemoState();
    renderActiveCharacter();
}

function openSellItemModal(itemId) {
    const actor = getCurrentActor();
    const item = (actor?.inventory || []).find(i => i.id === itemId);
    if (!item) return;

    const defaultPrice = Math.max(0, Math.floor(Number(item.price) || 0));
    appState.itemModalCtx = {
        itemId: item.id,
        itemName: item.name,
        itemType: getInventoryKind(item),
        equipped: Boolean(item.equipped),
        price: defaultPrice
    };

    document.getElementById('sell-item-name').textContent = item.name;
    document.getElementById('sell-equipped-warn').classList.toggle('hidden', !item.equipped);
    document.getElementById('sell-price-input').value = defaultPrice;
    updateSellModalPreview();
    document.getElementById('modal-sell-item').classList.remove('hidden');
}

function closeSellItemModal() {
    document.getElementById('modal-sell-item').classList.add('hidden');
}

function onSellPriceInput(val) {
    const parsed = Math.max(0, Math.floor(Number.parseInt(val, 10) || 0));
    appState.itemModalCtx.price = parsed;
    updateSellModalPreview();
}

function adjustSellPrice(delta, reset = false) {
    const next = reset ? 0 : Math.max(0, (appState.itemModalCtx.price || 0) + delta);
    appState.itemModalCtx.price = next;
    document.getElementById('sell-price-input').value = next;
    updateSellModalPreview();
}

function updateSellModalPreview() {
    const p = Math.max(0, Math.floor(appState.itemModalCtx.price || 0));
    document.getElementById('sell-price-breakdown').textContent = formatGoldSummary(p);
    document.getElementById('sell-confirm-btn').textContent = p > 0 ? t('sell.confirm', { price: p }) : t('sell.confirmZero');
}

function confirmSellItem() {
    const actor = getCurrentActor();
    const ctx = appState.itemModalCtx;
    if (!actor || !ctx.itemId) return;
    const priceCoins = Math.max(0, Math.floor(ctx.price || 0));
    closeSellItemModal();

    if (appState.mode === 'ws') {
        bridge.send({ type: 'item_sell', actorId: actor.id, itemId: ctx.itemId, priceCoins });
        expandedItemIds.delete(ctx.itemId);
        pulseSyncIndicator();
        return;
    }

    actor.inventory = (actor.inventory || []).filter(i => i.id !== ctx.itemId);
    expandedItemIds.delete(ctx.itemId);
    rebuildDemoWeapons(actor);
    if (priceCoins > 0) {
        const cur = typeof actor.gold === 'number' ? actor.gold : (actor.gold?.total ?? actor.gold?.coins ?? 0);
        setTotalCoins(Math.floor(cur) + priceCoins);
    }
    saveDemoState();
    renderActiveCharacter();
    showToast(priceCoins > 0 ? t('sell.soldToast', { name: ctx.itemName, price: priceCoins }) : t('sell.givenToast', { name: ctx.itemName }), 'success');
}

function openDropItemModal(itemId) {
    const actor = getCurrentActor();
    const item = (actor?.inventory || []).find(i => i.id === itemId);
    if (!item) return;

    appState.itemModalCtx = {
        itemId: item.id,
        itemName: item.name,
        itemType: getInventoryKind(item),
        equipped: Boolean(item.equipped),
        price: 0
    };

    document.getElementById('drop-item-name').textContent = t('drop.title', { name: item.name });
    document.getElementById('drop-equipped-warn').classList.toggle('hidden', !item.equipped);
    document.getElementById('modal-drop-item').classList.remove('hidden');
}

function closeDropItemModal() {
    document.getElementById('modal-drop-item').classList.add('hidden');
}

function confirmDropItem() {
    const actor = getCurrentActor();
    const ctx = appState.itemModalCtx;
    if (!actor || !ctx.itemId) return;
    closeDropItemModal();

    if (appState.mode === 'ws') {
        bridge.send({ type: 'item_drop', actorId: actor.id, itemId: ctx.itemId });
        expandedItemIds.delete(ctx.itemId);
        pulseSyncIndicator();
        return;
    }

    actor.inventory = (actor.inventory || []).filter(i => i.id !== ctx.itemId);
    expandedItemIds.delete(ctx.itemId);
    rebuildDemoWeapons(actor);
    saveDemoState();
    renderActiveCharacter();
    showToast(t('drop.toast', { name: ctx.itemName }), 'info');
}

let notesDebounceTimer = null;
function flushNotesSave() {
    const actor = getCurrentActor();
    if (!actor) return;
    clearTimeout(notesDebounceTimer);
    pushActorPatch({ 'system.biography.connections': actor.notes || '' });
    const statusEl = document.getElementById('notes-sync-status');
    if (statusEl) {
        statusEl.textContent = t('notes.synced');
        statusEl.className = 'text-[10px] text-emerald-400 uppercase tracking-wider';
    }
}

function handleNotesInput(value) {
    const actor = getCurrentActor();
    if (!actor) return;
    actor.notes = value;
    const statusEl = document.getElementById('notes-sync-status');
    if (statusEl) {
        statusEl.textContent = t('notes.saving');
        statusEl.className = 'text-[10px] text-amber-400 uppercase tracking-wider';
    }
    clearTimeout(notesDebounceTimer);
    notesDebounceTimer = setTimeout(() => {
        pushActorPatch({ 'system.biography.connections': actor.notes });
        if (statusEl) {
            statusEl.textContent = t('notes.synced');
            statusEl.className = 'text-[10px] text-emerald-400 uppercase tracking-wider';
        }
    }, 450);
}

function pushActorPatch(patch) {
    const actor = getCurrentActor();
    if (!actor) return;
    bridge.send({ type: 'update_actor', actorId: actor.id, patch });
    pulseSyncIndicator();
}
