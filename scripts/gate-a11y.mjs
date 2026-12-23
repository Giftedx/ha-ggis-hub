// Accessibility: the WCAG 2.2 AA points this page could get wrong, checked by hand
// rather than with a rules engine. The page is a canvas, a button, two switches and three links.
import assert from 'node:assert/strict';
import { report, run, stage } from './stage.mjs';

const set = await stage();
const page = await set.open();
await run(page, 2);
const css = (sel, ...props) =>
  page
    .locator(sel)
    .first()
    .evaluate((e, p) => p.map((k) => getComputedStyle(e)[k]), props);

/** Contrast of text on a plate, taking the worst of what could show through the plate. */
const contrast = (ink, plate) => {
  const parse = (c) => {
    const v = c.match(/[\d.]+/g).map(Number);
    return { rgb: v.slice(0, 3), a: v[3] ?? 1 };
  };
  const lum = (rgb) =>
    rgb
      .map((v) => v / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const p = parse(plate),
    front = lum(parse(ink).rgb);
  return Math.min(
    ...[0, 255].map((behind) => {
      const back = lum(p.rgb.map((v) => v * p.a + behind * (1 - p.a)));
      return (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05);
    })
  );
};
const readable = async (sel, on = sel, least = 4.5) => {
  const [ink] = await css(sel, 'color'),
    [plate] = await css(on, 'backgroundColor');
  const c = contrast(ink, plate);
  assert.ok(c >= least, `${sel}: ${c.toFixed(2)} of ${ink} on ${plate}, want ${least}`);
  return `${c.toFixed(1)}:1`;
};

const CONTROLS = ['#book', '#sound', '#music', '#doors > *'];
await report(
  'a11y',
  set,
  {
    async '3.1.1 language'() {
      assert.match(await page.locator('html').getAttribute('lang'), /^en-GB$/);
    },
    async '1.4.4 zoom is allowed'() {
      const v = await page.locator('meta[name=viewport]').getAttribute('content');
      assert.doesNotMatch(v, /user-scalable\s*=\s*no|maximum-scale/);
    },
    async '2.4.2 title'() {
      assert.match(await page.title(), /ha\.ggis.*haggis games/);
    },
    async '1.1.1 the picture has a description'() {
      const view = page.getByRole('img', { name: /bothy at dawn/ });
      assert.equal(await view.count(), 1);
    },
    async '1.3.1 one main, one h1, a named nav'() {
      for (const sel of ['main', 'h1', 'nav[aria-label]'])
        assert.equal(await page.locator(sel).count(), 1, sel);
    },
    async '4.1.3 what the bothy says is announced'() {
      assert.equal(await page.locator('#say').getAttribute('role'), 'status');
    },
    async '4.1.2 switches say if they are on'() {
      for (const id of ['#sound', '#music'])
        assert.match(await page.locator(id).getAttribute('aria-pressed'), /^(true|false)$/);
    },
    async '4.1.2, 2.5.3 every control has a name, and it holds the words on it'() {
      for (const e of await page.locator('button, a').all()) {
        if (!(await e.isVisible())) continue;
        const text = (await e.textContent()).trim(),
          label = (await e.getAttribute('aria-label')) ?? text;
        assert.ok(text.length > 0 && label.includes(text), `"${label}" / "${text}"`);
      }
    },
    async '2.5.8 controls are big enough to hit'() {
      for (const sel of CONTROLS)
        for (const e of await page.locator(sel).all()) {
          const b = await e.boundingBox();
          assert.ok(b.width >= 44 && b.height >= 44, `${sel}: ${b.width} x ${b.height}`);
        }
    },
    async '2.1.1, 2.4.3, 2.4.7 Tab reaches everything in order, and shows where it is'() {
      const seen = [];
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Tab');
        const now = await page.evaluate(() => {
          const e = document.activeElement,
            s = getComputedStyle(e);
          return {
            name: (e.querySelector('b') ?? e).textContent,
            line: `${s.outlineStyle} ${s.outlineWidth}`,
          };
        });
        assert.equal(now.line, 'solid 3px', now.name);
        seen.push(now.name);
      }
      assert.deepEqual(seen, [
        'Book',
        'Sound',
        'Music',
        "Roll 'n' Haggis",
        'Wild Haggis',
        'Five More Minutes',
      ]);
    },
    async '1.4.3 doors are readable'() {
      const out = [];
      for (const id of ['roll-n-haggis', 'wild-haggis-survivors', 'just-five-more-minutes'])
        for (const words of ['b', 'small'])
          out.push(await readable(`#doors > .${id} ${words}`, `#doors > .${id} span`));
      return out.join(' ');
    },
    '1.4.3 speech is readable': () => readable('#say'),
    async '1.4.3 the arrival card is readable'() {
      await page.evaluate(() => {
        document.getElementById('arrive').hidden = false;
      });
      const out = [await readable('#play'), await readable('#back')];
      await page.evaluate(() => {
        document.getElementById('arrive').hidden = true;
      });
      return out.join(' ');
    },
    async '1.4.3, 2.4.3, 2.5.8, 4.1.2 the book can be read, used and shut'() {
      await page.evaluate(() => window.bothy.did('neep'));
      await page.locator('#book').focus();
      await page.keyboard.press('Enter');
      const pages = page.getByRole('dialog', { name: 'The Bothy Book' });
      await pages.waitFor();
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Close');
      const out = [];
      for (const words of ['h2', 'i', 'li b', 'li small', '.tally', 'dt', 'footer', 'footer a'])
        out.push(await readable(`#ledger ${words}`, '#ledger section'));
      out.push(await readable('#ledger .shut-book'));
      for (const b of await pages.getByRole('button').all()) {
        const { width, height } = await b.boundingBox();
        assert.ok(width >= 24 && height >= 24, `${width} by ${height}`);
      }
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'book');
      return out.join(' ');
    },
  },
  1
);
