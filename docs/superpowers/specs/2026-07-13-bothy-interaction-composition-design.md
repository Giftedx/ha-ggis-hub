# Bothy Interaction Composition Design

**Status:** Approved for inline implementation under the user's standing authorization on 2026-07-13.

## Goal

Turn the current framed web composition into a coherent game lobby: preserve the 540×360 logical room and every route/data contract, while removing responsive dead zones, duplicate prompts, invisible focus, and pasted-on character behavior.

## Diagnosed root causes

- A centered fixed-ratio frame leaves unused viewport space with no compositional purpose on portrait and ultrawide displays.
- Canvas prompt text, the live status region, and the persistent direct-play card independently presented the same door state.
- The fallback link is moved out of a still-clipped 1×1 parent when focused, so the browser reports focus without drawing it.
- The painted mascot uses one scale at every depth and clamps only to the raw canvas edge.

## Visual direction

The room remains the hero. Surplus viewport space becomes a restrained atmospheric extension of the room rather than a flat brown void. Old Standard TT stays reserved for the wordmark and door titles; compact controls and instructions use the platform UI sans stack for legibility. UI surfaces use warm timber-black, brass rules, and low elevation without glass effects or decorative gradients.

## Responsive composition

- Preserve the complete 3:2 room instead of cropping interactive doors.
- On portrait viewports, place the room directly below the compact header rather than vertically centering it.
- Place the context guide immediately below the room on tall viewports and at the lower edge on desktop.
- Use a visible, less-blurred backdrop extension to make unavoidable aspect-ratio space feel intentional.
- Keep 44px minimum controls, safe-area insets, and short-landscape adaptations.

## Interaction ownership

- The HTML guide/status surface is the single visible runtime prompt.
- The canvas prompt formatter remains available for deterministic renderer unit coverage, but production rendering has no canvas prompt path.
- Idle state shows input-aware guidance: keyboard guidance on fine pointers, touch guidance on coarse pointers.
- Door proximity replaces the guide with one concise door message.
- A registry-driven Bothy doors ledger is the canonical semantic link surface. It stays visible below the room on portrait and enters the viewport on desktop keyboard focus.
- DOM order follows visual order: sound controls, then canonical door links.

## Mascot integration

- Compute a pure depth-aware sprite layout from logical Y.
- Scale the mascot down toward the back wall and modestly up toward the foreground.
- Clamp the full rotated footprint inside an interior margin so it cannot collide with the viewport edge or right-hand furniture.
- Preserve deterministic phase motion, reduced-motion behavior, simulation coordinates, and collision rules.

## Copy and states

- Use consistent state labels: `sound on/off` and `music on/off`.
- Replace `ENTER SPACE E TAP` with device-specific idle guidance and input-neutral active-door status.
- Loading and errors continue through the same status surface.
- Locked doors show one short state and keep their chap response.

## Verification

Regression tests must fail before each behavior change. Completion requires full unit and 100% coverage gates, build/type/lint/format, Chromium/Firefox/WebKit smokes, accessibility, paint/performance, deterministic visual capture, and manual interaction screenshots at desktop, tablet, phone portrait, and short landscape.
