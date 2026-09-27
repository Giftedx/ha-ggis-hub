import type { SceneElements } from '../app/shell';
import { createDoorStatusAnnouncer } from '../app/door-status';
import {
  recordDoorEntry,
  recordLockedChap,
  recordVisit,
  type HubProgressStore,
} from '../app/progress';
import { createKeyboardInputSampler } from '../engine/input';
import { INITIAL_FIXED_STEP_STATE, pumpFixedStep } from '../engine/fixed-step';
import type { GameInstance, GameModule, GameMountOptions } from '../engine/game-module';
import { InputLogWriter } from '../engine/input-log';
import { HUB_GAME_REGISTRY, getGameById, validateRoomRegistryCoherence } from '../games/registry';
import { chapRetortAt } from './chap';
import { createHubRoomController } from './room';
import { createLaunchPlan, performLaunch } from '../navigation/launch';
import { createBrowserLaunchNavigator } from '../navigation/browser-navigator';
import {
  createCanvasRoomRenderer,
  computeVisualDoorBounds,
  type VisualDoorBounds,
} from '../render/canvas-room';
import { initializeHubBoundaryV2 } from '../wasm/boundary';
import { loadGeneratedHubWasm } from '../wasm/generated-loader';

export const HUB_BOTHY_GAME_ID = 'hub-bothy';

/** Status-region fallback for a visitor the bothy has seen before (DESIGN.md
 *  voice.open) — shown whenever they're not at a door. Reduced-motion keeps
 *  its own quieter line ahead of this. */
export const RETURNING_VISITOR_GREETING = "back again — the fire's been kept in for ye.";

/** Matches hub_core::sim::InputSnapshot interact bit (bit 4). */
const INTERACT_BIT = 0b1_0000;

const POINTER_DEADZONE = 18;

export interface BothyModuleDeps {
  readonly progressStore: HubProgressStore;
  /** Fire the chap-chap knock; called only inside the visitor's own chap gesture. */
  readonly playChapKnock: () => void;
}

export function createBothyGameModule(
  shell: SceneElements,
  { progressStore, playChapKnock }: BothyModuleDeps
): GameModule {
  return {
    id: HUB_BOTHY_GAME_ID,
    title: 'ha.ggis Hub',
    async mount(_target: HTMLElement, options: GameMountOptions): Promise<GameInstance> {
      const seedParam = new URLSearchParams(window.location.search).get('seed');
      const seed =
        seedParam !== null && /^\d+$/.test(seedParam) ? BigInt(seedParam) : BigInt(Date.now());

      // Hub progress (ggis_hub_save) is host-side only: it never enters the
      // Rust sim, so seeds, state hashes, and replays are untouched by it.
      let progress = recordVisit(progressStore.load());
      progressStore.save(progress);

      const wasmInitStart = performance.now();
      const boundary = await initializeHubBoundaryV2(loadGeneratedHubWasm, seed);
      const roomRegistryErrors = validateRoomRegistryCoherence(
        boundary.room.doors,
        HUB_GAME_REGISTRY
      );
      if (roomRegistryErrors.length > 0) {
        boundary.destroy();
        throw new Error(`Room/registry mismatch: ${roomRegistryErrors.join('; ')}`);
      }
      const wasmInitMs = performance.now() - wasmInitStart;

      const canvasSurface = {
        get width() {
          return 540;
        },
        get height() {
          return 360;
        },
        /* v8 ignore next — called by canvas-room.ts internals; mocked at createCanvasRoomRenderer boundary in tests */
        getContext(kind: '2d') {
          return shell.canvas.getContext(kind);
        },
      };

      const fixedVisualGatePhase = new URLSearchParams(window.location.search).get(
        'visualGatePhase'
      );
      const parsedVisualGatePhase =
        fixedVisualGatePhase !== null && /^\d+(?:\.\d+)?$/.test(fixedVisualGatePhase)
          ? Number(fixedVisualGatePhase)
          : undefined;
      const fixedPhaseSeconds =
        parsedVisualGatePhase !== undefined &&
        Number.isFinite(parsedVisualGatePhase) &&
        parsedVisualGatePhase >= 0 &&
        parsedVisualGatePhase <= 86_400
          ? parsedVisualGatePhase
          : undefined;

      const renderer = createCanvasRoomRenderer(canvasSurface, boundary.room, {
        reducedMotion: options.reducedMotion,
        fixedPhaseSeconds,
      });
      const keyboard = createKeyboardInputSampler(window);
      const inputLog = new InputLogWriter({
        seed,
        coreApiVersion: boundary.apiVersion,
        startedAtUtcMs: BigInt(Date.now()),
        initialStateHash: boundary.stateHash(),
      });

      let pointerActive = false;
      let pointerWorldX = 0;
      let pointerWorldY = 0;
      let paused = false;
      let rafId = 0;
      let firstFrameRafId = 0;
      let destroyed = false;

      const room = createHubRoomController({ boundary, renderer });
      const statusStartedAtMs = performance.now();
      const announceDoorStatus = createDoorStatusAnnouncer({
        status: shell.status,
        scene: shell.scene,
        registry: HUB_GAME_REGISTRY,
        fallbackText: options.reducedMotion
          ? 'reduced motion · the bothy bides quiet'
          : (nowMs) =>
              progress.visits >= 2 && nowMs - statusStartedAtMs < 4_000
                ? RETURNING_VISITOR_GREETING
                : '',
      });

      const logicalSurface = { width: 540, height: 360 } as const;
      const visualDoorBounds = computeVisualDoorBounds(logicalSurface, boundary.room);
      const launchNavigator = createBrowserLaunchNavigator();

      function samplePackedInput(): number {
        const v = keyboard.snapshot();
        let bits = 0;
        if (v.x !== 0 || v.y !== 0) {
          if (v.x > 0) bits |= 0b01;
          else if (v.x < 0) bits |= 0b10;
          if (v.y > 0) bits |= 0b01 << 2;
          else if (v.y < 0) bits |= 0b10 << 2;
        } else if (pointerActive) {
          const snapshot = room.lastSnapshot();
          const dx = pointerWorldX - snapshot.playerX;
          const dy = pointerWorldY - snapshot.playerY;
          if (Math.hypot(dx, dy) > POINTER_DEADZONE) {
            if (dx > POINTER_DEADZONE * 0.4) bits |= 0b01;
            else if (dx < -POINTER_DEADZONE * 0.4) bits |= 0b10;
            if (dy > POINTER_DEADZONE * 0.4) bits |= 0b01 << 2;
            else if (dy < -POINTER_DEADZONE * 0.4) bits |= 0b10 << 2;
          }
        }
        if (keyboard.interactHeld()) {
          bits |= INTERACT_BIT;
        }
        return bits;
      }

      function launchDoorById(doorId: string): void {
        const game = getGameById(HUB_GAME_REGISTRY, doorId);
        if (game === undefined) {
          shell.status.textContent = 'that door leads nowhere yet';
          return;
        }
        const plan = createLaunchPlan(game);
        if (plan.kind !== 'launchable') {
          /* v8 ignore next — createLaunchPlan only returns launchable|unavailable; game.title fallback is unreachable */
          const title = plan.kind === 'unavailable' ? plan.title : game.title;
          shell.status.textContent = `${title} door — comin’ soon.`;
          return;
        }
        // Tally the entry before navigating: performLaunch tears this page
        // down, so a save afterwards could race the unload and lose it.
        progress = recordDoorEntry(progress, game.id);
        progressStore.save(progress);
        performLaunch(plan, launchNavigator);
      }

      // Answer a chap on the coming-soon door. The hint banner trains every
      // visitor to "chap a door tae go in"; the locked door must respond to
      // that verb, not sit silent. Rotates a Scots retort through the status
      // line shared by visible chrome and assistive technology. The rotation
      // index is the persisted lifetime count, so the conversation picks up
      // where it left off on the visitor's next visit.
      function chapLockedDoor(): void {
        const retort = chapRetortAt(progress.lockedChaps);
        progress = recordLockedChap(progress);
        progressStore.save(progress);
        playChapKnock();
        shell.status.textContent = retort.spoken;
      }

      function maybeLaunchFromInteract(interactEdge: boolean): void {
        if (!interactEdge) return;
        const snapshot = room.lastSnapshot();
        const door = snapshot.doors[snapshot.interactionDoorIndex];
        if (door === undefined) return;
        if (snapshot.interactionKind === 'launchable') {
          launchDoorById(door.id);
        } else if (snapshot.interactionKind === 'locked') {
          chapLockedDoor();
        }
      }

      function pointerToWorld(event: PointerEvent): { x: number; y: number } {
        const snapshot = room.lastSnapshot();
        const rect = shell.canvas.getBoundingClientRect();
        return {
          x: ((event.clientX - rect.left) / rect.width) * snapshot.worldWidth,
          y: ((event.clientY - rect.top) / rect.height) * snapshot.worldHeight,
        };
      }

      const onPointerDown = (event: PointerEvent): void => {
        const rect = shell.canvas.getBoundingClientRect();
        /* v8 ignore next — devicePixelRatio is always ≥1 in browser and test stubs */
        const dpr = Math.round(window.devicePixelRatio || 1);
        const logicalX = ((event.clientX - rect.left) / rect.width) * (shell.canvas.width / dpr);
        const logicalY = ((event.clientY - rect.top) / rect.height) * (shell.canvas.height / dpr);
        const snapshot = room.lastSnapshot();
        for (const vb of visualDoorBounds) {
          const doorSnap = snapshot.doors.find((d) => d.id === vb.id);
          /* v8 ignore next — visualDoorBounds always mirrors snapshot doors; registry coherence is validated at mount */
          if (doorSnap === undefined) continue;
          if (
            logicalX >= vb.x &&
            logicalX <= vb.x + vb.width &&
            logicalY >= vb.y &&
            logicalY <= vb.y + vb.height
          ) {
            if (doorSnap.status === 'launchable') {
              launchDoorById(vb.id);
            } else {
              chapLockedDoor();
            }
            return;
          }
        }
        const { x: worldX, y: worldY } = pointerToWorld(event);
        pointerActive = true;
        pointerWorldX = worldX;
        pointerWorldY = worldY;
        shell.canvas.setPointerCapture(event.pointerId);
      };

      const onPointerMove = (event: PointerEvent): void => {
        if (!pointerActive) return;
        const { x, y } = pointerToWorld(event);
        pointerWorldX = x;
        pointerWorldY = y;
      };

      const endPointer = (event: PointerEvent): void => {
        if (!pointerActive) return;
        pointerActive = false;
        if (shell.canvas.hasPointerCapture(event.pointerId)) {
          shell.canvas.releasePointerCapture(event.pointerId);
        }
      };

      const onBeforeUnload = (): void => {
        const bytes = inputLog.finish(stepState.tick, boundary.stateHash());
        (window as unknown as { __lastHaggisLog?: Uint8Array }).__lastHaggisLog = bytes;
      };

      shell.canvas.addEventListener('pointerdown', onPointerDown);
      shell.canvas.addEventListener('pointermove', onPointerMove);
      shell.canvas.addEventListener('pointerup', endPointer);
      shell.canvas.addEventListener('pointercancel', endPointer);
      window.addEventListener('beforeunload', onBeforeUnload);

      room.render();
      announceDoorStatus(room.lastSnapshot(), performance.now());
      firstFrameRafId = requestAnimationFrame(() => {
        performance.mark('hub:firstFrame');
      });

      const winHooks = window as unknown as {
        __roomSnapshot?: () => unknown;
        __launchableDoorVisualBounds?: () => readonly VisualDoorBounds[];
        __stateHash?: () => bigint;
        __replayHaggisLog?: (logBytes: Uint8Array) => bigint;
        __seed?: bigint;
        __setPaused?: (paused: boolean) => void;
        __advance?: (ticks: number) => number;
      };
      /* v8 ignore start — browser-only dev/smoke hooks; read-only and must not mutate normal play */
      winHooks.__roomSnapshot = () => room.lastSnapshot();
      // Test/debug-only hook for browser smokes. It reports the launchable
      // door bounds derived from the exact visualDoorBounds array used by
      // pointer tap hit-detection, so smoke taps drift with the renderer.
      winHooks.__launchableDoorVisualBounds = () => {
        const snapshot = room.lastSnapshot();
        return visualDoorBounds
          .filter(
            (bounds) =>
              snapshot.doors.find((door) => door.id === bounds.id)?.status === 'launchable'
          )
          .map((bounds) => ({ ...bounds }));
      };
      winHooks.__stateHash = () => boundary.stateHash();
      winHooks.__replayHaggisLog = (logBytes: Uint8Array) => boundary.replayLog(logBytes);
      // Deterministic drive for the determinism gate. The production tick
      // loop advances a wall-clock-derived, variable number of ticks per
      // frame, so a smoke that holds a key for a fixed *duration* applies a
      // run-to-run-variable number of movement ticks. That non-determinism
      // used to be hidden because the player slammed into the wall clamp;
      // the v0.2.1 speed retune (100->10 units/tick) left it mid-field, so
      // the jitter leaked into player_x/player_y and the state hash. These
      // hooks let the gate pause the loop and step an EXACT tick count with
      // the currently-sampled input — the same path real frames use, minus
      // the clock. __advance returns the packed input it sampled so the
      // caller can assert the key actually registered, and it records the
      // exact ticks into the `.haggislog` so replay smokes exercise the same
      // record -> replay -> state-hash path instead of a hidden side channel.
      winHooks.__setPaused = (nextPaused: boolean) => {
        paused = nextPaused;
      };
      winHooks.__advance = (ticks: number): number => {
        const packed = samplePackedInput();
        const ticksToAdvance = Math.max(0, Math.floor(ticks));
        if (ticksToAdvance > 0) {
          const interactEdge = keyboard.consumeInteract();
          inputLog.recordTick(stepState.tick, packed, { interactEdge });
          for (let i = 0; i < ticksToAdvance; i += 1) {
            room.tick(packed);
          }
          maybeLaunchFromInteract(interactEdge);
          stepState = {
            tick: stepState.tick + ticksToAdvance,
            accumulatorMs: stepState.accumulatorMs,
          };
        }
        return packed;
      };
      /* v8 ignore stop */
      winHooks.__seed = seed;

      const debugMode = new URLSearchParams(window.location.search).has('debug');
      const debugTools = debugMode ? await import('../debug/overlay') : null;
      const overlay = debugTools?.createDebugOverlay(shell.scene) ?? null;
      const fpsTracker = debugTools?.createFpsTracker(30) ?? null;

      const config = { tickMs: 1000 / 60, maxTicksPerPump: 8 };
      let stepState = INITIAL_FIXED_STEP_STATE;
      let last = performance.now();

      const onVisibilityChange = (): void => {
        if (document.visibilityState === 'visible') {
          last = performance.now();
          stepState = { tick: stepState.tick, accumulatorMs: 0 };
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      // Losing the window can interrupt a drag without ever delivering
      // pointerup or pointercancel, leaving the chieftain steering toward a
      // pointer nobody is holding. Clearing the drag matches the keyboard
      // sampler's own blur reset so both inputs stop dead together. The
      // browser drops any pointer capture with the window, so only the
      // steering state needs clearing here.
      const onWindowBlur = (): void => {
        pointerActive = false;
      };
      window.addEventListener('blur', onWindowBlur);

      const loop = (now: number): void => {
        if (destroyed) return;
        rafId = window.requestAnimationFrame(loop);
        const delta = now - last;
        last = now;
        if (!paused) {
          const pumped = pumpFixedStep(config, stepState, delta);
          if (pumped.ticksToAdvance > 0) {
            const packed = samplePackedInput();
            const interactEdge = keyboard.consumeInteract();
            inputLog.recordTick(stepState.tick, packed, { interactEdge });
            for (let i = 0; i < pumped.ticksToAdvance; i += 1) {
              room.tick(packed);
            }
            maybeLaunchFromInteract(interactEdge);
          }
          stepState = pumped.state;
        }
        room.render();
        announceDoorStatus(room.lastSnapshot(), now);
        if (overlay !== null && fpsTracker !== null) {
          const snapshot = room.lastSnapshot();
          const { fps, frameMs } = fpsTracker.record(delta);
          overlay.update({
            fps,
            frameMs,
            tick: stepState.tick,
            playerX: snapshot.playerX,
            playerY: snapshot.playerY,
            interactionKind: snapshot.interactionKind,
            interactionDoorId:
              snapshot.interactionKind !== 'none'
                ? (snapshot.doors[snapshot.interactionDoorIndex]?.id ?? null)
                : null,
            wasmInitMs,
          });
        }
      };
      rafId = window.requestAnimationFrame(loop);

      return {
        pause(): void {
          paused = true;
        },
        resume(): void {
          paused = false;
          last = performance.now();
        },
        destroy(): void {
          if (destroyed) return;
          destroyed = true;
          window.cancelAnimationFrame(rafId);
          window.cancelAnimationFrame(firstFrameRafId);
          shell.canvas.removeEventListener('pointerdown', onPointerDown);
          shell.canvas.removeEventListener('pointermove', onPointerMove);
          shell.canvas.removeEventListener('pointerup', endPointer);
          shell.canvas.removeEventListener('pointercancel', endPointer);
          document.removeEventListener('visibilitychange', onVisibilityChange);
          window.removeEventListener('blur', onWindowBlur);
          window.removeEventListener('beforeunload', onBeforeUnload);
          keyboard.destroy();
          room.destroy();
          delete winHooks.__roomSnapshot;
          delete winHooks.__launchableDoorVisualBounds;
          delete winHooks.__stateHash;
          delete winHooks.__replayHaggisLog;
          delete winHooks.__seed;
          delete winHooks.__setPaused;
          delete winHooks.__advance;
          overlay?.destroy();
        },
      };
    },
  };
}
