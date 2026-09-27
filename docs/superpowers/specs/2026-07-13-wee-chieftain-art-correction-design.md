# Wee Chieftain Art Correction Design

**Status:** Approved for inline implementation on 2026-07-13 under the owner's standing authorization.

## Problem

The rebuilt shell is coherent, responsive, and accessible, but the current mascot remains the weakest visible element. At 104 logical pixels it exposes photoreal human eyes and lips, dense casing noise, indistinct casing ties, and four near-identical boots. The result reads as an uncanny potato composited over a painterly bothy. At 85 logical pixels the facial detail collapses before the silhouette communicates character.

## Evidence

- 1366×768: human facial anatomy dominates the room-scale character read.
- 320×568: the mascot becomes a low-contrast brown oval with no useful facial hierarchy.
- The backdrop uses broad, matte storybook brushwork; the mascot uses sharp pores, glossy eyes, and realistic skin rendering.
- The existing May 2026 generation brief explicitly rejects glossy, airbrushed, photoreal, and stock-potato output.

## Approaches Considered

1. **Replace only the canonical raster cutout — selected.** Use the current mascot as a structural reference and the bothy backdrop as a style reference. Preserve the runtime URL, renderer, motion, scale, fallback, and brand pipeline.
2. **Replace the loaded sprite with the procedural Canvas2D haggis.** This would remove uncanny detail but surrender the painted surface and reduce the room's signature character.
3. **Keep the asset and tune scale, saturation, or contrast.** This would amplify the wrong facial language and cannot solve the medium mismatch.

## Visual Direction

The Wee Chieftain is a storybook food-creature, not a human face on a potato.

- Squat whole-haggis casing, 1.45–1.6 times wider than tall.
- Matte chestnut, peat, oat, ember, and heather paint sampled from the bothy.
- Broad brush planes and chalky highlights; texture is secondary to silhouette.
- Two large, simple dark eyes with warm cream highlights and painted brow strokes.
- Tiny nose mark and one simple curved smile; no scleral realism, lips, teeth, or skin pores.
- Clear tied casing ends that read as part of the pudding, not arms or hands.
- Four small boots with two distinct front placements and two readable rear placements.
- Heather-and-amber bonnet with a small aged-brass thistle pin; no crown, logo, or text.
- No baked shadow, scenery, floor, particles, or glow.

The single aesthetic risk is reducing facial realism aggressively. The room already supplies visual richness; the mascot should gain identity through shape and expression rather than micro-detail.

## Asset Contract

- Canonical output remains `public/art/wee-chieftain-idle.png`.
- Final canvas is exactly 768×512 RGBA PNG with transparent corners.
- Opaque subject bounds stay at least 24px from every edge.
- No chroma-key pixels or coloured fringe remain after extraction.
- PNG remains below 400,000 bytes.
- The character remains readable at both 85px and 106px rendered widths.
- Existing Canvas2D contact shadow, perspective scale, facing, breath, lean, and reduced-motion behavior remain unchanged.

## Generation and Integration

Use the built-in image editor with two local references: the existing mascot for subject structure and the bothy backdrop for medium, palette, and edge quality. Request a flat `#00ff00` background, remove it with the installed chroma-key helper, normalize the accepted cutout to the exact asset contract, then replace the canonical PNG. Regenerate the OG card, favicon family, README banner, documentation captures, and visual golden from that one source.

## Acceptance

- At 320×568 the eyes, bonnet, casing ends, and at least two front boots remain distinct.
- At 1366×768 the character belongs to the backdrop and does not resemble a photoreal face.
- The mascot remains below door scale and never clips the 24px room margin.
- The visual gate must reject the old golden before intentional recapture and pass at 0 distance afterward.
- Asset-contract, unit, accessibility, browser, performance, paint, determinism, and coverage gates remain green.
- No route, registry, persistence, input, simulation, or navigation contract changes.

## Red-Team Review

- **High:** another photoreal generation would preserve the exact defect. Mitigation: reject any output with human sclera, lips, pore-level texture, or glossy eyes before integration.
- **High:** weak chroma extraction can produce a green halo that becomes obvious against the hearth. Mitigation: soft matte, despill, transparent-corner and chroma-residue checks, then room-scale inspection.
- **Medium:** a taller output could distort apparent grounding because renderer height follows image aspect ratio. Mitigation: normalize to 768×512 and preserve the existing foot anchor.
- **Medium:** brand derivatives can drift from the canonical sprite. Mitigation: regenerate every raster through the existing single-source scripts and retain package-script coverage.
- **Low:** richer art could increase repo weight. Mitigation: 400KB canonical cap and unchanged initial network budget; the PNG is not part of the current JS+CSS cap.

**Recommendation:** Fix then ship. The shell is strong enough; the mascot art is the remaining visible blocker.
