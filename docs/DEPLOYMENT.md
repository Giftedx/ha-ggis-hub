# Deployment

The site is static files on Cloudflare Pages. There is no server and no database.

**The 3D bothy is not live yet.** It and all its games are ready. What is live is the first hub, with
Wild Haggis Survivors at `/wild/` and the older Just Five More Minutes. Delete this paragraph when that
changes.

| Address | What |
|---|---|
| `https://ha.ggis.xyz/` | The hub |
| `/wild/`, `/just-five-more-minutes/`, `/roll/` | The games, in the same deployment |
| `/wild-survivors/` | The older Wild Haggis Survivors, in the same deployment. It has no door |
| `/osrs-survivors/`, `/osrs-survivors-classic/` | Not from here: a Cloudflare Worker, `osrs-survivors`, answers these before Pages is asked |
| `/__version` | Which commits it was built from |
| `https://ggis.xyz/*` | Redirects to the same path on `ha.ggis.xyz` |

The games are in the same deployment because a custom domain belongs to one Pages project as a whole:
a path under it cannot come from another Pages project ([ADR-0003](decisions/0003-whs-integration-strategy.md)).

## Build

You need Node 22.18 or later, pnpm, and a checkout of each game, with its dependencies installed. The
new Wild Haggis is in `brae/` of its checkout, with dependencies of its own, so run `npm ci` there and at the
top. Roll 'n' Haggis also needs Rust with the `wasm32-unknown-unknown` target.

| Game | Looked for in | Or say where with |
|---|---|---|
| Wild Haggis, and Wild Haggis Survivors | `../wild-haggis-survivors` | `WILD_HAGGIS_SURVIVORS_DIR` |
| Just Five More Minutes | `../../experiments/just-five-more-minutes` | `JUST_FIVE_MORE_MINUTES_DIR` |
| Roll 'n' Haggis | `../roll-n-haggis` | `ROLL_N_HAGGIS_DIR` |

```bash
pnpm install --frozen-lockfile
pnpm run build:all
```

That builds the hub and each game, copies the games into `dist/`, writes `dist/__version`, and fails
if a door would open on nothing or a game was built for another address. The list it works from is
`scripts/game-mounts.mjs`. Each game has to be on a commit you want live.

Roll 'n' Haggis has a script of its own, `build-sim.sh`, that reads `target/` in its checkout. If your cargo
config sets another `target-dir`, cargo writes there instead, and the script stops or copies an old build.
Name the folder for that run. The path starts at the top of the game's checkout:

```bash
CARGO_TARGET_DIR=target pnpm run build:all
```

The two wild haggis games go live together. The new one sends the runs people shared (`/wild/?run=…`), and
anybody whose browser has no WebGL, to `/wild-survivors/`. It also has to have its own `/wild/sw.js`: the
older game left a worker at that address which would go on opening the older game for ever.

## Deploy

Run `pnpm verify` and `pnpm gates` first. Commit first too, or `/__version` will say `"dirty": true`.
`pnpm gates` builds the hub alone and empties `dist/`, so run `build:all` after it, not before.

```bash
pnpm dlx wrangler@4.177.0 login   # The first time.
pnpm run build:all
pnpm dlx wrangler@4.177.0 pages deploy dist --project-name=ha-ggis-hub --branch=main
```

To go live before a game is ready, shut its door:
[architecture.md](architecture.md#doors) says how. `build:all` still wants a checkout of it.

### The dashboard cannot do this

Pages can also build from this repository. It has no checkout of the games there, so it can only build
the hub alone, which is right for a preview and wrong for production: every door would lead back to the
bothy.

| Setting | Value |
|---|---|
| Project | `ha-ggis-hub` |
| Production branch | `main` |
| Build command | `pnpm install --frozen-lockfile && pnpm run build` |
| Output folder | `dist` |
| Node | 22 |

If Pages is set to deploy `main` by itself, a merge puts the hub live without its games. Check that
setting before merging, and run `pnpm run production:check` after.

## Verify

```bash
pnpm run production:check
curl -fsS https://ha.ggis.xyz/__version
curl -I "https://ggis.xyz/test/path?x=1"
```

The first asks for every page, header and script, the redirect and `/__version`, and lists what is
wrong. The second shows `hub.git.commit`, and `source.commit` for each game. The third should be a 301
to the same path and query on `ha.ggis.xyz`. Then open the site and go through each door.

## Roll back

Saves need nothing: they have the same shape in the first hub and in this one.

1. In the Cloudflare dashboard open **Workers & Pages**, `ha-ggis-hub`, **Deployments**.
2. Find the last good production deployment.
3. Open its three-dot menu, choose **Rollback to this deployment**, and confirm.
4. [Verify](#verify).

It brings back the hub and the games together, as they were. Previews cannot be rolled back to, and
Cloudflare deletes deployments older than 30 days except the latest 100.

### If the good one is gone

Build it again, games and all, and deploy that. Check out a good commit here and in each game; the
`/__version` of the time names them.

```bash
git checkout <good commit>
pnpm install --frozen-lockfile
pnpm run build:all
node scripts/verify-dist.mjs --with-games
pnpm dlx wrangler@4.177.0 pages deploy dist --project-name=ha-ggis-hub --branch=main
```

`build:all` ends with that check, but run it again if you touched `dist/`. Do not deploy
`pnpm run build` or `build:verified`: neither has the games in it.

## Headers and paths

`public/_headers` and `public/_redirects` are copied into `dist/` as they are, and
`scripts/deploy-config.test.ts` holds them to what the site needs. A game's own copies are left out:
only the ones at the top count. When two rules in `_headers` match a path and set the same header,
Pages joins the values, so give a path one `Cache-Control` only.

An address with nothing behind it gets `404.html`, which the build makes from `index.html`: the visitor
sees the bothy and is told there is no door by that name. Do not go back to a catch-all in `_redirects`.
It answered 200 to everything, so that a script from the last deploy came back as a web page, and
`/assets/*` had the browser keep it for a year. `/og.png` and `/favicon-192.png` are names from the first
hub that shared links still ask for.

To see what Pages will do with a build before it is live:

```bash
pnpm dlx wrangler@4.177.0 pages dev dist
```

## Domain

`ggis.xyz` is on Cloudflare's nameservers (`heather` and `houston`).

| Type | Name | Content | Proxied |
|---|---|---|---|
| CNAME | `ha` | `ha-ggis-hub.pages.dev` | Yes |
| A | `@` | `192.0.2.0` | Yes |

The A record points nowhere on purpose. It only has to be there, and proxied, so that Cloudflare gets
the request and can redirect it. Add a custom domain through the Pages project, not by writing the
CNAME alone, or the address can fail.

The redirect is a rule in Cloudflare, not in this repository:

| Field | Value |
|---|---|
| Ruleset | `eee0deacc18e4a599b6ee51c63242595` |
| Rule | `ggis_apex_to_ha_ggis` |
| When | `http.host eq "ggis.xyz"` |
| To | `concat("https://ha.ggis.xyz", http.request.uri.path)` |
| Status | 301, keeping the query |
