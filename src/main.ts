import './style.css';
import { copyStill, softwareDisplay } from './bothy/present.ts';
import {
  Matrix4,
  NoToneMapping,
  BasicShadowMap,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { answer } from './answers.ts';
import { dayOf, full, keepDay, unread, write, type Indoors } from './app/book.ts';
import { recordDoorEntry, recordVisit } from './app/progress.ts';
import { Pacer, readPace, writePace } from './app/pace.ts';
import {
  OCCASIONS,
  SEASONS,
  greeting,
  occasionOn,
  seasonOn,
  yearOf,
  type Occasion,
} from './app/almanac.ts';
import { book, note, progress, settings } from './attic.ts';
import { DEEDS, light as lightBook, openBook, reading, shutBook } from './book.ts';
import { Hands, firstPad } from './hands.ts';
import { Tunes } from './tunes.ts';
import { Coo } from './bothy/coo.ts';
import { Dog, doorOf } from './bothy/dog.ts';
import { DOORS, type DoorPlan } from './bothy/plan.ts';
import { Doors, SILL_Z, type Portal } from './bothy/doors.ts';
import { hangUp } from './bothy/festive.ts';
import { Fire, buildBeams } from './bothy/fire.ts';
import { Haggis } from './bothy/haggis.ts';
import { Keepsakes } from './bothy/keepsakes.ts';
import { clamp, smooth, tidy } from './bothy/kit.ts';
import { Ledger } from './bothy/ledger.ts';
import { Light } from './bothy/light.ts';
import { Tattie } from './bothy/tattie.ts';
import { Wireless } from './bothy/wireless.ts';
import { Night } from './bothy/night.ts';
import { buildOutside, time } from './bothy/outside.ts';
import { Lens } from './bothy/post.ts';
import { buildRoom } from './bothy/room.ts';
import { Shot } from './bothy/shot.ts';
import { HAGGIS, Room } from './bothy/sim.ts';
import { Sound } from './bothy/audio.ts';
import { Stir } from './bothy/stir.ts';
import { Footprint, neep, settle, stone } from './bothy/props.ts';
import {
  $,
  breath,
  calm,
  chips,
  fetchAhead,
  hrefOf,
  hush,
  makeRoom,
  onHub,
  query,
  say,
  settleTitle,
  slip,
  showCard,
  straightIn,
  touchy,
} from './page.ts';
import { PICTURE } from './postcard.ts';

/** Stops whatever is playing. There is nothing on the flat page to stop it with. */
let quiet = (): void => undefined;

progress.save(recordVisit(progress.load()));
const pocket = note('ggis_hub_last_door'),
  pace = note('ggis_hub_pace'),
  left = note('ggis_hub_room'),
  lastDoor = pocket.read();
pocket.write(null);

/** What day it is. `?on=burns` tries one out; a page held still for a picture has none. */
const occasion = ((): Occasion | null => {
  const asked = query.get('on');
  if (asked !== null) return OCCASIONS.find((o) => o === asked) ?? null;
  const now = new Date();
  return query.has('still') ? null : occasionOn(now.getMonth() + 1, now.getDate());
})();

if (occasion && !query.has('on')) book.save(keepDay(book.load(), occasion, yearOf(new Date())));
lightBook();

/** The glen keeps the seasons. `?season=winter` tries one out, and a page held still is in summer. */
const season =
  SEASONS.find((s) => s === query.get('season')) ??
  (query.has('still') ? 'summer' : seasonOn(new Date().getMonth() + 1));

/** An address on the hub that leads nowhere: the server sends all of those here. */
const lost = onHub && !['/', '/index.html'].includes(location.pathname);
if (lost) history.replaceState(null, '', '/');

// Someone who has been before knows the name already, and is on their way back to a door.
if (lastDoor !== null) settleTitle();

try {
  await start();
} catch (e) {
  giveUp(e);
}

/** No WebGL, or something has broken. There is a picture of the room, and the links still work. */
function giveUp(e: unknown): void {
  console.error(e);
  settleTitle();
  document.body.classList.remove('passing');
  document.body.classList.add('flat');
  quiet();
  say('The bothy won’t draw on this machine, but the doors below still work.', 60);
}

/** The door he has just come out of for the first time, if there is one: that keepsake is still in his pocket. */
function fresh(): string | null {
  return lastDoor !== null && progress.load().doorEntries[lastDoor] === 1 ? lastDoor : null;
}

async function start(): Promise<void> {
  const canvas = $('view') as HTMLCanvasElement;
  // The signs are painted with these. If they never come, plainer letters will do.
  await Promise.race([
    Promise.allSettled([
      document.fonts.load('40px "Young Serif"'),
      document.fonts.load('700 40px "Alegreya Sans"'),
      document.fonts.load('500 40px "Alegreya Sans"'),
    ]),
    new Promise((go) => window.setTimeout(go, 4000)),
  ]);
  await breath(); // The name, the doors and the links are on the page before anything is built.
  const began = performance.now();
  const pacer = ((): Pacer => {
    if (query.has('q'))
      return new Pacer({ quality: clamp(Number(query.get('q')), 0, 2), scale: 1 }, false);
    // What this machine could keep up with, if it has been here already since the tab was opened.
    return new Pacer(readPace(pace.read()) ?? { quality: touchy ? 1 : 2, scale: 1 });
  })();
  let { quality, scale } = pacer.pace;
  let software = false;
  const finely = (): number => {
    const limit = software ? Math.sqrt(129600 / Math.max(1, innerWidth * innerHeight)) : Infinity;
    return Math.min(devicePixelRatio, [1, 1.5, 2][quality]!, limit) * scale;
  };
  // The size it will be. Once the card has hold of it, a change of size keeps everybody waiting.
  canvas.width = innerWidth * finely();
  canvas.height = innerHeight * finely();
  const gl = new WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: query.has('still'),
    powerPreference: 'high-performance',
  });
  // Start within a CPU renderer's budget. Its first frames can be longer than
  // the pacer's pause threshold. Explicit quality settings still take priority.
  let drawn = false;
  const firstPicture = (): void => {
    if (drawn) return;
    drawn = true;
    document.body.classList.add('ready');
    performance.mark('hubFirstFrame');
  };
  const present = softwareDisplay(canvas, query.has('still'), firstPicture);
  software = !query.has('q') && !!present;
  if (software) quality = pacer.pace.quality = 0;
  gl.toneMapping = NoToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = software ? BasicShadowMap : PCFShadowMap;
  const dark = (): void => {
    gl.setClearColor(0x13090f);
  };
  dark();
  // The card can be taken away, when a laptop wakes or a phone is short of memory. three.js puts
  // everything back when it returns. Until then there is nothing to draw on.
  let broken = false,
    /** There was music when the room went. */
    piped = false,
    /** What was drawn has been wiped, or never was. */
    blank = true,
    beat = 0,
    queued = 0,
    waiting = 0;
  const again = (): void => {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(frame);
  };
  canvas.addEventListener('webglcontextlost', () => {
    broken = true;
    waiting = window.setTimeout(() => {
      giveUp('The graphics card has gone, and not come back.');
    }, 4000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(waiting);
    broken = false;
    if (document.body.classList.replace('flat', 'lit')) {
      hush();
      sound.on = settings.load().sfx.enabled;
      if (piped) tunes.carryOn(true);
      piped = false;
    }
    dark(); // It comes back black.
    beat = 0; // Every shadow afresh.
    blank = true;
    lens.look(scene, camera, true);
    again();
  });

  /* ---------- the set ---------- */
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 460),
    shot = new Shot(camera, calm);
  await breath();
  const built = await buildRoom(
    software ? 1 : Math.min(8, gl.capabilities.getMaxAnisotropy()),
    breath,
    software
  );
  await breath();
  const outside = buildOutside(season),
    beams = buildBeams();
  scene.add(built.group, outside.group, beams.group);
  const fire = new Fire(quality > 1);
  scene.add(fire.group);
  const doors = await Doors.hang(quality, occasion, breath, software);
  canvas.addEventListener('webglcontextlost', () => {
    doors.releaseTarget();
  });
  await breath();
  scene.add(doors.group);
  const coo = new Coo();
  scene.add(coo.group);
  await breath();
  const tattie = new Tattie(),
    dog = new Dog(),
    wireless = new Wireless(),
    ledger = new Ledger();
  scene.add(tattie.group, wireless.group, ledger.group);
  await breath();

  const light = new Light(built.lanterns, quality > 1);
  if (software) {
    const shadow = light.sun.shadow;
    shadow.mapSize.setScalar(512);
    // On restore three switches from its default PCF to Basic and rebuilds
    // this target. Retire the old context's objects before that switch.
    canvas.addEventListener('webglcontextlost', () => {
      shadow.map?.dispose();
      shadow.map = null;
    });
  }
  scene.add(light.group);
  const night = new Night(scene, outside, beams.dark, light, occasion === 'hogmanay', calm);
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
  let emptied = false;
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
  // The neeps are where they were left, until the tab is shut. Then somebody tidies up.
  room.putBack(left.read() ?? '');
  addEventListener('pagehide', () => {
    left.write(emptied ? null : room.lying);
    // Also when it found that less would not help, or it would try that again every time.
    if (pacer.pace.stay) pace.write(writePace(pacer.pace));
  });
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
  tunes.onnext = () => {
    const was = settings.load();
    settings.save({ ...was, music: { ...was.music, trackIndex: tunes.track } });
  };
  quiet = () => {
    piped = tunes.stop() || piped;
    sound.on = false;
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
    else if (tunes.playing) did('tune');
    settings.save({
      ...settings.load(),
      music: { trackIndex: tunes.track, enabled: tunes.playing },
    });
  };
  musicBtn.onclick = strikeUp;
  // A phone only counts a touch as asking for sound once the finger is lifted.
  for (const k of ['pointerdown', 'pointerup', 'keydown'] as const)
    addEventListener(
      k,
      () => {
        sound.wake();
      },
      { capture: true }
    );

  /* ---------- the bothy book ---------- */
  const celebrate = (): void => {
    haggis.celebrate();
    twin.celebrate();
    coo.jump();
    say('That’s the book full. He’s got a festival partyhat for it.', 7);
    night.begin();
  };
  /** He was on his way out when it was filled, and is back. */
  const wellDone = (id: string): void => {
    const b = book.load();
    // Only when it was that door that filled it, and only the first time he is home from it.
    if (!full(b, DEEDS) || Object.keys(b.deeds).at(-1) !== id || !unread(b).includes(id)) return;
    if (progress.load().doorEntries[id] !== 1) return;
    const soon = (ms: number): void => {
      window.setTimeout(() => {
        // Not behind the pages, and not behind his back.
        if (going || reading()) soon(500);
        else celebrate();
      }, ms);
    };
    soon(6500);
  };
  /** Something worth writing down, if it is not there yet. */
  const did = (what: Indoors | DoorPlan['id']): void => {
    const was = book.load(),
      now = write(was, what, dayOf(new Date()));
    if (now === was) return;
    book.save(now);
    lightBook();
    ledger.turn();
    sound.page();
    slip(DEEDS.find((d) => d.id === what)!.done);
    if (full(now, DEEDS) && !going) celebrate();
  };
  const read = (): void => {
    if (going) return;
    hands.letGo();
    ledger.turn();
    sound.page();
    openBook(
      () => {
        // As it was before anybody came.
        emptied = true;
        location.reload();
      },
      picture,
      () => {
        say('That’s the Merry Dancers out.', 5);
        night.begin();
      }
    );
  };
  $('book').onclick = (e) => {
    // Shutting the book gives the keys back to whatever had them. After a click that is nobody.
    if (e.detail > 0) $('book').blur();
    read();
  };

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
    did('coo');
  };
  const pat = (): void => {
    dog.pat();
    say('Good dog, Tattie.', 2.2);
    did('tattie');
  };
  const hands = new Hands({
    canvas,
    camera,
    him: room,
    busy: () => going !== null,
    reading,
    read,
    point: (d) => (doors.pointed = d?.id ?? null),
    visit,
    sent: (x, z) => {
      stir.mark(x, z);
    },
    targets: [
      { at: () => coo.face, reach: 0.62, near: 3.6, use: greet },
      { at: () => tattie.face, reach: 0.42, near: 2.8, use: pat, last: true },
      { at: () => ledger.face, reach: 0.4, near: 2, use: read },
      { at: () => wireless.face, reach: 0.34, near: 2, use: () => void strikeUp() },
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
      if (document.body.classList.contains('flat')) return; // There is nobody to roll over to it.
      e.preventDefault();
      if (hands.goal?.then === d && straightIn(d) && !going) {
        // Asked twice. They have seen him roll, and want to be there.
        veil = 1;
        enterFrom(d);
        going = { d, done: true };
        arrive(d);
      } else visit(d);
    });
  addEventListener('pointerdown', () => {
    shot.hurry = going !== null;
  });
  addEventListener('keydown', (e) => {
    if (going && !e.repeat && (e.code === 'Space' || e.code === 'Enter')) shot.hurry = true;
  });
  /* ---------- through the door ---------- */
  const leaveBy = (d: DoorPlan): void => {
    progress.save(recordDoorEntry(progress.load(), d.id));
    did(d.id);
  };
  let going: { d: DoorPlan; done: boolean } | null = null;
  const farCam = new PerspectiveCamera();
  const enter = (d: DoorPlan): void => {
    if (going) return;
    going = { d, done: false };
    shot.follow();
    settleTitle();
    hands.goal = null;
    hands.letGo();
    document.body.classList.add('passing');
    hush();
    sound.creak();
    dog.wait(d, false);
    fetchAhead(d);
    leaveBy(d);
  };
  const remember = (d: DoorPlan): void => {
    pocket.write(d.id);
  };
  const arrive = (d: DoorPlan): void => {
    const leaving = (): void => {
      remember(d);
    };
    if (!straightIn(d)) {
      showCard(d, leaving);
      return;
    }
    leaving();
    location.assign(hrefOf(d));
    // If the game does not answer, or they press Stop, there has to be a way out of here.
    late = window.setTimeout(() => {
      showCard(d, leaving, true);
    }, 8000);
  };
  let late = 0;
  /** Puts him on the step of a door, going in. */
  const enterFrom = (d: DoorPlan): void => {
    const p = wayOut(d, HAGGIS.hit);
    Object.assign(room, { x: p.x, z: p.z, vx: d.wall.nx * -4, vz: d.wall.nz * -4 });
    room.passing = true;
    enter(d);
  };
  const reset = (id: string | null): void => {
    going = null;
    pocket.write(null);
    clearTimeout(late);
    late = 0;
    $('arrive').hidden = true;
    document.body.classList.remove('passing');
    Object.assign(room, { passing: false, y: 0, vy: 0, vx: 0, vz: 0, grounded: true });
    for (const p of doors.portals.values()) p.tip = p.beyond.tip;
    lens.look(scene, camera, true);
    comeBack(id);
    shot.cut(room.x);
    veil = 1;
    doors.pointed = null;
    canvas.focus({ preventScroll: true });
    const d = doorOf(id);
    if (d) {
      dog.wait(d, true);
      dog.welcome();
      home(d.id, 0.9);
      wellDone(d.id);
    }
  };
  $('back').onclick = () => {
    if (late) stop(); // It may still be on its way.
    const d = going?.d.id ?? null;
    reset(d);
  };
  // The browser's Back button can bring this page back exactly as it was left.
  addEventListener('pageshow', (e) => {
    if (e.persisted && going) reset(going.d.id);
  });

  /* ---------- the lens ---------- */
  const lens = new Lens(gl, scene, camera, software ? 0 : quality > 1 ? 4 : 2);
  // Make the first software frame visible even if the next one takes a while.
  let veil = software ? 0.6 : 1,
    W = 1,
    H = 1;
  const resize = (w = innerWidth, h = innerHeight, dots = finely()): void => {
    W = Math.max(1, w);
    H = Math.max(1, h);
    gl.setPixelRatio(dots);
    gl.setSize(W, H, false);
    lens.resize();
    const b = gl.getDrawingBufferSize(new Vector2());
    doors.resize(b.x, b.y, quality > 1 ? 1 : 0.75);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', () => {
    resize();
    blank = true;
  });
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
  if (full(book.load(), DEEDS)) {
    haggis.celebrate();
    twin.celebrate();
    if (back) wellDone(back.id);
  }
  const house = {
    room,
    sound,
    dog,
    coo,
    stir,
    mantel,
    fire,
    doors,
    did,
    enter,
    refused: () => {
      hands.goal = null;
    },
  };

  const tmp = new Vector3(),
    face = new Quaternion();
  // The first time in, the picture starts at the window with the sun in it and the doors shut, and
  // draws back. Not for anyone who has just come out of a door, or would rather things kept still.
  if (!calm && lastDoor === null && (query.get('still') ?? 'opening') === 'opening') {
    shot.opening = 0;
    doors.close();
  } else settleTitle();
  if (lastDoor === null && !query.has('still')) {
    const controlsHint = touchy
      ? 'Drag to roll · tap things to poke · B for the book'
      : 'WASD or arrows to roll · Space to hop · E to poke · B for the book';
    window.setTimeout(() => {
      if (!moved && !going && !reading()) say(controlsHint, 6);
    }, 3200);
  }
  const frameRoom = (dt: number, snap = false): void => {
    const opening = shot.opening < 1,
      hurry = moved || hands.goal !== null || hands.held,
      shut = shot.room(room, W / H, dt, time.value, hurry, snap);
    if (!opening) return;
    doors.held = shut;
    if (hurry || shot.opening > 0.22) settleTitle();
  };
  const frameDoor = (dt: number): void => {
    const { d } = going!,
      t = shot.through(doors.portals.get(d.id)!, room, W / H, dt);
    if (calm) lens.veil = smooth(0.2, 1, t);
    if (!going!.done && t > (onHub ? 0.92 : 0.97)) {
      going!.done = true;
      arrive(d);
    }
  };

  /* ---------- run ---------- */
  let last = performance.now(),
    touched = last,
    nextRestFrame = 0;
  for (const k of ['pointerdown', 'pointermove', 'keydown'] as const)
    addEventListener(k, () => (touched = performance.now()), { passive: true });
  const frame = (now: number): void => {
    if (broken) {
      sound.still();
      return;
    }
    // The room holds its breath while the book is read. It is behind the pages anyway.
    if (reading() && !blank) {
      sound.still();
      if (firstPad()?.buttons[1]?.pressed) shutBook();
      last = now;
      again();
      return;
    }
    // Carry the fractional interval on screens such as 75 Hz. Skipping alternate
    // callbacks as well as capping the rate would only give 18.75 Hz there.
    const dozing = now - touched > 45_000 && !going && !hands.goal && room.speed < 0.05;
    if (dozing && !blank && now < nextRestFrame - 0.5) {
      again();
      return;
    }
    nextRestFrame = dozing ? Math.max(nextRestFrame, now - 16) + 1000 / 30 : now + 1000 / 30;
    const raw = (now - last) / 1000,
      dt = Math.min(0.05, raw);
    last = now;
    if (drawn && !dozing && !going && !document.hidden && pacer.took(raw)) {
      ({ quality, scale } = pacer.pace);
      fire.light.castShadow = false;
      resize();
      pace.write(writePace(pacer.pace));
    }
    // After any change of size, which wipes the last picture.
    try {
      tick(dt, !present || present.ready());
    } catch (e) {
      giveUp(e);
      return;
    }
    again();
  };
  /** How far to one side something sounds, from where the picture is seen. */
  const side = (x: number): number => clamp((x - shot.eye.x) / 8, -0.7, 0.7);
  /** Doors he has been told about. */
  const told = new Set<string>();
  let introduced = false;
  fire.light.shadow.autoUpdate = false;
  const tick = (dt: number, draw = true): void => {
    // A manual tick must not allocate new targets on the lost context.
    if (broken) return;
    const then = time.value;
    time.value += calm ? dt * 0.4 : dt;
    if (night.update(dt, then)) sound.thud();
    if (going) frameDoor(dt);
    else {
      const w = hands.wish(dt);
      if (!moved && (w.x || w.z || w.hop)) moved = true;
      room.step(dt, w);
      frameRoom(dt);
    }
    if (moved && room.idle >= REST && room.idle - dt < REST && onRug(room)) did('rest');
    answer(house);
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
    outside.train(time.value);
    light.flicker(time.value);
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
    ledger.update(dt);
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
    makeRoom(
      (tmp.y + 1) * H < Math.max(W > 860 ? 320 : 480, H * 0.37) && Math.abs(tmp.x) * W < 760
    );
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
    const redraw = beat++ % 6 === 0 || (stirring && (!software || beat % 3 === 1));
    light.sun.shadow.needsUpdate = redraw;
    fire.light.shadow.needsUpdate = redraw && beat % 2 === 1 && fire.light.castShadow;
    if (going && across.z < SILL_Z + 0.12) {
      doors.stir(way, across, haggis.root.position, dt);
      lens.look(way.beyond.scene, farCam, false);
    } else {
      doors.render(gl, camera, haggis.root.position, dt);
      lens.look(scene, camera, true);
    }
    lens.render();
    if (present) present.send();
    else firstPicture();
    blank = false;
  };
  /** The room as it is now, for a postcard. The window goes back to its own size after. */
  const picture = (): HTMLCanvasElement => {
    if (broken) throw new Error('There is nothing to draw on.');
    const copy = document.createElement('canvas');
    copy.width = PICTURE.w;
    copy.height = PICTURE.h;
    const draw = (): void => {
      frameRoom(0, true);
      tick(0);
    };
    veil = 0; // Not one taken while the lights were coming up.
    try {
      resize(PICTURE.w, PICTURE.h, 1);
      draw();
      // Straight away: a drawing is only there until the page is next painted.
      copyStill(canvas, copy);
    } finally {
      resize();
      draw();
    }
    return copy;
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
  const compiled = [doors.ready(gl, camera), lens.ready()];
  const ready = Math.round(performance.now() - began);
  if (query.has('still')) {
    gl.info.autoReset = false;
    Object.assign(window, {
      bothy: {
        room,
        dog,
        tattie,
        wireless,
        ledger,
        haggis,
        did,
        tick,
        visit,
        greet,
        enter: (id: DoorPlan['id']) => {
          enterFrom(DOORS.find((q) => q.id === id)!);
        },
        doorAt: (id: string) => {
          const d = DOORS.find((q) => q.id === id)!;
          return new Vector3(d.x, 1, d.z);
        },
        state: () => ({
          going: going !== null,
          ajar: [...doors.portals.values()].map((p) => p.swing),
          quality,
          tris: gl.info.render.triangles,
          calls: gl.info.render.calls,
          ready,
          kept: mantel.kept,
          dark: night.dark,
          held: { ...gl.info.memory, programs: gl.info.programs?.length },
        }),
        camera,
      },
    });
  } else {
    // The card gets its programs ready while the page can still answer.
    // If it never says that it has, start anyway.
    await Promise.race([
      Promise.allSettled(compiled),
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
      const hello = lost
        ? 'There’s no door by that name. There are these, though.'
        : lastDoor
          ? null
          : greeting(progress.load().visits, occasion, season);
      const how = touchy
        ? 'Roll him through a door to play. Drag to steer him, tap him to hop.'
        : 'Roll him through a door to play. Arrow keys or WASD, and Space to hop.';
      say(hello ?? how, hello === null ? 7 : undefined);
      // Still looking? Fair enough. But perhaps nobody has said that he moves.
      window.setTimeout(() => {
        if (!moved && !going && !hands.goal) say(how, 7);
      }, 24_000);
    },
    shot.opening < 1 ? 4000 : 1300
  );
}

const onRug = (o: { x: number; z: number }): boolean =>
  Math.abs(o.x) < 2.5 && Math.abs(o.z + 1.05) < 1.05;

/** Seconds of doing nothing by the fire before it counts as something. */
const REST = 20;
const tmpM = new Matrix4();
