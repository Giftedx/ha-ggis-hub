# The project

ha.ggis Hub is the front door to a family of games about haggis. It is one room, and it should be
worth visiting for itself: funny, warm, quick to open, and finished.

It is not a game engine, a framework for the games, or a place for accounts, scores and adverts.

## The hub and its games

Each game is a separate repository with its own code, art, tests and releases. A deploy copies their
builds in beside the hub. The hub knows four things about a game: its id, its title, whether it can
be played, and where it is. That is `src/games/registry.ts`.

The hub never reads or writes a game's storage, and it does not make a game look like the hub. What
they share is the joke, the Highlands and the voice ([haggis canon](haggis-canon.md)).

## Rules

- **Dawn.** The room is a Highland bothy at first light: warm, homely, never grim
  ([ADR-0006](decisions/0006-hub-visual-direction-highland-dawn-bothy.md)).
- **The way in is always a link.** Everything in the room can also be reached by a plain link, with a
  keyboard, with a screen reader, without WebGL and without JavaScript.
- **Saves outlive us.** `ggis_hub_settings`, `ggis_hub_save` and `ggis_hub_book` are in visitors' browsers. They change
  shape only with a migration and a test that holds the old bytes.
- **Gates are not weakened to pass.** Fix the page, or say in the same change why the limit was wrong.
- **A checksum is not a signature.** Saves and reports carry an FNV-1a checksum with no key. It finds
  damage. It does not prove who wrote them.
- **Never say a check passed unless you ran it.** If you could not run it, say that.
- **Documents say what is true now.** Plans are called plans. A finished plan is deleted.
- **The bar.** Whatever is in the room is finished, or it is not in the room.

## Dependencies

The page has two kinds: three.js, and two typefaces. Write it by hand if that is a reasonable amount
of code to own. If not, the pull request that adds a package says:

- its name and exact version, and what it is for;
- why not by hand, and what else was looked at;
- what it adds to the page, in bytes, measured;
- its licence, who looks after it, and when it was last released;
- any known vulnerabilities, install scripts, or requests to other sites;
- how to take it out again.

MIT, Apache-2.0, BSD, ISC and Zlib licences are fine for code, and the SIL Open Font License for
fonts. Ask first about MPL, LGPL, GPL, AGPL, or a licence you cannot identify. The lockfile is
committed, and CI installs from it exactly.

pnpm itself is pinned by version and hash in `package.json`, and fetches that version of itself. In
`pnpm-workspace.yaml` it is told to wait two days before it takes a new release of anything, to stop if a
package is no longer published with the proof of origin it used to have, and to let nothing run while it
is installed. The two scanners in CI are built from source, which Go checks against its public
checksums. `pnpm audit` says nothing about pnpm: check it by hand when it is raised.

## Decisions

Write an [ADR](decisions/README.md) for a change to how the page is drawn or built, where it is
deployed, its public addresses, the shape of a save, or what the gates demand. Anything smaller goes
in the pull request.
