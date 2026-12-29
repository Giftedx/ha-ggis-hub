# ADR-0012: Drawing the room on SwiftShader

Status: accepted
Date: 2026-12-29
Related: [ADR-0010](0010-3d-bothy.md)

### Context

On a desktop running Chrome with SwiftShader, drawing the first few frames can
take longer than the time the hub treats as a pause. Chrome also waits for the
whole WebGL surface when it displays each frame, even on a plain test canvas.

### Decision

Keep the room in WebGL and let it finish one frame at a time. Copy each finished
frame to a second canvas. The original canvas keeps focus and input. When the
browser reports SwiftShader, start automatic quality at the lowest tier and
limit the number of pixels drawn. The book, controls and labels stay at full size.
The `q` option still sets a fixed quality for picture comparisons.

### Alternatives considered

Waiting for the usual quality changes left large screens too slow to use.
Reducing the resolution alone left the browser waiting for each frame.

### Consequences

The room looks softer. The display needs an extra buffer and can lag by a frame.
If the transfer fails, the original canvas takes over. Other drivers keep their
normal display path.

### Reversal path

Recheck direct drawing when the browser changes how it displays software WebGL.
Compare both frame delivery and input during movement and after a resize.
