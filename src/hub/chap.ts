// Chap responses for the coming-soon door. The hub trains every visitor to
// "chap a door tae go in" (hint banner + fallback help); the launchable door
// rewards that with a launch, so chapping the locked door must answer too —
// not sit silent. Each retort supplies the live status region shared by the
// visible chrome and assistive technology.
//
// Scots-tinted lobby voice (DESIGN.md voice.open) — warm and a wee bit playful,
// never curt. Rotation is deterministic (index-driven, no RNG) so the canvas
// sign and the status line always agree and the determinism gate is unmoved.

export interface ChapRetort {
  /** Scots line for the .scene-status live region. */
  readonly spoken: string;
}

export const CHAP_RETORTS: readonly ChapRetort[] = [
  {
    spoken: "Ye chap, but naught stirs — there's nae hame ahint this door yet.",
  },
  {
    spoken: "Bolted fast, this yin. The neist bothy's no' ready — comin' wi' the next moon.",
  },
  {
    spoken: "Haud on a wee — this door opens wi' the next moon, no' afore.",
  },
  {
    spoken: "No' the noo, friend — but bide a while. This yin's comin' wi' the next moon.",
  },
];

/** Pick the retort for a chap count, wrapping round the table. Deterministic. */
export function chapRetortAt(index: number): ChapRetort {
  return CHAP_RETORTS[index % CHAP_RETORTS.length]!;
}
