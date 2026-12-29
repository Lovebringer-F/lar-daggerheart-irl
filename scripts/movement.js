// Token movement (8-direction joystick, collisions) and PIXI range rings.

import {
    MODULE_ID,
    SETTING_ENABLE_JOYSTICK,
    FLAG_MOVES_REMAINING
} from './constants.js';
import {
    loc,
    getActorMoveLimit,
    getActorMovesRemaining
} from './utils.js';

export const rangeOverlays = new Map();

export const movingActors = new Set();

export function isPixi8() {
    const ver = typeof PIXI !== 'undefined' ? String(PIXI.VERSION || '') : '';
    return Number.parseInt(ver, 10) >= 8;
}

export function getSceneRangeConfig() {
    const gridSize = Number(canvas.grid?.size ?? canvas.scene?.grid?.size ?? 100) || 100;
    const gridDist = Number(canvas.scene?.grid?.distance) || 1;
    const rs = canvas.scene?.rangeSettings;

    const defs = [
        { key: 'melee',     fallbackCells: 1,  fallbackLabel: 'Вплотную',     color: 0xe04848 },
        { key: 'veryClose', fallbackCells: 3,  fallbackLabel: 'Очень близко', color: 0xf59e0b },
        { key: 'close',     fallbackCells: 10, fallbackLabel: 'Близко',       color: 0x38bdf8 },
        { key: 'far',       fallbackCells: 20, fallbackLabel: 'Далеко',       color: 0xa855f7 }
    ];

    return defs.map(d => {
        let dist = null;
        if (rs && rs.enabled !== false) {
            const raw = rs[d.key] ?? rs.ranges?.[d.key];
            if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) dist = raw;
            else if (typeof raw?.distance === 'number' && Number.isFinite(raw.distance) && raw.distance > 0) dist = raw.distance;
        }
        if (dist === null) {
            const sysDist = Number(CONFIG?.DH?.GENERAL?.sceneRanges?.[d.key]?.distance) || d.fallbackCells;
            dist = sysDist * gridDist;
        }

        const labelKey = CONFIG?.DH?.GENERAL?.sceneRanges?.[d.key]?.label;
        const localized = labelKey ? game.i18n.localize(labelKey) : '';
        const label = (localized && localized !== labelKey) ? localized : d.fallbackLabel;

        return {
            key: d.key,
            distance: dist,
            radiusPx: (dist / gridDist) * gridSize,
            label,
            color: d.color
        };
    });
}

export function findActorToken(actor) {
    if (!canvas?.ready || !canvas?.tokens?.placeables?.length || !actor) return null;
    const matches = canvas.tokens.placeables.filter(t => t.document?.actorId === actor.id);
    if (!matches.length) return null;
    return matches.find(t => !t.document.hidden) ?? matches[0];
}

export function drawRingShape(graphics, radius, colorHex, lineAlpha, fillAlpha, lineWidth) {
    if (isPixi8() && typeof graphics.circle === 'function' && typeof graphics.stroke === 'function') {
        graphics.circle(0, 0, radius);
        if (fillAlpha > 0) graphics.fill({ color: colorHex, alpha: fillAlpha });
        graphics.stroke({ color: colorHex, alpha: lineAlpha, width: lineWidth });
    } else {
        graphics.lineStyle(lineWidth, colorHex, lineAlpha);
        if (fillAlpha > 0) graphics.beginFill(colorHex, fillAlpha);
        graphics.drawCircle(0, 0, radius);
        if (fillAlpha > 0) graphics.endFill();
    }
}

export function getRangeOverlayLayer() {
    return canvas?.interface?.grid ?? canvas?.controls ?? canvas?.tokens ?? null;
}

export function removeRangeOverlay(actorId) {
    const entry = rangeOverlays.get(actorId);
    if (!entry) return;
    try {
        if (entry.container?.parent) entry.container.parent.removeChild(entry.container);
        entry.container?.destroy?.({ children: true });
    } catch (_) {}
    rangeOverlays.delete(actorId);
}

export function clearAllRangeOverlays() {
    for (const actorId of Array.from(rangeOverlays.keys())) {
        removeRangeOverlay(actorId);
    }
}

export function toggleRangeRingsForActor(bridge, actor, requestedState) {
    const currentlyActive = rangeOverlays.has(actor.id);
    const shouldEnable = typeof requestedState === 'boolean' ? requestedState : !currentlyActive;

    if (!shouldEnable) {
        removeRangeOverlay(actor.id);
        bridge.send({ type: 'ranges_state', actorId: actor.id, active: false });
        return;
    }

    if (!canvas?.ready) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Feedback.SceneLoading')
        });
        return;
    }

    const token = findActorToken(actor);
    const layer = getRangeOverlayLayer();
    if (!token || !layer || typeof PIXI === 'undefined') {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Feedback.TokenNotFound')
        });
        bridge.send({ type: 'ranges_state', actorId: actor.id, active: false });
        return;
    }

    removeRangeOverlay(actor.id);

    const container = new PIXI.Container();
    container.eventMode = 'none';
    container.interactiveChildren = false;

    const graphics = new PIXI.Graphics();
    container.addChild(graphics);

    const tokenCenter = typeof token.getCenterPoint === 'function' ? token.getCenterPoint() : token.center;
    const tokenEdgeRadius = Math.max(Number(token.w ?? 0), Number(token.h ?? 0)) / 2;
    const ranges = getSceneRangeConfig();
    const pixi8 = isPixi8();

    for (const r of [...ranges].reverse()) {
        const radius = tokenEdgeRadius + r.radiusPx;
        drawRingShape(graphics, radius, r.color, 0.85, 0.05, 3);

        const textStyle = new PIXI.TextStyle({
            fontFamily: 'Inter, Arial, sans-serif',
            fontSize: 16,
            fontWeight: 'bold',
            fill: 0xf8fafc,
            stroke: pixi8 ? { color: 0x0e0f14, width: 4 } : 0x0e0f14,
            strokeThickness: pixi8 ? undefined : 4
        });
        const label = pixi8
            ? new PIXI.Text({ text: r.label, style: textStyle })
            : new PIXI.Text(r.label, textStyle);
        if (label.anchor?.set) label.anchor.set(0.5, 1);
        label.position.set(0, -radius - 4);
        container.addChild(label);
    }

    container.position.set(tokenCenter.x, tokenCenter.y);
    layer.addChild(container);
    rangeOverlays.set(actor.id, { container, tokenId: token.id });

    bridge.send({ type: 'ranges_state', actorId: actor.id, active: true });
}

export function syncRangeOverlayPosition(token) {
    const actorId = token?.document?.actorId;
    if (!actorId) return;
    const entry = rangeOverlays.get(actorId);
    if (!entry || entry.tokenId !== token.id) return;
    const center = typeof token.getCenterPoint === 'function' ? token.getCenterPoint() : token.center;
    if (center && entry.container) {
        entry.container.position.set(center.x, center.y);
    }
}

export async function moveActorToken(bridge, actor, dxRaw, dyRaw) {
    if (!game.settings.get(MODULE_ID, SETTING_ENABLE_JOYSTICK)) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'info',
            message: loc('LAR_DH.Feedback.JoystickDisabled')
        });
        return;
    }

    const remaining = getActorMovesRemaining(actor);
    if (remaining <= 0) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'info',
            message: loc('LAR_DH.Feedback.NoMovesLeft')
        });
        bridge.pushActor(actor);
        return;
    }

    const dx = Math.sign(Number(dxRaw) || 0);
    const dy = Math.sign(Number(dyRaw) || 0);
    if (dx === 0 && dy === 0) return;

    if (movingActors.has(actor.id)) return;
    const token = findActorToken(actor);
    if (!token || !canvas?.ready) {
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Feedback.TokenNotFound')
        });
        return;
    }

    movingActors.add(actor.id);
    try {
        const gridSizeX = Number(canvas.grid?.sizeX ?? canvas.grid?.size ?? 100) || 100;
        const gridSizeY = Number(canvas.grid?.sizeY ?? canvas.grid?.size ?? 100) || 100;
        const gridType = Number(canvas.scene?.grid?.type ?? 1);

        let stepX = dx * gridSizeX;
        let stepY = dy * gridSizeY;
        if (gridType === 0 && dx !== 0 && dy !== 0) {
            stepX = Math.round(stepX * Math.SQRT1_2);
            stepY = Math.round(stepY * Math.SQRT1_2);
        }

        let targetX = token.document.x + stepX;
        let targetY = token.document.y + stepY;

        if (gridType >= 2 && typeof canvas.grid?.getTopLeftPoint === 'function') {
            const snapped = canvas.grid.getTopLeftPoint({
                x: token.document.x + stepX + (token.w ?? gridSizeX) * 0.5,
                y: token.document.y + stepY + (token.h ?? gridSizeY) * 0.5
            });
            if (snapped && (snapped.x !== token.document.x || snapped.y !== token.document.y)) {
                targetX = snapped.x;
                targetY = snapped.y;
                stepX = targetX - token.document.x;
                stepY = targetY - token.document.y;
            }
        }

        const currentCenter = typeof token.getCenterPoint === 'function' ? token.getCenterPoint() : token.center;
        const targetCenter = {
            x: currentCenter.x + stepX,
            y: currentCenter.y + stepY
        };

        const rect = canvas.dimensions?.sceneRect;
        if (rect) {
            if (targetCenter.x < rect.x || targetCenter.x > rect.x + rect.width ||
                targetCenter.y < rect.y || targetCenter.y > rect.y + rect.height) {
                bridge.send({
                    type: 'action_feedback',
                    actorId: actor.id,
                    level: 'info',
                    message: loc('LAR_DH.Feedback.MapEdge')
                });
                return;
            }
        }

        let blocked = false;
        try {
            if (typeof token.checkCollision === 'function') {
                blocked = Boolean(token.checkCollision(targetCenter, { type: 'move', mode: 'any' }));
            } else if (CONFIG?.Canvas?.polygonBackends?.move?.testCollision) {
                blocked = Boolean(CONFIG.Canvas.polygonBackends.move.testCollision(
                    currentCenter,
                    targetCenter,
                    { type: 'move', mode: 'any' }
                ));
            }
        } catch (colErr) {
            console.warn(`[${MODULE_ID}] Wall collision check failed:`, colErr);
        }

        if (blocked) {
            bridge.send({
                type: 'action_feedback',
                actorId: actor.id,
                level: 'info',
                message: loc('LAR_DH.Feedback.WallBlocked')
            });
            return;
        }

        await token.document.update({ x: targetX, y: targetY });

        const nextRemaining = Math.max(0, remaining - 1);
        await actor.setFlag(MODULE_ID, FLAG_MOVES_REMAINING, nextRemaining);
    } catch (err) {
        console.error(`[${MODULE_ID}] Token movement failed:`, err);
        bridge.send({
            type: 'action_feedback',
            actorId: actor.id,
            level: 'error',
            message: loc('LAR_DH.Feedback.MoveFailed')
        });
    } finally {
        movingActors.delete(actor.id);
    }
}

export async function resetActorMovement(bridge, actor) {
    const maxMoves = getActorMoveLimit(actor);
    await actor.setFlag(MODULE_ID, FLAG_MOVES_REMAINING, maxMoves);

    try {
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `
                <div style="border:1px solid rgba(56,189,248,0.45);border-radius:8px;padding:8px 10px;background:rgba(18,20,27,0.92);color:#ebe9f2;font-size:12px;">
                    <span style="color:#7dd3fc;font-weight:bold;">↻</span> ${loc('LAR_DH.Chat.MoveReset', { name: foundry.utils.escapeHTML(actor.name) })}
                    <span style="opacity:0.75;">${loc('LAR_DH.Chat.MoveResetDetails', { max: maxMoves, feet: maxMoves * 5 })}</span>
                </div>
            `
        });
    } catch (err) {
        console.warn(`[${MODULE_ID}] Failed to post movement reset chat message:`, err);
    }

    bridge.send({
        type: 'action_feedback',
        actorId: actor.id,
        level: 'success',
        message: loc('LAR_DH.Chat.MoveResetFeedback', { name: actor.name })
    });
}
