# Runtime Boundaries

Status: current
Scope: what happens from opening the page to leaving through a door
Related: [Architecture overview](overview.md), [Data and save boundaries](data-and-save-boundaries.md)

## Opening

1. The HTML has the name and a link to each game. They work before any script runs.
2. The script loads the fonts, lets the browser paint, then builds the room in pieces with a
   pause between them, so the page can answer a tap while it works.
3. The first frame is drawn. The places behind the doors are prepared in the background after
   that, so that going through a door does not stutter.

If WebGL is missing or building fails, the page drops the canvas, says so, and leaves the
links.

## Each frame

1. Read the keys, or the last place tapped, as one wish: a direction and whether to hop.
2. Move the physics on by the time that has passed, in small fixed steps, and never by more
   than a few of them. A tab that was hidden does not catch up.
3. Put everything where the physics say.
4. Draw the place behind each open door that can be seen, then the room with those in its
   doorways.

If frames are slow for a while, the page draws fewer pixels, then drops to simpler effects.

## Going through a door

- A door opens on `route` games from the registry. A game with no route has a shut door that
  answers a knock.
- On ha.ggis.xyz, going through ends in the game. Anywhere else, such as a preview, it ends on
  a card that links to the live game, or says that the game is not live yet.
- A game marked `needsDesk` asks first on a phone or a narrow window. The visitor may go
  anyway.
- Coming back with the browser's Back button puts the haggis outside the door he left by.

## Games

Each game is its own repository, page and storage. The hub links to it and never reads or
writes its data. Each game links back to `/`.
