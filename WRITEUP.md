# ha.ggis Hub: how it is made

**Live:** <https://ha.ggis.xyz/>

The address is the joke: ha + ggis. The site is a bothy with a haggis in it, and a door for each
game. This page is about what is underneath.

## A room with no files in it

The browser downloads about 193 KB of script, 75 KB of fonts and 2 KB of styles. There are no
models, no textures and no pictures. The stones are laid one by one by a function that knows not
to stack joints. The tartan, the plates, the signs over the doors, the word stitched on the haggis
and the game on the bedroom computer are all drawn by code as the page opens. So are the sounds.

Most of that script is three.js. The room, three other worlds, the physics and the page fit in what
is left.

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

The name and the links are on the page in a tenth of a second. The room is then built in pieces with
a pause between, so the page is never deaf. If the graphics are missing or anything fails, the links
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

## What is left of the first hub

The first hub was a painted room on a 2D canvas, run by a small Rust simulation compiled to WebAssembly.
The page no longer uses it, but the crates are here and tested:

- `hub-core`: a deterministic simulation with replay logs, property-tested
- `c/fnv1a.c`: the same FNV-1a in C, behind the one place in the workspace where `unsafe` is allowed
- `asm/xoshiro128_starstar.wat`: a random number generator written by hand in WebAssembly Text
- `tools/haggis-eval`: a Go program, standard library only, that runs every check and writes one
  FNV-signed, tamper-evident report. It is a checksum, not a cryptographic signature

The Rust, C and Go hashes are tested against each other or the same published vectors, and so is the
TypeScript one that guards the saves. The generator is compared with the Rust one over 100,000 cases.

## Licence

[MIT](LICENSE). Take any of it that helps. Brand and artwork: © Michael McMillan 2026. The games are
separate projects.
