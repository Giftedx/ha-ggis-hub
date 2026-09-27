// Accessibility gate — hand-rolled WCAG 2.2 AA spot-checks against the
// hub's preview build. Closes the long-standing "a11y still planned"
// strictness gap without taking on an axe-core (or pa11y) dependency:
// the hub's a11y surface is small + stable enough that a focused list
// of asserts is more honest than wrapping a generic 80-rule engine.
//
// The checks below correspond to the WCAG success criteria the hub can
// actually fail given its shape (canvas-first SPA, h1 brand heading +
// one link, no forms, no images apart from CSS-painted SVG icons):
//
//   1. WCAG 3.1.1 — Language of Page: <html lang> set + BCP-47 shape.
//   2. WCAG 1.4.4 — Resize Text: viewport meta does not block zoom
//      (no `user-scalable=no`, no `maximum-scale` below 2).
//   3. WCAG 2.4.2 — Page Titled: non-empty <title>.
//   4. WCAG 1.1.1 — Non-text Content: <canvas> has accessible name.
//   5. WCAG 1.1.1 / 2.1.1 — Persistent semantic fallback/help text,
//      visible door disclosure, and recoverable boot/runtime failure paths.
//   6. WCAG 4.1.3 — Status Messages: live door proximity is surfaced
//      through the existing polite status region.
//   7. WCAG 4.1.2 — Name, Role, Value: every interactive element
//      (link, button, input) has an accessible name.
//   8. WCAG 2.5.3 — Label in Name: aria-labelled controls include their
//      visible text so speech-input users can target them.
//   9. WCAG 2.1.1 — Keyboard: controls, door disclosure, and canonical
//      links are reachable in visual order, with Escape restoring focus.
//   10. WCAG 2.4.7 — Focus Visible: focused link shows an outline (not
//      `outline: none` without an alternate visible style).
//   11. WCAG 1.4.3 — Contrast (Minimum): every (fg, bg) pair the eye
//      reads as a text+plate combination clears 4.5:1 for normal text.
//      Pairs declared inline — keep this in sync with the palette in
//      src/render/canvas-room.ts and the noscript style in index.html.
//   12. Font load — self-hosted Old Standard TT italic woff2 is present
//      after font-display:swap settles; verifies the @font-face pipeline
//      and the equation's exact style without a visual regression diff.
//   13. Runtime errors — any unhandled page error during the walk is
//      itself a user-facing defect; captured via page.on('pageerror').
//
// Exit 0: all checks pass. Exit 1: at least one violation.
//
// Usage: requires `vite preview` running on the configured port.
//   node scripts/smoke-a11y.mjs
// Or via the run-a11y-gate.mjs harness which builds + previews + runs
// + tears down — the form haggis-eval's `a11y` gate shells out to.

import { launchBrowser, SMOKE_BOOT_TIMEOUT_MS } from './browser-factory.mjs';

const URL_BASE = process.env.SCREENSHOT_URL ?? 'http://localhost:4173/';

const violations = [];
const passes = [];

function record(criterion, label, ok, detail) {
  const line = `WCAG ${criterion} — ${label}${detail ? ` — ${detail}` : ''}`;
  if (ok) passes.push(line);
  else violations.push(line);
}

function normalizeAccessibleText(input) {
  return input
    .toLowerCase()
    .replace(/[\s’'→—–-]+/g, ' ')
    .trim();
}

// sRGB → relative luminance per WCAG 2.x. Channels are 0..1 sRGB
// before linearization. Returns 0..1 luminance.
function relativeLuminance(rgb) {
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const r = lin(rgb.r / 255);
  const g = lin(rgb.g / 255);
  const b = lin(rgb.b / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Parse #rgb / #rrggbb / rgba(...) — only the forms used by the hub.
function parseColor(input) {
  const s = input.trim();
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0] + hex[0], 16),
        g: parseInt(hex[1] + hex[1], 16),
        b: parseInt(hex[2] + hex[2], 16),
        a: 1,
      };
    }
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
      a: 1,
    };
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const parts = m[1].split(',').map((p) => p.trim());
    return {
      r: parseFloat(parts[0]),
      g: parseFloat(parts[1]),
      b: parseFloat(parts[2]),
      a: parts.length === 4 ? parseFloat(parts[3]) : 1,
    };
  }
  throw new Error(`unsupported colour form: ${input}`);
}

// Composite a translucent foreground over an opaque background and
// return the resulting opaque rgb. Needed because the prompt plate is
// rgba(26,14,8,0.92) — its effective colour against the floor depends
// on what the floor draws, but for the prompt assertion we treat the
// plate as if it sat on the void backdrop (worst-case effective bg).
function compositeOver(fg, opaqueBg) {
  const a = fg.a;
  return {
    r: Math.round(fg.r * a + opaqueBg.r * (1 - a)),
    g: Math.round(fg.g * a + opaqueBg.g * (1 - a)),
    b: Math.round(fg.b * a + opaqueBg.b * (1 - a)),
    a: 1,
  };
}

function contrastRatio(fgHex, bgHex) {
  const fg = parseColor(fgHex);
  const bg = parseColor(bgHex);
  const effFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
  const lFg = relativeLuminance(effFg);
  const lBg = relativeLuminance(bg);
  const lighter = Math.max(lFg, lBg);
  const darker = Math.min(lFg, lBg);
  return (lighter + 0.05) / (darker + 0.05);
}

// Foreground / background pairs the visitor actually reads as text.
// Keep in sync with src/render/canvas-room.ts PX + PALETTE tokens and
// the noscript inline style in index.html.
const TEXT_PAIRS = [
  {
    label: 'sign label (bone) on sign wood',
    fg: '#f0e6c8',
    bg: '#5a3220',
  },
  {
    label: 'noscript paragraph text on backdrop',
    fg: '#f0e6c8',
    bg: '#1a0e08',
  },
  {
    label: 'noscript fallback link on backdrop',
    fg: '#e4a020',
    bg: '#1a0e08',
  },
  {
    label: 'cairn-stone text on ink-deep backdrop (scene-brand + sound controls)',
    fg: '#b8a878',
    bg: '#1a0e08',
  },
  {
    label: 'door link (focus neeps-orange) on backdrop',
    fg: '#e4a020',
    bg: '#1a0e08',
  },
  {
    label: 'fallback panel text on ink-deep backdrop',
    fg: '#f0e6c8',
    bg: '#1a0e08',
  },
];

const browser = await launchBrowser();
try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(`[ERROR] ${e.message}`));

  await page.goto(URL_BASE, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => typeof window.__roomSnapshot === 'function', null, {
    timeout: SMOKE_BOOT_TIMEOUT_MS,
  });

  // 1. <html lang> — BCP-47 shape (e.g. "en", "en-GB").
  const lang = await page.evaluate(() => document.documentElement.lang);
  const langOk = typeof lang === 'string' && /^[a-z]{2,3}(-[A-Z]{2})?$/.test(lang);
  record('3.1.1', '<html lang>', langOk, `lang=${JSON.stringify(lang)}`);

  // 2. <meta viewport> permits zoom.
  const viewport = await page.evaluate(() => {
    const m = document.querySelector('meta[name="viewport"]');
    return m ? m.getAttribute('content') : null;
  });
  if (viewport === null) {
    record('1.4.4', 'meta viewport present', false, 'no <meta name="viewport">');
  } else {
    const content = viewport.toLowerCase();
    const blocksZoom = /user-scalable\s*=\s*no/.test(content);
    const maxScaleMatch = content.match(/maximum-scale\s*=\s*([0-9.]+)/);
    const maxScale = maxScaleMatch ? parseFloat(maxScaleMatch[1]) : Infinity;
    const zoomOk = !blocksZoom && maxScale >= 2;
    record('1.4.4', 'meta viewport permits zoom', zoomOk, `content=${JSON.stringify(viewport)}`);
  }

  // 3. <title> non-empty.
  const title = await page.title();
  record(
    '2.4.2',
    '<title> non-empty',
    typeof title === 'string' && title.trim().length > 0,
    `title=${JSON.stringify(title)}`
  );

  // 4. Canvas accessible name. Read via aria-label OR labelled-by.
  const canvasName = await page.evaluate(() => {
    const c = document.querySelector('canvas.scene-canvas');
    if (!c) return { found: false };
    const label = c.getAttribute('aria-label');
    const labelledBy = c.getAttribute('aria-labelledby');
    const labelText = labelledBy
      ? Array.from(labelledBy.split(/\s+/))
          .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
          .filter((t) => t.length > 0)
          .join(' ')
      : null;
    return { found: true, label, labelledBy, labelText };
  });
  if (!canvasName.found) {
    record('1.1.1', 'canvas accessible name', false, 'no canvas.scene-canvas in DOM');
  } else {
    const name = canvasName.label ?? canvasName.labelText ?? '';
    record(
      '1.1.1',
      'canvas accessible name',
      typeof name === 'string' && name.trim().length > 0,
      `aria-label=${JSON.stringify(canvasName.label)}`
    );
  }

  // 5. Persistent semantic fallback/help plus the registry-driven door ledger.
  //    The help describes the canvas while the ledger supplies canonical links
  //    for visitors who cannot or do not want to use canvas controls.
  const fallbackHelp = await page.evaluate(() => {
    const panel = document.querySelector('.scene-fallback');
    const canvas = document.querySelector('canvas.scene-canvas');
    const describedBy = canvas?.getAttribute('aria-describedby') ?? '';
    const describedText = describedBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
      .filter((text) => text.length > 0)
      .join(' ');
    const links = Array.from(document.querySelectorAll('.scene-door-index a[href]'));
    return {
      found: panel !== null,
      hidden: panel?.getAttribute('aria-hidden') === 'true',
      labelledBy: panel?.getAttribute('aria-labelledby') ?? '',
      text: panel?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      describedBy,
      describedText,
      links: links.map((link) => ({
        href: link.getAttribute('href') ?? '',
        name: link.getAttribute('aria-label') ?? link.textContent?.trim() ?? '',
      })),
    };
  });
  const helpText = `${fallbackHelp.text} ${fallbackHelp.describedText}`;
  const mentionsControls =
    /arrows/i.test(helpText) &&
    /wasd/i.test(helpText) &&
    /enter/i.test(helpText) &&
    /space/i.test(helpText) &&
    /chap a door/i.test(helpText) &&
    /tap a door/i.test(helpText);
  const hasCanonicalDoorLink = fallbackHelp.links.some(
    (link) => link.href === '/wild/' && /Wild Haggis Survivors/i.test(link.name)
  );
  record(
    '1.1.1',
    'persistent fallback/help instructions',
    fallbackHelp.found &&
      !fallbackHelp.hidden &&
      fallbackHelp.labelledBy.length > 0 &&
      mentionsControls,
    `text=${JSON.stringify(fallbackHelp.text)} describedBy=${JSON.stringify(fallbackHelp.describedBy)}`
  );
  record(
    '2.1.1',
    'canonical door link',
    hasCanonicalDoorLink,
    `links=${JSON.stringify(fallbackHelp.links)}`
  );

  // 6. Live status is the single runtime prompt owner. Drive right from
  //    the deterministic spawn (world x 340)
  //    into the WHS door's overlap zone (x≈760–940); do not press interact.
  //    Hold ~1.5s — at PLAYER_SPEED_PER_TICK=10 (retuned in v0.2.1) the
  //    crossing takes far longer than the old 100/tick speed did.
  const liveDoorStatus = await page.evaluate(async () => {
    const status = document.querySelector('.scene-status');
    const before = status?.textContent?.trim() ?? '';
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true })
    );
    // Hold right and poll until the haggis is in the launchable door's overlap
    // zone, rather than holding for a fixed wall-clock duration. The fixed-step
    // loop advances a runner-dependent number of ticks per frame, so a fixed
    // hold can under-walk on a loaded runner (the same fragility fixed across
    // the door smokes). interactionKind flips to 'launchable' at the door (the
    // precondition for the status mirror), so poll for that (10 s budget).
    const reachedDeadline = Date.now() + 10_000;
    const atLaunchableDoor = () => window.__roomSnapshot?.()?.interactionKind === 'launchable';
    while (!atLaunchableDoor() && Date.now() < reachedDeadline) {
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    }
    window.dispatchEvent(
      new KeyboardEvent('keyup', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true })
    );
    await new Promise((resolve) => window.setTimeout(resolve, 60));
    return {
      found: status !== null,
      role: status?.getAttribute('role') ?? '',
      before,
      after: status?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    };
  });
  const announcesDoor =
    /Wild Haggis Survivors door/i.test(liveDoorStatus.after) &&
    /ready/i.test(liveDoorStatus.after) &&
    /chap or tap to enter/i.test(liveDoorStatus.after);
  record(
    '4.1.3',
    'live door status announcement',
    liveDoorStatus.found && liveDoorStatus.role === 'status' && announcesDoor,
    `before=${JSON.stringify(liveDoorStatus.before)} after=${JSON.stringify(liveDoorStatus.after)}`
  );

  // 7. Every interactive element has an accessible name. Hub keeps the
  //    surface small (scene links plus the noscript anchor when JS is off).
  //    Done via the Playwright accessibility snapshot which folds the
  //    same rules a screen reader applies.
  const interactives = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('a, button, input, select, textarea'));
    return els.map((el) => {
      const tag = el.tagName.toLowerCase();
      const ariaLabel = el.getAttribute('aria-label');
      const text = el.textContent?.trim() ?? '';
      const title = el.getAttribute('title');
      const alt = el.getAttribute('alt');
      const ariaPressed = el.getAttribute('aria-pressed') ?? '';
      const ariaExpanded = el.getAttribute('aria-expanded') ?? '';
      const name = ariaLabel ?? text ?? title ?? alt ?? '';
      return {
        tag,
        className: el.className ?? '',
        accessibleName: typeof name === 'string' ? name.trim() : '',
        visibleText: text,
        ariaLabel: ariaLabel ?? '',
        ariaPressed,
        ariaExpanded,
        hidden: el.hasAttribute('aria-hidden') && el.getAttribute('aria-hidden') === 'true',
        inert: el.closest('[inert]') !== null,
      };
    });
  });
  for (const el of interactives) {
    if (el.hidden || el.inert) continue;
    const isPressedToggle = /scene-(?:sfx|music)/.test(el.className);
    const isDisclosure = /scene-door-toggle/.test(el.className);
    const stateIsTruthful =
      (!isPressedToggle || el.ariaPressed === 'true' || el.ariaPressed === 'false') &&
      (!isDisclosure || el.ariaExpanded === 'true' || el.ariaExpanded === 'false');
    record(
      '4.1.2',
      `${el.tag} accessible name`,
      el.accessibleName.length > 0 && stateIsTruthful,
      `accessibleName=${JSON.stringify(el.accessibleName)} ariaPressed=${JSON.stringify(el.ariaPressed)}` +
        ` ariaExpanded=${JSON.stringify(el.ariaExpanded)}`
    );
    if (el.ariaLabel.length > 0 && el.visibleText.length > 0) {
      const visible = normalizeAccessibleText(el.visibleText);
      const accessible = normalizeAccessibleText(el.accessibleName);
      record(
        '2.5.3',
        `${el.tag} label in name`,
        accessible.includes(visible),
        `visible=${JSON.stringify(el.visibleText)} accessibleName=${JSON.stringify(el.accessibleName)}`
      );
    }
  }

  // 8b. WCAG 2.5.8 target-size floor. The hub is pointer-driven on touch,
  //     so its persistent HTML controls must not regress to tiny decorative
  //     labels even when the canvas itself remains the visual hero.
  const targetSizes = await page.evaluate(() =>
    ['.scene-sfx', '.scene-music', '.scene-door-toggle', '.scene-door-option[href]'].map(
      (selector) => {
        const el = document.querySelector(selector);
        const rect = el?.getBoundingClientRect();
        return {
          selector,
          width: rect?.width ?? 0,
          height: rect?.height ?? 0,
        };
      }
    )
  );
  for (const target of targetSizes) {
    record(
      '2.5.8',
      `${target.selector} minimum target size`,
      target.width >= 44 && target.height >= 44,
      `size=${target.width.toFixed(1)}x${target.height.toFixed(1)}px (need 44x44)`
    );
  }

  // 9. Keyboard order mirrors the visible utility order. The native Doors
  //    disclosure must reveal the ledger before focus enters a canonical link;
  //    Escape then closes it and restores focus to the disclosure control.
  await page.evaluate(() => document.body.focus());
  await page.keyboard.press('Tab');
  const focusedTag = await page.evaluate(() => {
    const el = document.activeElement;
    return el
      ? {
          tag: el.tagName.toLowerCase(),
          className: el.className ?? '',
          accessibleName: el.getAttribute?.('aria-label') ?? el.textContent?.trim() ?? '',
        }
      : null;
  });
  const sfxFirst =
    focusedTag !== null && focusedTag.tag === 'button' && /scene-sfx/.test(focusedTag.className);
  record(
    '2.1.1',
    'sound control is first in keyboard order',
    sfxFirst,
    `focused=${JSON.stringify(focusedTag)}`
  );
  await page.keyboard.press('Tab');
  const secondFocusedTag = await page.evaluate(() => {
    const el = document.activeElement;
    return el
      ? {
          tag: el.tagName.toLowerCase(),
          className: el.className ?? '',
          accessibleName: el.getAttribute?.('aria-label') ?? el.textContent?.trim() ?? '',
        }
      : null;
  });
  const musicSecond =
    secondFocusedTag !== null &&
    secondFocusedTag.tag === 'button' &&
    /scene-music/.test(secondFocusedTag.className);
  record(
    '2.1.1',
    'music control is second in keyboard order',
    musicSecond,
    `focused=${JSON.stringify(secondFocusedTag)}`
  );
  await page.keyboard.press('Tab');
  const doorDisclosure = await page.evaluate(() => {
    const el = document.activeElement;
    const rect = el?.getBoundingClientRect();
    return {
      tag: el?.tagName.toLowerCase() ?? '',
      className: el?.className ?? '',
      accessibleName: el?.textContent?.trim() ?? '',
      expanded: el?.getAttribute?.('aria-expanded') ?? '',
      width: rect?.width ?? 0,
      height: rect?.height ?? 0,
      left: rect?.left ?? -1,
      right: rect?.right ?? -1,
      viewportWidth: window.innerWidth,
    };
  });
  const disclosureThird =
    doorDisclosure.tag === 'button' &&
    /scene-door-toggle/.test(doorDisclosure.className) &&
    /doors/i.test(doorDisclosure.accessibleName) &&
    doorDisclosure.expanded === 'false' &&
    doorDisclosure.width >= 44 &&
    doorDisclosure.height >= 44 &&
    doorDisclosure.left >= 0 &&
    doorDisclosure.right <= doorDisclosure.viewportWidth;
  record(
    '2.1.1',
    'visible door disclosure is third in keyboard order',
    disclosureThird,
    `focused=${JSON.stringify(doorDisclosure)}`
  );
  // Tab into the still-CLOSED ledger first. The stylesheet reveals it on
  // :focus-within, so aria-expanded must follow or a screen-reader user is
  // told the section is collapsed while it is visibly open (WCAG 4.1.2).
  await page.keyboard.press('Tab');
  const focusRevealedLedger = await page.evaluate(() => {
    const focused = document.activeElement;
    const toggle = document.querySelector('.scene-door-toggle');
    const ledger = document.querySelector('.scene-door-index');
    const rect = ledger?.getBoundingClientRect();
    return {
      focusedIsDoorLink: /scene-door-option/.test(String(focused?.className ?? '')),
      expanded: toggle?.getAttribute('aria-expanded') ?? '',
      openClass: ledger?.classList.contains('is-open') ?? false,
      left: rect?.left ?? -1,
      right: rect?.right ?? -1,
      viewportWidth: window.innerWidth,
    };
  });
  record(
    '4.1.2',
    'focusing a closed door ledger reports itself expanded',
    focusRevealedLedger.focusedIsDoorLink &&
      focusRevealedLedger.expanded === 'true' &&
      focusRevealedLedger.openClass &&
      focusRevealedLedger.left >= 0 &&
      focusRevealedLedger.right <= focusRevealedLedger.viewportWidth,
    `ledger=${JSON.stringify(focusRevealedLedger)}`
  );
  // Return focus to the disclosure so the following open-by-Enter steps and
  // the declared keyboard order still hold.
  await page.evaluate(() => document.querySelector('.scene-door-toggle')?.focus());
  await page.keyboard.press('Enter');
  const expandedLedger = await page.evaluate(() => {
    const toggle = document.querySelector('.scene-door-toggle');
    const ledger = document.querySelector('.scene-door-index');
    const rect = ledger?.getBoundingClientRect();
    return {
      expanded: toggle?.getAttribute('aria-expanded') ?? '',
      openClass: ledger?.classList.contains('is-open') ?? false,
      left: rect?.left ?? -1,
      right: rect?.right ?? -1,
      viewportWidth: window.innerWidth,
    };
  });
  record(
    '2.1.1',
    'door disclosure visibly opens the canonical ledger',
    expandedLedger.expanded === 'true' &&
      expandedLedger.openClass &&
      expandedLedger.left >= 0 &&
      expandedLedger.right <= expandedLedger.viewportWidth,
    `ledger=${JSON.stringify(expandedLedger)}`
  );
  await page.keyboard.press('Tab');
  const doorFocus = await page.evaluate(() => {
    const el = document.activeElement;
    const ledger = document.querySelector('.scene-door-index');
    const rect = ledger?.getBoundingClientRect();
    return {
      tag: el?.tagName.toLowerCase() ?? '',
      className: el?.className ?? '',
      accessibleName: el?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      ledgerLeft: rect?.left ?? -1,
      ledgerRight: rect?.right ?? -1,
      viewportWidth: window.innerWidth,
    };
  });
  const doorLinkRevealed =
    doorFocus.tag === 'a' &&
    /scene-door-option/.test(doorFocus.className) &&
    /Wild Haggis Survivors/i.test(doorFocus.accessibleName) &&
    doorFocus.ledgerLeft >= 0 &&
    doorFocus.ledgerRight <= doorFocus.viewportWidth;
  record(
    '2.1.1',
    'focused canonical door link is visibly revealed',
    doorLinkRevealed,
    `focus=${JSON.stringify(doorFocus)}`
  );
  await page.keyboard.press('Escape');
  const escapedLedger = await page.evaluate(() => {
    const toggle = document.querySelector('.scene-door-toggle');
    const ledger = document.querySelector('.scene-door-index');
    return {
      focusedToggle: document.activeElement === toggle,
      expanded: toggle?.getAttribute('aria-expanded') ?? '',
      openClass: ledger?.classList.contains('is-open') ?? false,
    };
  });
  record(
    '2.1.1',
    'Escape closes the ledger and restores disclosure focus',
    escapedLedger.focusedToggle && escapedLedger.expanded === 'false' && !escapedLedger.openClass,
    `state=${JSON.stringify(escapedLedger)}`
  );

  // Portrait composition must keep the room, status, and canonical link
  // ledger in reading order without overlap or horizontal clipping.
  await page.setViewportSize({ width: 390, height: 844 });
  const portraitGeometry = await page.evaluate(() => {
    const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect();
    const frame = rect('.scene-frame');
    const status = rect('.scene-status');
    const ledger = rect('.scene-door-index');
    return {
      frameBottom: frame?.bottom ?? -1,
      statusTop: status?.top ?? -1,
      statusBottom: status?.bottom ?? -1,
      ledgerTop: ledger?.top ?? -1,
      ledgerLeft: ledger?.left ?? -1,
      ledgerRight: ledger?.right ?? -1,
      viewportWidth: window.innerWidth,
    };
  });
  const portraitComposed =
    portraitGeometry.frameBottom <= portraitGeometry.statusTop + 1 &&
    portraitGeometry.statusBottom <= portraitGeometry.ledgerTop + 1 &&
    portraitGeometry.ledgerLeft >= 0 &&
    portraitGeometry.ledgerRight <= portraitGeometry.viewportWidth;
  record(
    '1.4.10',
    'portrait room, status, and door ledger do not overlap or clip',
    portraitComposed,
    `geometry=${JSON.stringify(portraitGeometry)}`
  );

  await page.setViewportSize({ width: 320, height: 568 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(200);
  const compactPortraitGeometry = await page.evaluate(() => {
    const ledger = document.querySelector('.scene-door-index')?.getBoundingClientRect();
    const playableLinks = Array.from(
      document.querySelectorAll('.scene-door-index .scene-door-option[href]')
    ).map((link) => link.getBoundingClientRect());
    return {
      ledgerBottom: ledger?.bottom ?? Number.POSITIVE_INFINITY,
      bottomBreathing: window.innerHeight - (ledger?.bottom ?? window.innerHeight),
      ledgerLeft: ledger?.left ?? -1,
      ledgerRight: ledger?.right ?? Number.POSITIVE_INFINITY,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      minimumPlayableHeight:
        playableLinks.length === 0 ? 0 : Math.min(...playableLinks.map((rect) => rect.height)),
    };
  });
  const compactPortraitComposed =
    compactPortraitGeometry.ledgerBottom <= compactPortraitGeometry.viewportHeight &&
    compactPortraitGeometry.bottomBreathing >= 24 &&
    compactPortraitGeometry.ledgerLeft >= 0 &&
    compactPortraitGeometry.ledgerRight <= compactPortraitGeometry.viewportWidth &&
    compactPortraitGeometry.minimumPlayableHeight >= 44;
  record(
    '1.4.10',
    '320x568 door ledger is fully visible with 44px playable targets',
    compactPortraitComposed,
    `geometry=${JSON.stringify(compactPortraitGeometry)}`
  );

  // Compact landscape preserves the room as the visual thesis while keeping
  // live guidance readable. The status must remain attached to the centred
  // frame instead of collapsing into either narrow utility rail.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(200);
  const compactLandscapeGeometry = await page.evaluate(() => {
    const frame = document.querySelector('.scene-frame')?.getBoundingClientRect();
    const status = document.querySelector('.scene-status')?.getBoundingClientRect();
    const frameCentre = frame ? frame.left + frame.width / 2 : -1;
    const statusCentre = status ? status.left + status.width / 2 : -1;
    return {
      frameLeft: frame?.left ?? -1,
      frameRight: frame?.right ?? -1,
      statusLeft: status?.left ?? -1,
      statusRight: status?.right ?? -1,
      statusWidth: status?.width ?? 0,
      statusHeight: status?.height ?? 0,
      centreDelta: Math.abs(frameCentre - statusCentre),
    };
  });
  const compactLandscapeComposed =
    compactLandscapeGeometry.statusWidth >= 280 &&
    compactLandscapeGeometry.statusHeight >= 44 &&
    compactLandscapeGeometry.centreDelta <= 1 &&
    compactLandscapeGeometry.statusLeft >= compactLandscapeGeometry.frameLeft &&
    compactLandscapeGeometry.statusRight <= compactLandscapeGeometry.frameRight;
  record(
    '1.4.10',
    '844x390 status is readable and centred within the room',
    compactLandscapeComposed,
    `geometry=${JSON.stringify(compactLandscapeGeometry)}`
  );

  // A real post-boot exception must tear down the running room before it
  // reveals the same truthful recovery surface as a boot-time WASM failure.
  const runtimeFailurePage = await ctx.newPage();
  const runtimePageErrors = [];
  runtimeFailurePage.on('pageerror', (error) => runtimePageErrors.push(error.message));
  await runtimeFailurePage.goto(URL_BASE, { waitUntil: 'networkidle' });
  await runtimeFailurePage.waitForFunction(
    () => typeof window.__roomSnapshot === 'function',
    null,
    {
      timeout: SMOKE_BOOT_TIMEOUT_MS,
    }
  );
  await runtimeFailurePage.evaluate(() => {
    window.requestAnimationFrame(() => {
      throw new Error('forced post-boot runtime failure');
    });
  });
  await runtimeFailurePage.waitForSelector(".scene[data-state='error'] .scene-fallback", {
    state: 'visible',
    timeout: 4000,
  });
  const runtimeFailureState = await runtimeFailurePage.evaluate(() => {
    const panel = document.querySelector('.scene-fallback');
    const reload = panel?.querySelector('.scene-reload');
    const reloadRect = reload?.getBoundingClientRect();
    return {
      role: panel?.getAttribute('role') ?? '',
      roomHookPresent: typeof window.__roomSnapshot === 'function',
      links: Array.from(panel?.querySelectorAll('a[href]') ?? []).map(
        (link) => link.getAttribute('href') ?? ''
      ),
      reloadWidth: reloadRect?.width ?? 0,
      reloadHeight: reloadRect?.height ?? 0,
    };
  });
  await runtimeFailurePage.close();

  // A real WASM request failure must also leave every playable destination
  // and reload action visible, truthful, and keyboard reachable.
  const failurePage = await ctx.newPage();
  await failurePage.route('**/*.wasm', (route) => route.abort('failed'));
  await failurePage.goto(URL_BASE, { waitUntil: 'networkidle' });
  await failurePage.waitForSelector(".scene[data-state='error'] .scene-fallback", {
    state: 'visible',
    timeout: SMOKE_BOOT_TIMEOUT_MS,
  });
  const failureState = await failurePage.evaluate(() => {
    const panel = document.querySelector('.scene-fallback');
    const actions = document.querySelector('.scene-fallback-actions');
    const links = Array.from(panel?.querySelectorAll('a[href]') ?? []).map((link) => ({
      href: link.getAttribute('href') ?? '',
      text: link.textContent?.trim() ?? '',
    }));
    const reload = panel?.querySelector('.scene-reload');
    const reloadRect = reload?.getBoundingClientRect();
    return {
      role: panel?.getAttribute('role') ?? '',
      text: panel?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      actionsInert: actions?.hasAttribute('inert') ?? true,
      links,
      reloadText: reload?.textContent?.trim() ?? '',
      reloadWidth: reloadRect?.width ?? 0,
      reloadHeight: reloadRect?.height ?? 0,
    };
  });
  const runtimeRecoveryLinks = runtimeFailureState.links;
  const recoveryLinks = failureState.links.map((link) => link.href);
  record(
    '2.1.1',
    'boot-time and post-boot failures expose truthful recovery actions',
    runtimePageErrors.length === 0 &&
      runtimeFailureState.role === 'alert' &&
      !runtimeFailureState.roomHookPresent &&
      runtimeRecoveryLinks.length === 2 &&
      runtimeRecoveryLinks.includes('/wild/') &&
      runtimeRecoveryLinks.includes('/just-five-more-minutes/') &&
      runtimeFailureState.reloadWidth >= 44 &&
      runtimeFailureState.reloadHeight >= 44 &&
      failureState.role === 'alert' &&
      !/corner link/i.test(failureState.text) &&
      !failureState.actionsInert &&
      recoveryLinks.length === 2 &&
      recoveryLinks.includes('/wild/') &&
      recoveryLinks.includes('/just-five-more-minutes/') &&
      /reload the bothy/i.test(failureState.reloadText) &&
      failureState.reloadWidth >= 44 &&
      failureState.reloadHeight >= 44,
    `runtime=${JSON.stringify({ ...runtimeFailureState, pageErrors: runtimePageErrors })} boot=${JSON.stringify(failureState)}`
  );
  await failurePage.close();

  // 10. Focus visible. Exercise the real keyboard path because Chromium
  //     intentionally does not apply :focus-visible to every scripted
  //     HTMLElement.focus() call.
  await page.setViewportSize({ width: 960, height: 540 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(200);
  const focusStyles = [];
  for (let tabIndex = 0; tabIndex < 3; tabIndex += 1) {
    await page.keyboard.press('Tab');
    focusStyles.push(
      await page.evaluate(() => {
        const el = document.activeElement;
        if (!(el instanceof HTMLElement)) return { selector: 'unknown', found: false };
        const cs = window.getComputedStyle(el);
        return {
          selector: `${el.tagName.toLowerCase()}.${el.className}`,
          found: true,
          outlineStyle: cs.outlineStyle,
          outlineWidth: cs.outlineWidth,
          outlineColor: cs.outlineColor,
          boxShadow: cs.boxShadow,
        };
      })
    );
  }
  for (const focusStyle of focusStyles) {
    if (!focusStyle.found) {
      record(
        '2.4.7',
        `${focusStyle.selector} focus indicator visible`,
        false,
        'link missing from DOM'
      );
      continue;
    }
    const widthPx = parseFloat(focusStyle.outlineWidth) || 0;
    const styled = focusStyle.outlineStyle && focusStyle.outlineStyle !== 'none' && widthPx > 0;
    const shadowed = focusStyle.boxShadow && focusStyle.boxShadow !== 'none';
    const visible = styled || shadowed;
    record(
      '2.4.7',
      `${focusStyle.selector} focus indicator visible`,
      !!visible,
      `outline=${focusStyle.outlineWidth} ${focusStyle.outlineStyle} ${focusStyle.outlineColor}` +
        `; boxShadow=${focusStyle.boxShadow}`
    );
  }

  // 11. Contrast ratio assertions on declared text pairs.
  for (const pair of TEXT_PAIRS) {
    let ratio;
    if (pair.bgUnder) {
      // Composite translucent fg over bgUnder, then read against the
      // bgUnder. The .fg here is the *plate* colour; the *text* on the
      // plate is computed separately by reading the visible bone
      // foreground (pair.fg) against the plate-on-void result.
      const plate = parseColor(pair.bg);
      const under = parseColor(pair.bgUnder);
      const effectivePlate = compositeOver(plate, under);
      const effectivePlateHex = `#${[effectivePlate.r, effectivePlate.g, effectivePlate.b]
        .map((c) => c.toString(16).padStart(2, '0'))
        .join('')}`;
      ratio = contrastRatio(pair.fg, effectivePlateHex);
    } else {
      ratio = contrastRatio(pair.fg, pair.bg);
    }
    const ok = ratio >= 4.5;
    record('1.4.3', `contrast: ${pair.label}`, ok, `ratio=${ratio.toFixed(2)}:1 (need 4.5)`);
  }

  // 12. Self-hosted font loads — verify Old Standard TT italic is
  //    available after the page has painted and font-display: swap
  //    has had time to swap in. The 700 wordmark face owns the explicit
  //    preload; this proves the CSS-discovered italic face and exact role.
  await page.evaluate(() => document.fonts.ready);
  const fontState = await page.evaluate(() => {
    const equation = document.querySelector('.scene-brand-equation');
    const style = equation instanceof HTMLElement ? getComputedStyle(equation) : null;
    return {
      loaded: document.fonts.check('italic 400 1em "Old Standard TT"'),
      family: style?.fontFamily ?? '',
      style: style?.fontStyle ?? '',
      weight: style?.fontWeight ?? '',
    };
  });
  const fontLoaded =
    fontState.loaded &&
    /Old Standard TT/.test(fontState.family) &&
    fontState.style === 'italic' &&
    fontState.weight === '400';
  record(
    'font',
    'Old Standard TT italic woff2 loaded',
    fontLoaded,
    `state=${JSON.stringify(fontState)}`
  );

  // 13. Page errors during a11y walk → fail the gate. A console error
  //    or unhandled exception during a screen-reader-style walk is
  //    itself a user-facing defect.
  if (pageErrors.length > 0) {
    for (const e of pageErrors) {
      record('runtime', 'no page errors', false, e);
    }
  }
} finally {
  await browser.close();
}

const total = passes.length + violations.length;
console.log(`[smoke-a11y] ${passes.length}/${total} checks passed`);
for (const p of passes) console.log(`  PASS ${p}`);
for (const v of violations) console.error(`  FAIL ${v}`);

if (violations.length > 0) {
  console.error(`[smoke-a11y] ${violations.length} violation(s)`);
  process.exit(1);
}
console.log('[smoke-a11y] all checks passed');
process.exit(0);
