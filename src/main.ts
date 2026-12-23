import './style.css';
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  PCFShadowMap,
  PerspectiveCamera,
  PointLight,
  Quaternion,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  NoToneMapping,
} from 'three';
import {
  createHubProgressStore,
  recordDoorEntry,
  recordLockedChap,
  recordVisit,
} from './app/progress.ts';
import { Pacer, readPace, writePace, type Pace } from './app/pace.ts';
import { createHubSettingsStore } from './app/settings.ts';
import { OCCASIONS, greeting, occasionOn, type Occasion } from './app/almanac.ts';
import { Hands, firstPad } from './hands.ts';
import { Tunes } from './tunes.ts';
import { Coo } from './bothy/coo.ts';
import { Dog, doorOf } from './bothy/dog.ts';
import { DOORS, type DoorPlan } from './bothy/plan.ts';
import { Doors, SILL_Z, type Portal } from './bothy/doors.ts';
import { bangs, hangUp } from './bothy/festive.ts';
import { Fire, buildBeams } from './bothy/fire.ts';
import { Haggis } from './bothy/haggis.ts';
import { Keepsakes } from './bothy/keepsakes.ts';
import { clamp, ease, lerp, smooth, tidy } from './bothy/kit.ts';
import { Tattie } from './bothy/tattie.ts';
import { Wireless } from './bothy/wireless.ts';
import { buildOutside, time } from './bothy/outside.ts';
import { Lens } from './bothy/post.ts';
import { at, buildRoom } from './bothy/room.ts';
import { HAGGIS, Room } from './bothy/sim.ts';
import { Sound } from './bothy/audio.ts';
import { Stir } from './bothy/stir.ts';
import { viewOf } from './bothy/view.ts';
import { Footprint, neep, settle, stone } from './bothy/props.ts';

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const query = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touchy = matchMedia('(pointer: coarse)').matches;

/* ---------- what the bothy remembers (same record as the current hub) ---------- */
const attic = ((): Storage | null => {
  try {
    return localStorage;
  } catch {
    return null;
  }
})();
const progress = createHubProgressStore(attic),
  settings = createHubSettingsStore(attic);
progress.save(recordVisit(progress.load()));
const LAST = 'ggis_hub_last_door',
  PACE = 'ggis_hub_pace';
const lastDoor = ((): string | null => {
  try {
    const v = sessionStorage.getItem(LAST);
    sessionStorage.removeItem(LAST);
    return v;
  } catch {
    return null;
  }
})();

/** What day it is. `?on=burns` tries one out; a page held still for a picture has none. */
const occasion = ((): Occasion | null => {
  const asked = query.get('on');
  if (asked !== null) return OCCASIONS.find((o) => o === asked) ?? null;
  const now = new Date();
  return query.has('still') ? null : occasionOn(now.getMonth() + 1, now.getDate());
})();

/* ---------- where a door goes: on the hub it is a path, anywhere else it is a link home ---------- */
const onHub = /^(ha\.ggis\.xyz|(.+\.)?ha-ggis-hub\.pages\.dev|localhost|127\.0\.0\.1)$/.test(
  location.hostname
);
const hrefOf = (d: DoorPlan): string => `${onHub ? '' : 'https://ha.ggis.xyz'}${d.route ?? '/'}`;
/** A copy of the bothy shown somewhere else can link home, but not to a game that is not there yet. */
const NOT_LIVE_YET: readonly string[] = onHub ? [] : ['roll-n-haggis'];

/** He is standing where words are put, so they have to go somewhere else. */
let inTheWay = false;
const say = ((): ((text: string, secs?: number) => void) => {
  const p = $('say');
  let off = 0;
  return (text, secs = 2.2 + text.length * 0.045) => {
    p.textContent = text;
    p.classList.toggle('up', inTheWay);
    p.classList.add('on');
    clearTimeout(off);
    off = window.setTimeout(() => {
      p.classList.remove('on');
    }, secs * 1000);
  };
})();

/** Games already sent for. */
const fetched = new Set<string>();

const nav = $('doors');
const chips = new Map<string, HTMLElement>();
for (const d of DOORS) {
  const e = document.createElement(d.route ? 'a' : 'button');
  if (e instanceof HTMLAnchorElement) {
    e.href = hrefOf(d);
    e.className = `open ${d.id}`;
  } else e.type = 'button';
  e.textContent = d.short;
  if (!d.route) e.setAttribute('aria-label', `${d.short}, door shut for now`);
  nav.append(e);
  chips.set(d.id, e);
}

try {
  await start();
} catch (e) {
  // No WebGL, or something broke while building. The links still work.
  console.error(e);
  document.body.classList.add('flat');
  say('The bothy won’t draw on this machine, but the doors below still work.', 60);
}

/** The door he has just come out of for the first time, if there is one: that keepsake is still in his pocket. */
function fresh(): string | null {
  return lastDoor !== null && progress.load().doorEntries[lastDoor] === 1 ? lastDoor : null;
}

/** A phone, or a pad that is being held, feels a knock. */
function feel(ms: number): void {
  if (calm) return;
  const it: Partial<Navigator> = navigator, // Not every browser can.
    pad: Partial<Gamepad> | null = firstPad();
  if (touchy) it.vibrate?.(ms);
  void pad?.vibrationActuator
    ?.playEffect('dual-rumble', {
      duration: ms * 4,
      strongMagnitude: 0.35,
      weakMagnitude: 0.2,
    })
    .catch(() => undefined);
}

/** It takes a few seconds to roll through a door, which is long enough to have the game half there. */
function fetchAhead(d: DoorPlan): void {
  const link = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (!onHub || d.route === null || fetched.has(d.id) || link.connection?.saveData) return;
  if (d.needsDesk && (touchy || innerWidth < 900)) return;
  fetched.add(d.id);
  const base = new URL(d.route, location.href);
  void fetch(base)
    .then((r) => (r.ok ? r.text() : ''))
    .then((html) => {
      const page = new DOMParser().parseFromString(html, 'text/html');
      for (const e of page.querySelectorAll(
        'script[src], link[rel=stylesheet], link[rel=modulepreload]'
      )) {
        const l = document.createElement('link');
        l.rel = 'prefetch';
        l.href = new URL((e.getAttribute('src') ?? e.getAttribute('href'))!, base).href;
        document.head.append(l);
      }
    })
    .catch(() => undefined);
}

/** Lets the browser paint, and answer a tap, before going on. */
function breath(): Promise<void> {
  return new Promise((go) => {
    const next = (): void => {
      window.setTimeout(go, 0);
    };
    if (document.hidden) next();
    else requestAnimationFrame(next);
  });
}

async function start(): Promise<void> {
  const canvas = $('view') as HTMLCanvasElement;
  await Promise.all([
    document.fonts.load('40px "Young Serif"'),
    document.fonts.load('700 40px "Alegreya Sans"'),
    document.fonts.load('500 40px "Alegreya Sans"'),
  ]).catch(() => undefined);
  await breath(); // The name, the doors and the links are on the page before anything is built.
  const began = performance.now();
  const gl = new WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: query.has('still'),
    powerPreference: 'high-performance',
  });
  gl.toneMapping = NoToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = PCFShadowMap;
  gl.setClearColor(0x13090f);
  let { quality, scale } = ((): Pace => {
    if (query.has('q')) return { quality: clamp(Number(query.get('q')), 0, 2), scale: 1 };
    // What this machine could keep up with, if it has been here already since the tab was opened.
    try {
      const was = readPace(sessionStorage.getItem(PACE));
      if (was) return was;
    } catch {
      /* fine */
    }
    return { quality: touchy ? 1 : 2, scale: 1 };
  })();
  const pacer = new Pacer({ quality, scale }, !query.has('q'));

  /* ---------- the set ---------- */
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 460);
  await breath();
  const built = await buildRoom(Math.min(8, gl.capabilities.getMaxAnisotropy()), breath);
  await breath();
  scene.add(built.group, buildOutside());
  const beams = buildBeams();
  scene.add(beams);
  const fire = new Fire(quality > 1);
  scene.add(fire.group);
  const doors = await Doors.hang(quality, occasion, breath);
  await breath();
  scene.add(doors.group);
  const coo = new Coo();
  scene.add(coo.group);
  await breath();
  const tattie = new Tattie(),
    dog = new Dog(),
    wireless = new Wireless();
  scene.add(tattie.group, wireless.group);
  await breath();

  scene.add(new HemisphereLight(new Color(0.78, 0.62, 0.95), new Color(0.62, 0.34, 0.22), 0.62));
  const sun = new DirectionalLight(new Color(1, 0.6, 0.31), 5.2);
  sun.position.set(-3.4, 8.4, -17);
  sun.target.position.set(0.4, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(quality > 1 ? 2048 : 1024);
  Object.assign(sun.shadow.camera, {
    left: -9.5,
    right: 9.5,
    bottom: -6,
    top: 7,
    near: 4,
    far: 30,
  });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  // What the walls get back from the hills behind the audience.
  const soft = new DirectionalLight(new Color(1, 0.76, 0.8), 1.0);
  soft.position.set(3, 4, 12);
  scene.add(sun, sun.target, soft);
  const lamps = built.lanterns.map(({ hang, flame: c }, i) => {
    const l = new PointLight(new Color(1, 0.56, 0.22), 7, 6.5, 1.7);
    l.position.copy(Stir.GLOW);
    hang.add(l);
    return { l, c, i };
  });
  const stir = new Stir(built.lanterns, built.plates, built.kettle);
  const mantel = new Keepsakes();
  mantel.set(Object.keys(progress.load().doorEntries).filter((id) => id !== fresh()));
  scene.add(stir.dust, stir.spot, mantel.group);
  if (occasion) scene.add(hangUp(occasion));
  /** The clock on the mantel is right, wherever you are. */
  const [hours, minutes] = built.hands;
  let second = -1;
  const wind = (): void => {
    const now = new Date(),
      m = now.getMinutes() + now.getSeconds() / 60,
      was = second;
    second = now.getSeconds();
    if (second === was) return;
    hours.rotation.z = -((now.getHours() % 12) + m / 60) * (Math.PI / 6);
    minutes.rotation.z = -m * (Math.PI / 30);
    sound.tick(second % 2 > 0, smooth(4.2, 1.2, Math.hypot(room.x - 0.86, room.z + 2.6)));
  };

  /* ---------- the cast ---------- */
  const room = new Room(),
    haggis = new Haggis(),
    twin = new Haggis();
  scene.add(haggis.root);
  const props = room.loose.map((t) => {
    const g = t.kind === 'neep' ? neep(t.homeX * 100) : stone();
    g.children.forEach((c) => {
      c.castShadow = c.receiveShadow = true;
    });
    scene.add(g);
    return g;
  });
  await breath();
  const footprint = new Footprint(),
    underfoot = new Vector3();
  const wayOut = (d: DoorPlan, by: number): Vector3 =>
    new Vector3(d.x + d.wall.nx * by, 0, d.z + d.wall.nz * by);
  const comeBack = (id: string | null): void => {
    const d = DOORS.find((q) => q.id === id);
    if (!d) return;
    const p = wayOut(d, 1.1);
    room.x = p.x;
    room.z = p.z;
    room.vx = d.wall.nx * 4.2;
    room.vz = d.wall.nz * 4.2;
    room.yaw = d.yaw;
    room.roll = -4.2;
  };
  comeBack(lastDoor);
  const back = doorOf(lastDoor);
  if (back) {
    dog.wait(back, true);
    dog.welcome();
  }

  /* ---------- sound ---------- */
  const sound = new Sound();
  const tunes = new Tunes(settings.load().music.trackIndex);
  const soundBtn = $('sound') as HTMLButtonElement,
    musicBtn = $('music') as HTMLButtonElement;
  tunes.onchange = (playing) => {
    musicBtn.setAttribute('aria-pressed', String(playing));
  };
  sound.on = settings.load().sfx.enabled;
  soundBtn.setAttribute('aria-pressed', String(sound.on));
  soundBtn.onclick = () => {
    sound.wake();
    sound.on = !sound.on;
    soundBtn.setAttribute('aria-pressed', String(sound.on));
    settings.save({ ...settings.load(), sfx: { enabled: sound.on } });
    if (sound.on) sound.knock();
  };
  const strikeUp = async (): Promise<void> => {
    if (!(await tunes.toggle())) say('The piper’s not in.');
    settings.save({
      ...settings.load(),
      music: { trackIndex: tunes.track, enabled: tunes.playing },
    });
  };
  musicBtn.onclick = strikeUp;
  for (const k of ['pointerdown', 'keydown'] as const)
    addEventListener(
      k,
      () => {
        sound.wake();
      },
      { capture: true }
    );

  /* ---------- input ---------- */
  let moved = false;
  /** Roll over to a door and knock on it, or go in. */
  const visit = (d: DoorPlan): void => {
    if (going) return;
    fetchAhead(d);
    const p = wayOut(d, 1.9);
    hands.goal = { x: p.x, z: p.z, then: d, stage: 0, t: 0 };
  };
  const greet = (): void => {
    coo.greet();
    sound.moo();
    say('Coo.', 1.8);
  };
  const pat = (): void => {
    dog.pat();
    say('Good dog, Tattie.', 2.2);
  };
  const hands = new Hands({
    canvas,
    camera,
    him: room,
    busy: () => going !== null,
    point: (d) => (doors.pointed = d?.id ?? null),
    visit,
    sent: (x, z) => {
      stir.mark(x, z);
    },
    targets: [
      { at: () => coo.face, reach: 0.62, use: greet },
      { at: () => tattie.face, reach: 0.42, use: pat },
      { at: () => wireless.face, reach: 0.34, use: () => void strikeUp() },
    ],
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hands.letGo();
      sound.rest();
      tunes.rest();
    } else {
      sound.wake(false);
      tunes.carryOn();
    }
  });
  // Once clicked, a button would keep hold of the space bar, and that is for hopping.
  $('stage').addEventListener('click', (e) => {
    if (e.detail > 0 && e.target instanceof Element)
      e.target.closest<HTMLElement>('header button, nav a, nav button')?.blur();
  });
  for (const [id, chip] of chips) {
    for (const k of ['pointerenter', 'focus'] as const)
      chip.addEventListener(k, () => (doors.pointed = id));
    for (const k of ['pointerleave', 'blur'] as const)
      chip.addEventListener(k, () => (doors.pointed = null));
  }
  for (const d of DOORS)
    chips.get(d.id)!.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      visit(d);
    });
  /* ---------- through the door ---------- */
  let going: { d: DoorPlan; t: number; from: Vector3; look: Vector3; done: boolean } | null = null;
  const gaze = new Vector3(0, 1.8, -2),
    eye = new Vector3(0, 3.1, 12.4);
  const farCam = new PerspectiveCamera();
  const enter = (d: DoorPlan): void => {
    if (going) return;
    going = { d, t: 0, from: eye.clone(), look: gaze.clone(), done: false };
    hands.goal = null;
    hands.held = false;
    document.body.classList.add('passing');
    $('say').classList.remove('on');
    sound.creak();
    dog.wait(d, false);
    fetchAhead(d);
    progress.save(recordDoorEntry(progress.load(), d.id));
  };
  const remember = (d: DoorPlan): void => {
    try {
      sessionStorage.setItem(LAST, d.id);
    } catch {
      /* fine */
    }
  };
  const arrive = (d: DoorPlan): void => {
    const early = NOT_LIVE_YET.includes(d.id),
      small = d.needsDesk && (touchy || innerWidth < 900);
    if (onHub && !small) {
      remember(d);
      location.assign(hrefOf(d));
      return;
    }
    $('arrive-title').textContent = d.title;
    const note = $('arrive-note'),
      a = $('play') as HTMLAnchorElement;
    note.textContent = early
      ? 'This one opens when the new bothy goes live.'
      : small
        ? 'It needs a mouse, a keyboard and a wide screen.'
        : '';
    note.hidden = note.textContent === '';
    a.hidden = early;
    a.href = hrefOf(d);
    a.textContent = small ? 'Go anyway' : 'Play it on ha.ggis.xyz';
    a.onclick = () => {
      remember(d);
    };
    $('arrive').hidden = false;
    (early ? $('back') : a).focus({ preventScroll: true });
  };
  const reset = (id: string | null): void => {
    going = null;
    $('arrive').hidden = true;
    document.body.classList.remove('passing');
    Object.assign(room, { passing: false, y: 0, vy: 0, vx: 0, vz: 0, grounded: true });
    for (const p of doors.portals.values()) p.tip = p.beyond.tip;
    lens.look(scene, camera, true);
    comeBack(id);
    eye.set(room.x * 0.3, 3.1, 12.4);
    gaze.set(room.x * 0.2, 1.8, -2);
    veil = 1;
    doors.pointed = null;
    canvas.focus({ preventScroll: true });
    const d = doorOf(id);
    if (d) {
      dog.wait(d, true);
      dog.welcome();
      home(d.id, 0.9);
    }
  };
  $('back').onclick = () => {
    const d = going?.d.id ?? null;
    reset(d);
  };
  // The browser's Back button can bring this page back exactly as it was left.
  addEventListener('pageshow', (e) => {
    if (e.persisted && going) reset(going.d.id);
  });

  /* ---------- the lens ---------- */
  const lens = new Lens(gl, scene, camera, quality > 1 ? 4 : 2);
  let veil = 1,
    W = 1,
    H = 1;
  const resize = (): void => {
    W = Math.max(1, innerWidth);
    H = Math.max(1, innerHeight);
    gl.setPixelRatio(Math.min(devicePixelRatio, [1, 1.5, 2][quality]!) * scale);
    gl.setSize(W, H, false);
    lens.resize();
    const b = gl.getDrawingBufferSize(new Vector2());
    doors.resize(b.x, b.y, quality > 1 ? 1 : 0.75);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  /** He is back from somewhere. The first time, he has something with him. */
  const home = (id: string, secs: number): boolean => {
    const d = DOORS.find((q) => q.id === id),
      line = d && progress.load().doorEntries[id] ? mantel.bring(d.id, secs) : null;
    if (line)
      window.setTimeout(() => {
        say(line, 5);
      }, secs * 1000);
    return !!line;
  };
  if (mantel.all) coo.crown();
  const brought = lastDoor !== null && home(lastDoor, 1.2);
  const chapped = new Map<string, number>();
  const happen = (): void => {
    for (const h of room.happenings) {
      switch (h.kind) {
        case 'hop':
          sound.hop();
          break;
        case 'land':
          sound.land(h.force);
          dog.hear(room.x, room.z, h.force * 0.6);
          if (h.force > 5) feel(12);
          stir.jolt(room.x, room.z, h.force, true);
          if (h.force > 5 && Math.hypot(room.x - 1.7, room.z + 3.2) < 1.8) coo.jump();
          break;
        case 'bump':
          sound.bump(h.force);
          dog.hear(room.x, room.z, h.force);
          if (h.force > 2.5) feel(Math.min(24, h.force * 4));
          stir.jolt(room.x, room.z, h.force, false);
          if (h.what === 'hearth') {
            stir.swing(h.force);
            mantel.shake(h.force);
            sound.kettle(h.force);
          } else if (h.what === 'dresser') {
            stir.clatter(h.force);
            sound.plates(h.force);
          } else if (h.what === 'barrel') sound.barrel(h.force);
          break;
        case 'house':
          say(HOUSE_SAYS[h.ring]!, 3.5);
          if (h.ring === 0) {
            coo.greet();
            sound.moo();
          }
          break;
        case 'knock':
          if (h.what === 'neep') sound.neep(h.force);
          else sound.stone(h.force);
          break;
        case 'burn':
          sound.burn();
          fire.feed();
          coo.jump();
          say('Neeps are done.', 2);
          break;
        case 'hot':
          sound.bump(3);
          say('Careful. That’s how haggis gets cooked.');
          break;
        case 'chap': {
          sound.knock(h.door.id === 'just-five-more-minutes' ? 1.25 : 0.9);
          doors.chap(h.door.id);
          const n = chapped.get(h.door.id) ?? 0;
          chapped.set(h.door.id, n + 1);
          say(h.door.says[n % h.door.says.length]!);
          progress.save(recordLockedChap(progress.load()));
          hands.goal = null;
          break;
        }
        case 'enter':
          enter(h.door);
          break;
      }
    }
    room.happenings.length = 0;
  };

  /**
   * The first time in, the picture starts at the window with the sun in it and the doors shut,
   * and draws back. Not for anyone who has just come out of a door or would rather things kept still.
   */
  let reveal = calm || lastDoor !== null || (query.get('still') ?? 'opening') !== 'opening' ? 0 : 1;
  if (reveal > 0) doors.close();
  const WINDOW = { eye: new Vector3(-0.35, 3.55, 0.6), gaze: new Vector3(-1.05, 3.7, -14) };
  const shot = new Vector3(),
    aimAt = new Vector3(),
    tmp = new Vector3(),
    face = new Quaternion();
  const frameRoom = (dt: number, snap: boolean): void => {
    const v = viewOf(room.x, room.y, room.z, W / H);
    camera.fov = v.fov;
    camera.updateProjectionMatrix();
    shot.fromArray(v.eye);
    aimAt.fromArray(v.gaze);
    if (!calm) {
      shot.x += Math.sin(time.value * 0.23) * 0.07;
      shot.y += Math.sin(time.value * 0.31) * 0.035;
    }
    if (reveal > 0) {
      // Anyone in a hurry can be: it is over in a second once they touch something.
      reveal = Math.max(0, reveal - dt / (moved || hands.goal || hands.held ? 1.1 : 3.8));
      const back = smooth(0, 1, reveal);
      shot.lerp(WINDOW.eye, back);
      aimAt.lerp(WINDOW.gaze, back);
      doors.held = Math.max(0, Math.ceil((reveal - 0.3) / 0.13));
      snap = true;
    }
    const k = snap ? 1 : 1 - Math.exp(-3.2 * dt);
    eye.lerp(shot, k);
    gaze.lerp(aimAt, k);
    camera.position.copy(eye);
    camera.lookAt(gaze);
  };
  const local = (d: DoorPlan, u: number, y: number, n: number, out: Vector3): Vector3 =>
    out.set(d.x + d.wall.dx * u + d.wall.nx * n, y, d.z + d.wall.dz * u + d.wall.nz * n);

  const frameDoor = (dt: number): void => {
    const g = going!,
      d = g.d,
      way = doors.portals.get(d.id)!,
      { walk, shots, ground, lift } = way.beyond,
      T = calm ? 0.9 : 3.1;
    g.t += dt;
    const t = clamp(g.t / T);
    way.tip = lerp(way.beyond.tip, 0, smooth(0.25, 0.85, t));
    // He keeps rolling, on into the place.
    const n = (room.x - d.x) * d.wall.nx + (room.z - d.z) * d.wall.nz,
      u = (room.x - d.x) * d.wall.dx + (room.z - d.z) * d.wall.dz;
    const tu = n > -0.6 ? 0 : walk.u,
      tn = walk.n,
      du = tu - u,
      dn = tn - n,
      far = Math.hypot(du, dn);
    const go = far > 0.4 ? clamp(far / 2.5, 0.2, 0.68) : 0;
    const wx = (du * d.wall.dx + dn * d.wall.nx) / far,
      wz = (du * d.wall.dz + dn * d.wall.nz) / far;
    room.step(dt, { x: wx * go, z: wz * go, hop: false });
    room.x += d.wall.dx * (n > -0.7 ? -u * Math.min(1, dt * 7) : 0);
    room.z += d.wall.dz * (n > -0.7 ? -u * Math.min(1, dt * 7) : 0);
    if (n < SILL_Z) {
      const z = n - SILL_Z;
      room.y = ground(u, z) * Math.cos(way.tip) + z * Math.sin(way.tip) + lift * smooth(0, -2, z);
    }
    // The camera follows him in.
    const e = t * t * (3 - 2 * t);
    if (calm) {
      camera.position.copy(g.from);
      camera.lookAt(g.look);
      lens.veil = smooth(0.2, 1, t);
    } else {
      const [a, b, c] = shots.from.map((s) => local(d, ...s, new Vector3())) as [
        Vector3,
        Vector3,
        Vector3,
      ];
      bez(g.from, a, b, c, e, camera.position);
      const [l1, l2, l3] = shots.to.map((s) => local(d, ...s, new Vector3())) as [
        Vector3,
        Vector3,
        Vector3,
      ];
      bez(g.look, l1, l2, l3, Math.min(1, e * 1.12), tmp);
      camera.lookAt(tmp);
      camera.fov = ease(camera.fov, W / H < 0.8 ? shots.fov + 16 : shots.fov, 1.6, dt);
      camera.updateProjectionMatrix();
    }
    if (!g.done && g.t > T * (onHub ? 0.92 : 0.97)) {
      g.done = true;
      arrive(d);
    }
  };

  /* ---------- run ---------- */
  let last = performance.now(),
    touched = last,
    skip = false;
  for (const k of ['pointerdown', 'pointermove', 'keydown'] as const)
    addEventListener(k, () => (touched = performance.now()), { passive: true });
  const frame = (now: number): void => {
    // Nobody has touched it for a while: every other picture will do, and the battery lasts.
    const dozing = now - touched > 45_000 && !going && !hands.goal && room.speed < 0.05;
    if (dozing && (skip = !skip)) {
      requestAnimationFrame(frame);
      return;
    }
    const raw = (now - last) / 1000,
      dt = Math.min(0.05, raw);
    last = now;
    tick(dt);
    if (!dozing && !going && !document.hidden && pacer.took(raw)) {
      ({ quality, scale } = pacer.pace);
      fire.light.castShadow = false;
      resize();
      try {
        sessionStorage.setItem(PACE, writePace(pacer.pace));
      } catch {
        /* fine */
      }
    }
    requestAnimationFrame(frame);
  };
  /** How far to one side something sounds, from where the picture is seen. */
  const side = (x: number): number => clamp((x - eye.x) / 8, -0.7, 0.7);
  /** Doors he has been told about. */
  const told = new Set<string>();
  let beat = 0,
    drawn = false,
    introduced = false;
  sun.shadow.autoUpdate = fire.light.shadow.autoUpdate = false;
  const tick = (dt: number, draw = true): void => {
    const then = time.value;
    time.value += calm ? dt * 0.4 : dt;
    if (occasion === 'hogmanay' && bangs(then, time.value)) sound.thud();
    if (going) frameDoor(dt);
    else {
      const w = hands.wish(dt);
      if (!moved && (w.x || w.z || w.hop)) moved = true;
      room.step(dt, w);
      frameRoom(dt, false);
    }
    happen();
    haggis.update(room, dt);
    room.loose.forEach((t, i) => {
      const g = props[i]!;
      g.visible = t.away <= 0;
      g.position.set(t.x, t.y + (t.kind === 'neep' ? t.r * 0.92 : 0), t.z);
      g.quaternion.set(...t.q);
    });
    dog.step(dt, room);
    tattie.update(dog, dt, time.value);
    for (const n of dog.news) {
      if (n === 'wuff') {
        sound.wuff();
        tattie.bark();
      } else if (n === 'step') sound.paw(onRug(dog));
      else if (n === 'thump') sound.thump();
      else if (n === 'sniff') sound.sniff();
      else {
        sound.lick();
        tattie.lick();
        if (!introduced) say('That’s Tattie. She thinks he smells delicious.', 4.5);
        introduced = true;
      }
    }
    dog.news.length = 0;
    settle(room, dog);
    mantel.update(dt, (force) => {
      sound.clink(force);
      if (mantel.all) coo.crown();
    });
    fire.update(dt);
    const pulse = calm ? 0 : tunes.beat;
    wireless.update(dt, tunes.playing, tunes.track, pulse);
    coo.update(dt, time.value, tmp.set(room.x, room.y + 0.6, room.z), pulse);
    for (const { l, c, i } of lamps) {
      const f = 0.86 + 0.16 * Math.sin(time.value * 9 + i * 4) * Math.sin(time.value * 5.3 + i);
      l.intensity = 3 * f;
      c.scale.y = 1.9 * f;
    }
    sound.update(
      dt,
      Math.hypot(room.loose[4]!.vx, room.loose[4]!.vz),
      room.grounded ? room.speed : 0,
      onRug(room),
      { him: side(room.x), hearth: side(0), window: side(1.6), dog: side(dog.x) },
      [...doors.portals.values()].map((p) => ({
        id: p.plan.id,
        loud: p.swing * smooth(4.6, 0.9, Math.hypot(room.x - p.plan.x, room.z - p.plan.z)),
        side: side(p.plan.x),
      }))
    );
    if (!query.has('still')) wind();
    stir.update(dt, time.value);
    const near = hands.nearest();
    if (near && room.open.has(near.id) && moved && !going && !hands.goal && !told.has(near.id)) {
      told.add(near.id);
      say(near.about);
    }
    for (const [id, c] of chips) c.classList.toggle('near', near?.id === id);

    // His double on the far side, so there is no seam as he crosses.
    const way = nearestWay(),
      f = way.frame;
    if (twin.root.parent !== way.beyond.scene) way.beyond.scene.add(twin.root);
    f.updateWorldMatrix(true, false);
    twin.copy(haggis);
    twin.root.position.copy(haggis.root.position).applyMatrix4(tmpM.copy(f.matrixWorld).invert());
    twin.root.quaternion.copy(face.copy(f.quaternion).invert());
    twin.root.visible = twin.root.position.z < 2;
    way.beyond.world.updateWorldMatrix(true, false);
    footprint.under(
      way.beyond.world,
      way.beyond.world.worldToLocal(underfoot.copy(twin.root.position)),
      room.yaw - way.plan.yaw,
      way.beyond.ground
    );

    doors.update(dt, haggis.root.position, going?.d.id ?? null);
    camera.updateMatrixWorld();
    tmp.set(room.x, 0, room.z + 0.5).project(camera);
    inTheWay = (tmp.y + 1) * H < Math.max(320, H * 0.37) && Math.abs(tmp.x) * W < 760;
    veil = Math.max(0, veil - dt * 1.1);
    if (!(calm && going)) lens.veil = veil * veil;
    doors.through(way, camera, farCam);
    const across = tmp.setFromMatrixPosition(farCam.matrixWorld);
    if (!draw) return;
    // Shadows are only redrawn when something that throws one has moved.
    const stirring =
      room.speed > 0.01 ||
      !room.grounded ||
      Math.abs(room.yawV) > 0.01 ||
      Math.abs(room.squash - 1) > 0.002 ||
      dog.speed > 0 ||
      dog.y > 0 ||
      room.loose.some((t) => t.away <= 0 && Math.hypot(t.vx, t.vz) + t.y > 0.01);
    const redraw = beat++ % 6 === 0 || stirring;
    sun.shadow.needsUpdate = redraw;
    fire.light.shadow.needsUpdate = redraw && beat % 2 === 1 && fire.light.castShadow;
    if (going && across.z < SILL_Z + 0.12) {
      doors.stir(way, across, haggis.root.position, dt);
      lens.look(way.beyond.scene, farCam, false);
    } else {
      doors.render(gl, camera, haggis.root.position, dt);
      lens.look(scene, camera, true);
    }
    lens.render();
    if (!drawn) {
      drawn = true;
      performance.mark('hubFirstFrame');
    }
  };
  const nearestWay = (): Portal =>
    doors.portals.get(going?.d.id ?? '') ??
    [...doors.portals.values()].reduce((a, b) =>
      Math.hypot(room.x - a.plan.x, room.z - a.plan.z) <
      Math.hypot(room.x - b.plan.x, room.z - b.plan.z)
        ? a
        : b
    );
  tidy();
  frameRoom(0, true);
  document.body.classList.add('lit');
  const compiled = doors.ready(gl, camera);
  gl.setRenderTarget(lens.target);
  const roomReady = gl.compileAsync(scene, camera);
  gl.setRenderTarget(null);
  const ready = Math.round(performance.now() - began);
  if (query.has('still')) {
    gl.info.autoReset = false;
    Object.assign(window, {
      bothy: {
        room,
        dog,
        tattie,
        wireless,
        tick,
        visit,
        greet,
        enter: (id: DoorPlan['id']) => {
          const d = DOORS.find((q) => q.id === id)!,
            p = wayOut(d, HAGGIS.hit);
          Object.assign(room, { x: p.x, z: p.z, vx: d.wall.nx * -4, vz: d.wall.nz * -4 });
          room.passing = true;
          enter(d);
        },
        state: () => ({
          going: going !== null,
          ajar: [...doors.portals.values()].map((p) => p.swing),
          quality,
          tris: gl.info.render.triangles,
          calls: gl.info.render.calls,
          ready,
          kept: mantel.kept,
          held: { ...gl.info.memory, programs: gl.info.programs?.length },
        }),
        camera,
      },
    });
  } else {
    // The card gets its programs ready while the page can still answer.
    // If it never says that it has, start anyway.
    await Promise.race([
      Promise.allSettled([compiled, roomReady]),
      new Promise((go) => window.setTimeout(go, 4000)),
    ]);
    requestAnimationFrame((t) => {
      last = touched = t;
      frame(t);
    });
  }
  window.setTimeout(
    () => {
      if (moved || going || brought) return;
      const hello = greeting(progress.load().visits, lastDoor ? null : occasion);
      if (hello && !lastDoor) say(hello);
      else
        say(
          touchy
            ? 'Drag to roll him about. Tap him to hop.'
            : 'Arrow keys or WASD to roll. Space to hop.',
          7
        );
    },
    reveal > 0 ? 4000 : 1300
  );
}

const onRug = (o: { x: number; z: number }): boolean =>
  Math.abs(o.x) < 2.5 && Math.abs(o.z + 1.05) < 1.05;

/** From the button out. */
const HOUSE_SAYS = [
  'On the button! The coo’s impressed.',
  'In the red. Bonny stone.',
  'In the white. No bad.',
  'Biting the blue. That counts.',
];

function bez(a: Vector3, b: Vector3, c: Vector3, d: Vector3, t: number, out: Vector3): void {
  const s = 1 - t;
  out
    .set(0, 0, 0)
    .addScaledVector(a, s * s * s)
    .addScaledVector(b, 3 * s * s * t)
    .addScaledVector(c, 3 * s * t * t)
    .addScaledVector(d, t * t * t);
}
const tmpM = at(0, 0, 0);
