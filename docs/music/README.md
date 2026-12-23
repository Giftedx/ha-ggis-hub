# Where the music came from

Two tunes, played as an old hand-held console would.

| Track | Share link | MIDI source | Runtime audio |
|---|---|---|---|
| Flower of Scotland | https://www.wario.style/s/7u0vk4ok | `flower-of-scotland.mid` | `flower-of-scotland.mp3` |
| Scotland the Brave | https://www.wario.style/s/tw6IWdAL | `scotland-the-brave.mid` | `scotland-the-brave.mp3` |

The `.mid` files here are the ones the share pages point to. The `.mp3` files, in `public/music/`, were made from them offline at 44.1 kHz with Wario Synth's own Game Boy engine (bitmidi.com/uploads/46997.mid is Flower of Scotland, and /35295.mid is Scotland the Brave), and then pressed with `ffmpeg` at 96 kbps. The script that did it is in git history. Nothing is downloaded until a visitor asks for music.
