// A postcard from the bothy: the room as it is now, the day, and a stamp for all that is in the book.
// It is made in the browser and goes nowhere unless they send it.
const WIDE = 1500,
  HIGH = 1000,
  EDGE = 36;
/** How big the picture on it is. The room is drawn to fit. */
export const PICTURE = { w: WIDE - EDGE * 2, h: 806 } as const;

export function postcard(
  room: CanvasImageSource,
  day: string,
  stamps: readonly string[]
): Promise<File> {
  const card = document.createElement('canvas'),
    c = card.getContext('2d')!;
  card.width = WIDE;
  card.height = HIGH;
  c.fillStyle = '#f6ebcf';
  c.fillRect(0, 0, WIDE, HIGH);
  c.drawImage(room, EDGE, EDGE, PICTURE.w, PICTURE.h);
  // Crisp hairline print mat framing the bothy photograph.
  c.strokeStyle = '#7a252955';
  c.lineWidth = 2;
  c.strokeRect(EDGE - 7, EDGE - 7, PICTURE.w + 14, PICTURE.h + 14);
  c.strokeStyle = '#3a202866';
  c.lineWidth = 1.5;
  c.strokeRect(EDGE, EDGE, PICTURE.w, PICTURE.h);
  c.fillStyle = '#7a2529';
  c.font = '400 60px "Young Serif", Georgia, serif';
  c.fillText('Frae the bothy', EDGE + 6, 918);
  c.fillStyle = '#5f4334';
  c.font = '500 30px "Alegreya Sans", sans-serif';
  c.fillText(`${day} · ha.ggis.xyz`, EDGE + 8, 962);
  // The stamps run in from the right, each a bit squint, as they are in the book.
  c.strokeStyle = '#a32f2a';
  c.lineCap = c.lineJoin = 'round';
  stamps.forEach((path, i) => {
    c.save();
    c.translate(WIDE - EDGE - 34 - (stamps.length - 1 - i) * 74, 916);
    c.rotate(i % 2 ? 0.12 : -0.16);
    c.fillStyle = '#a32f2a10';
    c.beginPath();
    c.arc(0, 0, 32, 0, 7);
    c.fill();
    c.lineWidth = 3;
    c.stroke();
    c.lineWidth = 1;
    c.beginPath();
    c.arc(0, 0, 27, 0, 7);
    c.stroke();
    c.scale(1.55, 1.55);
    c.translate(-12, -12);
    c.lineWidth = 1.6;
    c.stroke(new Path2D(path));
    c.restore();
  });
  return new Promise((done, lost) => {
    card.toBlob(
      (b) => {
        if (b) done(new File([b], 'frae-the-bothy.jpg', { type: b.type }));
        else lost(new Error('No postcard'));
      },
      'image/jpeg',
      0.9
    );
  });
}
