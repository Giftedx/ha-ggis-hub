# ADR-0011: The bothy book

Status: accepted
Date: 2026-12-23
Related: [ADR-0007](0007-hub-settings-persistence.md), [ADR-0008](0008-hub-progress-save.md), [ADR-0010](0010-3d-bothy.md)

### Context

The idea at the heart of the hub is that he leaves from this room and comes home to it. The room
already kept something from each trip, and it was full of things to do: a neep for the fire, a stone
for the house, a coo to speak to. Nobody was told about any of it, and none of it was remembered, so
most visitors would see three doors and leave.

A mountain bothy has a book on the table. Whoever has been writes down what they did.

### Decision

There is a book on the stool by the fire, and a button for it at the top of the page. It has a line for
every open door and for nine things to do in the room. What has not been done is a clue in pencil.
What has been done is written in, with the day and a stamp. When every line is written in, his paper
crown is gold from then on.

It is kept under a key of its own, `ggis_hub_book`, in the same envelope as the other two. Doors
that were gone through before there was a book are written in without a day.

From now on a record written by a later version of the site is never written over. Before this, going
back to an older version would have replaced it with a new one on the first visit.

### Alternatives considered

- Add the book to `ggis_hub_save`. That raises its schema, and an older version of the site would not
  know what it was looking at.
- Pop-up achievements with points. They reward the hub for its own sake and are about the visitor's
  score, not the place.
- Leave it all to be found. That is what there was.

### Rationale

It gives a reason to look round and a reason to come back, it says what can be done here without a
tutorial, and it is a thing that would really be in the room. The doors come first on the list, so it
sends people to the games.

### Consequences

- One more record in visitors' browsers that has to load for good.
- The page has a dialog, so it has focus, contrast and size to look after. The `a11y` gate does.
- Opening another door adds a line, and a full book is then one line short until he has been through
  it. The crown is blue again until then.
- Nothing about it leaves the browser, and the book says so. It can be emptied from its last page.

### Reversal path

Take out the button and the stool's book and stop writing the key. The records left behind do no harm.
