# Design

Status: canonical design system
Scope: how the bothy looks, moves, sounds and speaks
Related: [ADR-0006](docs/decisions/0006-hub-visual-direction-highland-dawn-bothy.md) (the mood), [ADR-0010](docs/decisions/0010-3d-bothy.md) (how it is drawn), [Haggis canon](docs/haggis-canon.md)

## The idea

A stone bothy at first light, with a fire lit and doors that open onto other places. It
should look like a model someone made by hand and lit well: chunky shapes, soft edges,
real light. It is a room, not a menu. Nothing floats, nothing glows without a reason, and
anything that looks solid is solid.

He leaves from here and comes home to here, and the room remembers. Whatever is added should be
something he could come home to.

## Light

Light does most of the work.

- The sun is low and behind the back window. It throws the long shadows across the floor.
- The viaduct frames the loch below the sun. Its arches stay open to the water.
- The fire and the lanterns are warm and close. The far corners are allowed to go dark.
- Behind the audience it is still night: over the cut edge of the thatch there are stars.
- Each open door spills its own colour onto the floor in front of it: cold blue from the
  snow, purple from the moor, amber from the bedroom. That is how you can tell from across
  the room which are open.
- As a door swings open, its pool of light reaches further across the flags. A shut door is dark.

## Colour

The page around the room uses few colours, set in `src/style.css`:

| Name  | Value     | Use                                                    |
| ----- | --------- | ------------------------------------------------------ |
| ink   | `#fff1d6` | Words                                                  |
| dim   | `#e6cdb0` | Quieter words                                          |
| night | `#13090f` | Behind everything                                      |
| ember | `#ffb454` | Focus rings, switches that are on, the dot in the name |
| oak   | `#4d251b` | The signboards                                         |

Each door's own paint goes round the picture on its signboard: ice blue, heather purple, and the
cream gloss of a bedroom door. The wooden signs above the arches use the same paint along their
edges and the same short names as the boards below.

In the room, every surface varies a little from stone to stone and plank to plank. No large
area is one flat colour. Colours live beside the shapes they belong to, in `src/bothy/`.

## Close up

- A small steam train with lit carriages crosses the viaduct beyond the hearth.
- A leaded fanlight sits above the tie beam. Its glass rays leave the view of the train and loch open.
- The partyhat is a strip of vivid blue cracker paper with a straight lower edge, an open top and six broad zigzag points. The folds catch the light. Keep the reverse dark blue and the paper free of trim and jewels.
- Brass petals catch the light above the hearth. Rows of diamonds trim the red tartan rug.
- Each dresser door has a sunburst in pale wood. Brass rings hang from the drawers and a gold line runs round the rim of each blue and white plate.

- Wood has grain that runs along the plank, and rings on a cut end. Stone has lumps and pits. Both
  are worked out in the shader (`matter` in `src/bothy/kit.ts`) and fade out with distance, so
  that nothing shimmers from across the room.
- Cut things have edges. Stones are worn, so light goes round theirs. Things made on a wheel or a lathe are round: pots, plates, logs, wheels.
- Whatever stands on a floor darkens it where they meet. Without that, it floats.

## Type

- **Young Serif** for the name and the signs over the doors.
- **Alegreya Sans** for everything else.

Both are served from this site. What the bothy says is 17 px or more. Signboards have 18 px names and
14.5 px lines, or 14 to 17 px and no line on a phone. On a big screen all of it is a quarter bigger.

## The name, and the signboards

- The page opens on the name, across the middle, and one line under it. It needs no script, so there is
  never a blank page or a loading bar. When the room behind it is lit, the name moves to its corner.
- There is a signboard at the foot of the page for each door: the wood of the signs on the wall, iron
  nails, and an arched look through the door let into the end of it. It says what the game is. On a
  phone, where the doors themselves are out of the picture, the arch stands on the board instead.
- A board lifts, and its arch lights up, when he is near its door or when it is pointed at.
- `node scripts/shots.mjs docs look` retakes the pictures from the places themselves.

## The haggis

He is a pudding: a brown egg of coarse woven patches with yellow tied ends, "Haggis." stitched in
pale wool on his front, a seam up his back and a blue paper partyhat. The stitches stand up from the
cloth. No legs and no face. All of his character is in how he moves.

- He can only roll about his long side, so he turns before he goes.
- He is heavy at the bottom. Let go and he rocks, then settles with his name facing you.
- He hops. He is not graceful about it.
- Left alone he gets restless about every 17 seconds, and rocks once. He does not wander off.

## Tattie

A small white terrier, mostly hair, with a red collar. Haggis, neeps and Tattie. She has all the face
that he has not, so she is how the room shows it has noticed him.

- She sleeps on the end of the rug. A loud enough bump wakes her, or him going past, or a clap.
- Awake, she keeps him company: she trots after him, sits down on whichever side has space, and has a
  sniff at him if he stays put. He does smell of dinner. Bored, she goes back to bed.
- A neep on the move is hers. She shoves it with her nose until it is no fun any more.
- She gets out of his way. He never has to go round her.
- She sits by a door he has gone through, and is still there when he comes back.
- She says little: a bark when she is clapped, when he comes back, when a neep goes past or when she
  has to jump.

## Behind the doors

Each place is a stand-in for that game's own title screen, so walking through feels like
arriving. When a game changes its look, change the place to match. It must be drawn well
enough to be gone into, and it must not be a picture on a card.

In the bedroom he rolls to the right of the computer. The camera passes over his left shoulder
and settles on Mudwick, leaving the blue partyhat clear of the screen.

| Door                   | Place                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------- |
| Roll 'n' Haggis        | A summit in fresh snow, with the Chef and his net                                     |
| Wild Haggis            | A moor at dusk: a domed hill, a burning cairn, a wild haggis watching the door before setting off clockwise as you approach |
| Just Five More Minutes | A bedroom at sunset in October 2004, with Mudwick’s campfire, firs, roof and round map on a beige computer                |

## Coming back

- The first time he comes home from a game there is something from it in his pocket. It drops onto
  the mantel and stays: a snow globe with the Chef in it, a clockwork wild haggis that goes round
  clockwise, a small beige computer with Mudwick on it. A bump against the hearth shakes the snow.
- When all three are there, the coo gets a matching blue paper partyhat.
- The room is as he left it: the neeps and the stone lie where they stopped. Somebody tidies up once the
  tab is shut.
- What he does is written in [the bothy book](#the-bothy-book).
- Somebody who has been before is greeted. Somebody new is told that the doors
  are for going through, and how to roll him; and told again if nothing has moved after half a minute.

## The bothy book

Every bothy has one: whoever has been writes down what they did. It is open on the stool by the fire,
and has a button at the top of the page and the key B.

- It has a line for every open door, then nine things to do in the room. Until something is done there
  is a clue, in pencil. The clue says where to look and not what to do.
- Doing it writes it in, with a stamp and the day. A slip of paper in the corner says so, a page of
  the book turns, and its button is lit until it has been read.
- Below that: times here, times through a door, the best stone, and the days he was here for.
- When every line is written in he keeps a taller eight-point blue paper partyhat, and [night falls](#night) for him. The
  book has a button after that to bring it on again.
- It looks like a book: cream pages, oxblood boards, a gutter down the middle. One page on a phone.
- It says that it is kept in the browser and nowhere else, and it can be emptied, if asked twice.
- It makes a postcard: the room as it is that minute, "Frae the bothy", the day, and a stamp for each line
  written in. It is a picture they can send or keep. Nothing is sent unless they send it.
- The room stands still while it is read.

## Seasons

The glen out of the window keeps the time of year, by the visitor's own calendar and as it is in
Scotland (`LOOKS` in `src/bothy/outside.ts`). The sun, the sky and the light in the room do not change
with it. `?season=winter`, `spring`, `summer` or `autumn` shows one early.

| Months                | Out of the window                                        |
| --------------------- | -------------------------------------------------------- |
| December to February  | Snow down to the loch, and a little falling              |
| March to May          | Gorse, larches in new green, snow left on the tops       |
| June to August        | Heather. The share card and the still are of this one    |
| September to November | Bracken the colour of the coo, and the larches gone gold |

## Days

A few days are kept, by the visitor's own calendar (`src/app/almanac.ts`). It is one thing hung from
the big beam and a line to go with it. The light changes only at Hogmanay. `?on=andrew`, `yule`,
`hogmanay` or `burns` shows a day early.

| Days                     | What                                                                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| 30 November              | Saltires                                                                                                                          |
| 18 December to 5 January | A string of coloured lights that come and go slowly. On the summit the Chef has a red hat on, and there is a tree, as in his game |
| 31 December to 2 January | The lights, and it is [night](#night) all day                                                                                     |
| 25 January               | Saltires and tartan by turns                                                                                                      |

## Night

It is always dawn here, except at the bells and for whoever fills the book. Keep it that rare.

- The sun goes back down behind the hills in six seconds. The Merry Dancers come out over the glen and lie
  in the loch, the lanterns come up, and what light is left is the moon's.
- Fireworks go up over the hill, and each lights the room in its own colour. That light swells and dies away
  and never comes more than three times in a second (`src/bothy/bursts.test.ts`).
- For a full book it lasts a minute, and then the sun comes up. At Hogmanay it stays.
- With reduced motion it still gets dark, but there are no fireworks.

## Movement

- The first time in, the picture starts on the sunrise and draws back over four seconds while the
  doors open one after another. A phone is too narrow to see them, so there it goes past each door
  first, and takes seven. Touching anything hurries it. It is not shown with reduced motion,
  or to someone coming back from a game.
- The camera follows him a little, and never lets him out of the picture, whatever the shape of the
  screen (`src/bothy/view.ts`). It goes through a door in about three seconds, or one if
  they tap again. A second click on a signboard goes straight to the game.
- With reduced motion set, the camera stays where it is and a door fades to the place behind it.
- Things that are bumped move. Things that move settle.
- What can be used shows it: a door swings wider when it, or its signboard, is pointed at or has focus. A
  tap on the floor leaves a ring there for half a second.
- The clock on the mantel has the visitor's own time.
- Grass on the moor lies down where he is. Geese go over the glen about once a minute.
- What is fixed still answers: the plates rattle, the kettle swings, the lanterns swing and their light swings with
  them, and dust gets up where he lands hard.
- There is a curling house painted on the flags. A stone that he sends into it gets a word, and
  the button gets a moo. The book has a clue about it.
- A hard landing or a bump can be felt on a phone, or on a pad. Not with reduced motion.

## Sound

- Small and close, in a small stone room: a knock, a thud, a neep, the fire. All made in code
  ([ADR-0009](docs/decisions/0009-chap-knock-sfx.md)).
- Each place can be heard through its open door, louder close up and from the side it is on: wind
  on the summit, wind and small feet on the moor, typing in the bedroom.
- Everything is heard from where it is, left to right. He knocks over the joints in the flags and
  goes quiet on the rug. The clock can only be heard beside it.
- Nothing plays before the visitor touches something. Sound is on after that, and stays off
  if turned off.
- The music comes from the wireless on the dresser. Its dial lights when it is on, and a click on it does
  what the Music button does. The coo nods along, but not with reduced motion.
- Music is off until asked for, and nothing is downloaded before then. It stops while the page is
  out of sight, and carries on after.

## Words

Plain and short, with a light Scots accent: "bothy", "neep", "coo", "wee". Say what happens.
When something will not work, say what it is and leave the visitor a way on.

Going up to an open door says what the game is, once, in one line. The lines are in
`src/bothy/plan.ts`.

## Limits

- Every game can be got to from the signboards. Everything in the room can be done with keys: E uses
  whatever he is beside. A pad has a button for it too.
- Controls are at least 44 px high. Words meet WCAG AA contrast against what is behind them.
- No downloaded pictures or models in the room. The page has a small picture on each signboard, and
  `public/bothy.jpg`, a still of the room for anyone whose browser cannot draw it. Nobody else
  downloads that one.
- Words never cover him. If he is standing where they go, they go to the top.
- Weights, and the most that one picture may take to draw, are in `perf-budgets.json`.
