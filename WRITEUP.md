# ha.ggis Hub: how it is made

**Live:** <https://ha.ggis.xyz/>

The address is the joke: ha + ggis. The site is a bothy with a haggis in it, and a door for each
game. This page is about what is underneath.

## A room with no files in it

The browser downloads about 201 KB of script, 75 KB of fonts and 4 KB of styles, and three small
pictures for the signboards. There are no models and no textures. The stones are laid one by one by a function that knows not
to stack joints. The tartan, the plates, the signs over the doors, the word stitched on the haggis
and the game on the bedroom computer are all drawn by code as the page opens. So are the sounds. That is
why the glen can have four seasons: each is a dozen colours and a height for the snow.

Most of that script is three.js, although the build leaves out what is never used here: headsets,
reflections, the shaders of a dozen materials. The room, three other worlds, the physics and the page
fit in what is left.

## Doors that go somewhere

Each doorway shows a separate scene, drawn first from where the camera would be if the doorway were
a hole into it. The view shifts properly as you move, and light from the far side falls on the near
floor. Going through does not cut: the camera passes the frame and the far scene becomes the scene.

Those places copy the title screens of the games. The Chef on the summit is the Chef who will chase
you a second later.

## A haggis that rolls like a haggis

He is an egg on his side, and heavy at the bottom. He can only roll about his long side, so the
physics turn him before they move him, and rock him upright when he stops. It is about 450 lines
with no library, no clock and no random numbers. The same input always ends in the same room, and
a test holds it to that.

## Words first

The name, as big as the screen allows, and a signboard for each game are on the page in about a tenth
of a second, before any script has run. The room is then built behind them in pieces with a pause
between, so the page is never deaf. When it is lit the name moves up to its corner. If the graphics are missing or anything fails, the links
are still there, and they always were real links.

## Checks that open the page

- One gate plays it: keys, taps, every door, a phone, music, saves, no WebGL.
- One checks the accessibility rules this page could break.
- One compares it with pictures a person has approved.
- One goes through every door over and over and counts what is left on the graphics card.
- One weighs it.

All of them run under the content policy the site ships with, and draw in software so the answer does
not depend on the machine. They cannot say how fast it runs on your phone.

## Saves that outlive a rewrite

Settings and visit history are two small records in the visitor's own browser, in one shared envelope:
a version, the content and an FNV-1a checksum. A damaged record falls back to defaults. The tests pin
the exact bytes that older versions wrote. This hub shares almost no code with the first one, and reads
its records unchanged.

## One command for all of it

`tools/haggis-eval` is a small Go program, standard library only, that runs every check and writes one
FNV-signed, tamper-evident report. It is a checksum, not a cryptographic signature. It uses its own FNV-1a,
tested against the same published values as the TypeScript one that guards the saves.

## Licence

[MIT](LICENSE). Take any of it that helps. Brand and artwork: © Michael McMillan 2026. The games are
separate projects.
