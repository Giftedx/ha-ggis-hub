# How it works

```text
game registry -> floor plan -> physics -> page -> three.js
```

The physics decide and the drawing shows. The [README](../README.md#how-it-works) has the map of the
files; this is what they promise each other.

## Rules and drawing

`src/games/registry.ts` lists the games. `src/bothy/plan.ts` makes a door for each, and the walls and
solid things. `src/bothy/sim.ts` moves the haggis and whatever he can bump. `src/main.ts` runs the
page: it feeds input in, steps the physics, and hands what happened to the files that draw and play.

`plan.ts`, `sim.ts`, `steer.ts`, `view.ts`, `dog.ts` and `bursts.ts` decide things. They do not import three.js,
read a clock or use random numbers, so the same pushes always end in the same room, and Node can test
them. The rest of `src/bothy/` decides nothing. Lose the drawing and the words and links remain.

## Doors

In the registry a game is `playable`, `coming-soon` or `disabled`. Only a playable game has an open
door. To shut one:

```ts
status: 'coming-soon',
launch: { kind: 'none' },
```

The floor plan, the drawing, the buttons at the foot of the page and what search engines are told all
follow. The last two are put into `index.html` when it is built, by `src/app/front.ts`, so they are
there before any script runs.

A new game also needs a place on the wall in `plan.ts`, a place behind its door, a picture of that
place for its button (`node scripts/shots.mjs docs look` takes them into `src/doors/`), an entry in
`scripts/game-mounts.mjs`, and rules in `public/_headers`. Tests ask for the last two.

A door opens on any screen. A game that wants a phone held sideways, or a wider window, says so itself.

On `ha.ggis.xyz`, on the project's `pages.dev` addresses and on localhost, a door goes to the game at
its path. Anywhere else there is no game beside the page, so it shows a card with a link to the live
site. While he is on his way to a door, the page fetches that game's page early, unless the visitor's
browser is saving data.

## Saves

| Key                 | Holds                                                                                                                       | Schema |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------ |
| `ggis_hub_settings` | music on or off and which tune, sounds on or off                                                                            | 2      |
| `ggis_hub_save`     | visits, knocks on a shut door, times through each door                                                                      | 1      |
| `ggis_hub_book`     | what has been done and on what day, how much of that has been read, the best stone, the last year each of the days was kept | 1      |

All three are in `localStorage`, in one envelope from `src/app/versioned-record.ts`: the schema, the
content and an FNV-1a checksum. The checksum finds damage; it is not a signature. A record that is
damaged or unreadable gives the defaults and is written over. One from a later version of the site
gives the defaults too, but is left alone, so that going back a version loses nothing. If storage is
blocked or full, everything works until the page is shut. Schemas 0 and 1 of the settings still load. To change a shape: raise the schema, add a
migration, keep the old bytes in a test ([ADR-0007](decisions/0007-hub-settings-persistence.md),
[ADR-0008](decisions/0008-hub-progress-save.md), [ADR-0011](decisions/0011-bothy-book.md)).
Only `src/attic.ts` opens the storage.

Three notes last only as long as the tab, in `sessionStorage`: `ggis_hub_last_door`, so he comes back
in by the door he left through; `ggis_hub_room`, where the neeps and the stone were lying; and
`ggis_hub_pace`, how fine a picture this machine kept up with. None is trusted: a neep that could not
have been where the note says goes back where it started.

The games keep their own saves on the same domain, so the browser would let the hub at them. It must
not touch them. Wild Haggis has used `brae.*`, and Wild Haggis Survivors `whs_save`, `whs_meta_save` and
`whs_game_settings`. Those belong to the site and not to a path, so the older game kept them when it moved
from `/wild/` to `/wild-survivors/`.

## When the drawing fails

- **No WebGL, or something throws.** The page shows a still of the room, and the doors are plain links.
- **The graphics card is taken away** (a laptop wakes, a phone runs short). The picture comes back by
  itself when the card does. If that takes more than four seconds, the still is shown until then.
- **A game does not answer.** After eight seconds beyond its door there is a card, with a way to try again
  and a way back.

## Looking inside

| Add to the address     | To                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `?q=0`, `?q=1`, `?q=2` | Fix the quality: least, middle, best                                                  |
| `?still`               | Stop the clock, and get `window.bothy` to step it, go through doors and read the room |
| `?still=opening`       | The same, from the opening shot                                                       |
| `?on=burns`            | Dress the room for a day: `andrew`, `yule`, `hogmanay` or `burns`                     |
| `?season=winter`       | See the glen in `winter`, `spring`, `summer` or `autumn`                              |

The gates and `scripts/shots.mjs` use `?still`, where it is summer unless another season is asked for. The page leaves a performance mark, `hubFirstFrame`,
when the bothy is first drawn. There are no analytics and no error reports: nothing a visitor does is
sent anywhere, and nobody finds out that it broke unless they say so.

## The part of three.js that is left out

three.js cannot be tree-shaken far, because its renderer imports all of itself. `scripts/lean-three.ts`
builds the page from three's own source and swaps what is never run here (headsets, reflections, the
shaders of unused materials) for nothing. That is 21 KB less to download. If the page starts to use
one of those, take it off the list there. If an upgrade moves a file, the build stops and names it.

## Security

There are no accounts, no server code and no visitor data beyond the saves above. What can go wrong is
a bad dependency, a lost header, a leaked secret, or one game harming another.

- **Headers.** `public/_headers` sets a content policy that allows only this site, and turns off
  framing, plugins, forms and the device features no game needs. Two allowances are deliberate:
  `'wasm-unsafe-eval'`, for Roll 'n' Haggis, whose rules are WebAssembly; and `'unsafe-inline'` for
  styles only. `scripts/deploy-config.test.ts` holds the file to this and `pnpm run production:check`
  asks the live site.
- **Nothing from elsewhere.** No scripts, fonts, pictures or requests from other sites.
- **One origin.** The games share the hub's origin, so a hole in one is a hole in all. They go live
  only from repositories we own, built by us.
- **No source maps, and no secrets.** The build check fails on a map. `haggis-eval supply-chain` looks
  through the git history for secrets, and through the lockfiles for known holes.
- **`/__version` is public.** It names commits, branches and changed files. Not the paths on the
  machine that built it.

To report a hole, see [SECURITY.md](../SECURITY.md).
