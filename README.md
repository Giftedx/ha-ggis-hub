<div align="center">

<img src="./docs/images/room.jpg" alt="A stone bothy at dawn with a fire lit. A round brown haggis in a blue paper partyhat sits on the flagstones. Three doors stand open: snow behind one, a purple moor behind the next, a bedroom behind the last." width="100%" />

# ha&middot;ggis Hub

**A Highland bothy with a game behind every door.** Roll the haggis to a door and go through it.
_ha + ggis = haggis. Say it without the dot._

🎮 **Live at [ha.ggis.xyz](https://ha.ggis.xyz)**

</div>

The hub is one 3D room at dawn. You roll a haggis about it: he is an egg on his side, so he swings round before he goes anywhere, and rocks upright when you let go. The neeps and the curling stone can be bumped, the coo in the window watches, and the fire will take a neep. Tattie, the wee white dog by the fire, will be along once you start making a noise. There is a bothy book on the stool, with clues to what there is to do here, and it keeps what you have done and will paint you a postcard of it.

Behind each open door is a real place from that door's game, not a picture of one. Go through and you are there, and then you are in the game.

<table>
  <tr>
    <td width="33%"><img src="./docs/images/behind-roll.jpg" alt="The haggis on a snowy summit, with an angry chef and his net behind him" /></td>
    <td width="33%"><img src="./docs/images/behind-wild.jpg" alt="The haggis on a purple moor at dusk, below a hill with a burning cairn" /></td>
    <td width="33%"><img src="./docs/images/behind-five.jpg" alt="A bedroom desk in 2004, with an online game on a beige computer" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Roll 'n' Haggis</sub></td>
    <td align="center"><sub>Wild Haggis</sub></td>
    <td align="center"><sub>Just Five More Minutes</sub></td>
  </tr>
</table>

The glen out of the window keeps the seasons, and it is always dawn, except at Hogmanay:

<img src="./docs/images/night.jpg" alt="The same room at night in winter, lit by the fire and a string of coloured lights. Green northern lights and fireworks are over the snowy glen." width="100%" />

You do not have to play to get in. Every door also has a signboard at the bottom of the page, with a look through it and a line on what the game is. They are plain links: they are there before the room is, and they work with a keyboard, with a screen reader, without WebGL and without JavaScript.

## How it works

The whole room is made in code when the page opens: no models and no textures are downloaded.

| Where | What |
|---|---|
| `src/main.ts` | Starting up, and one frame after another |
| `src/answers.ts` | What is heard, seen, said and written down for each thing that happens |
| `src/postcard.ts` | The postcard: the room as it is now, the day and the stamps |
| `src/book.ts`, `src/app/book.ts` | The bothy book: its pages, and what there is to do and what has been done |
| `src/attic.ts` | What is kept in the browser |
| `src/page.ts` | The page round the picture: what the bothy says, the card behind a door, fetching a game ahead of him |
| `src/app/front.ts` | The signboards, and the facts for search engines, put into `index.html` when it is built |
| `src/hands.ts`, `src/tunes.ts` | Keys, taps, pointers and pads; and the music |
| `src/app/ways.ts` | Where a door goes: a path here, a link home from anywhere else |
| `src/bothy/plan.ts` | The floor plan: walls, solid things and doors, made from the game registry |
| `src/bothy/sim.ts` | The physics: one haggis, some neeps, a curling stone. No drawing, no clock, no random numbers |
| `src/bothy/steer.ts` | Which way he is asked to go, by keys or by a tap |
| `src/bothy/dog.ts` | What Tattie does. `tattie.ts` draws her |
| `src/bothy/view.ts` | Where the room is seen from, for a screen of any shape, and the opening |
| `src/bothy/shot.ts`, `light.ts` | The camera that goes there, and the sun and lanterns |
| `src/bothy/room.ts`, `roof.ts`, `outside.ts`, `fire.ts`, `coo.ts`, `haggis.ts`, `wireless.ts`, `ledger.ts` | The set and the cast |
| `src/bothy/props.ts` | The neeps, the curling stone, and the dark under whatever stands on a floor |
| `src/bothy/stir.ts` | What answers when something is bumped: lanterns, plates, dust |
| `src/bothy/keepsakes.ts`, `festive.ts`, `night.ts`, `bursts.ts` | What he brings home from each game, what is hung up on a few days of the year, and the night with the Merry Dancers |
| `src/bothy/audio.ts` | Every sound but the music, made as it is needed |
| `src/bothy/post.ts` | The lens: glow, sunbeams and colour |
| `src/bothy/doors.ts` | Draws the place behind each door through the doorway |
| `src/bothy/summit.ts`, `moor.ts`, `bedroom.ts` | The three places |
| `src/games/registry.ts` | The list of games. Change it to open, shut or add a door |
| `src/app/` | Settings and visit history, kept in the visitor's own browser. `almanac.ts` knows which day is which, and `pace.ts` finds how fine a picture this machine can keep up with |

Drawing uses [three.js](https://threejs.org/), less the parts this page never runs (`scripts/lean-three.ts`). The reasons, and what was given up, are in [ADR-0010](docs/decisions/0010-3d-bothy.md). How it should look and sound is in [DESIGN.md](DESIGN.md).

The games are separate repositories. A deploy copies their builds in at `/wild/`, `/just-five-more-minutes/` and `/roll/`, and the older Wild Haggis Survivors at `/wild-survivors/`, which has no door: the new game links to it.

## Run it

You need Node 22 or later and pnpm 10.

```bash
pnpm install --frozen-lockfile
pnpm exec vite
```

For a production build and a look at it:

```bash
pnpm build
pnpm exec vite preview
```

That is the bothy alone; its doors lead nowhere until the games are copied in. `pnpm run build:all` builds and copies them, and needs a checkout of each game beside this one. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Check it

```bash
pnpm verify
```

Documents, types, lint, formatting, unit tests, build. About ten seconds.

```bash
pnpm gates
```

Opens the built page and plays it: every door, keys and touch, the phone warning, saves, no WebGL; accessibility; pictures against [`tests/golden/`](tests/golden/); memory after many trips through the doors; weight and time to first picture. About two minutes without a graphics card.

```bash
pnpm run coverage
```

```bash
pnpm run production:check
```

The last one asks the live site if it is all there. [`tools/haggis-eval`](tools/haggis-eval/README.md) runs every check, with Firefox, WebKit and the security scans, and writes an FNV-signed, tamper-evident JSON report. FNV is a checksum, not a cryptographic signature.

After changing how something looks, run `pnpm run visual:capture`, look at the pictures it made, and commit them. `pnpm run stills docs` retakes the pictures on this page and the share card.

## Documents

Start with the [index](docs/README.md). The short list:

1. [The project and its rules](docs/project.md)
2. [How it works](docs/architecture.md)
3. [ADR-0010: the hub is a 3D bothy](docs/decisions/0010-3d-bothy.md)
4. [Design](DESIGN.md)
5. [Testing](docs/testing.md)

Agents start at [AGENTS.md](AGENTS.md), people at [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

Code: [MIT](LICENSE).
