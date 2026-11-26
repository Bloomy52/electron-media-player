# Electron Media Player

Every Windows Media Player from 7 to 12, now with less Windows.

**Electron Media Player** is a desktop music player for your local music library that lets you use it the way you did back in the day: through Windows Media Player. All six of them. Pick between **7/7.1**, **8**, **9 Series**, **10**, **11**, and **12**, and switch between them mid-song without missing a beat.

## Why This Exists

Windows Media Player changed its look with almost every version of Windows. The silver blob of 7, the Quick Access toolbar of 9, the glossy black of 11, and then the Library/Now Playing split of 12. Then Microsoft replaced it with the new Media Player, and the visualizations I used to stare at for way too long went with it.

So I brought them back. All six of them run on top of the same player, so they share the same library, queue, playlists, and visualizations. Want to start a song in WMP 7 and finish it in WMP 12? Go for it. Nobody is stopping you.

## How This Program Works

There is only one player. Each Windows Media Player version is just a different coat of paint on top of it.

1. When you open a song, the app checks what it actually is, not just what the file extension says.
2. If Chromium can play it, Chromium plays it.
3. If it can't (looking at you, WMA), a custom audio-only build of FFmpeg compiled to WebAssembly decodes it instead.
4. MIDI files are played with [SpessaSynth](https://github.com/spessasus/spessasynth_core) and a SoundFont of your choice.
5. Everything goes through the same equalizer and visualizations, no matter how it was decoded.

When you switch versions, the app moves the existing player into the new layout instead of starting over. That's why your song keeps playing.

With it, you can:

- Play MP3, WAV, WMA, FLAC, Ogg Vorbis, Opus, AAC, ALAC, AIFF, and MIDI files
- Build a music library from your folders, with album art, search, and sorting
- Make playlists and manage your queue
- Use shuffle, repeat, media keys, and a ten-band equalizer
- Loop game music forever using the loop points embedded in the file
- Watch the original visualizations, including Alchemy, Battery, Bars and Waves, and Musical Colors, frame for frame the way WMP drew them

And don't worry, your music files stay exactly where they are. The app never moves, edits, or deletes them.

## Quick Start

There aren't any releases yet, so for now you'll need to build it yourself. Don't worry, it's only four commands.

You will need [Node.js](https://nodejs.org/) 24 or newer and Git.

1. Clone the repo and `cd` into it

```bash
git clone https://github.com/Bloomy52/electron-media-player.git
cd electron-media-player
```

2. Install the dependencies

```bash
npm ci
```

3. Start the app

```bash
npm start
```

Once it's open, drag some music onto the player or use **File → Open**. Use **Player version** to switch between versions.

> [!NOTE]
> MIDI files need a SoundFont (`.sf2`), and I'm not giving you one. If a SoundFont has the same name as the MIDI file and is in the same folder, it gets used automatically. Otherwise, set one with **File → Choose Default MIDI SoundFont…**

### Packaging

Want an actual app instead of running it from the terminal? Run:

```bash
npm run package
```

The app ends up in the `out/` folder.

I've tested this on Windows and macOS. Linux should work, but I haven't tested it yet.

## Other Documentation

This repo has way more documentation in the `docs/` folder if you want to read further into this stuff:

- [HISTORICAL-INTERFACES.md](docs/HISTORICAL-INTERFACES.md) - How each version's interface works and how close it is to the real thing
- [SUPPORTED-FORMATS.md](docs/SUPPORTED-FORMATS.md) - Every supported format, how it gets decoded, and how embedded loops work
- [AUDIO-ARCHITECTURE.md](docs/AUDIO-ARCHITECTURE.md) - How the playback engine works under the hood
- [VISUALIZATIONS.md](docs/VISUALIZATIONS.md) - Where the visualizations come from and how they're set up for each version
- [TESTING.md](docs/TESTING.md) - How to run the tests without wrecking your own music library

## Contributing

Contributions are welcome! If you find a bug, notice something inaccurate, or have a small improvement to suggest, feel free to open an issue or submit a pull request.

Please keep changes focused on the purpose of the project. For larger changes, opening an issue first is appreciated.

## License and Credits

- **Electron Media Player:** Licensed under the MIT License. See [LICENSE](LICENSE).
- **Visualizations:** Powered by [WMP Legacy Visualizers](https://github.com/ryancircelli/wmp-legacy-visualizers) by Ryan Circelli. See [VISUALIZATIONS.md](docs/VISUALIZATIONS.md) for licensing.
- **FFmpeg:** The audio-only FFmpeg WASM core has its own licenses. See [vendor/ffmpeg/AUDIT.md](vendor/ffmpeg/AUDIT.md).
- **MIDI:** [SpessaSynth Core](https://github.com/spessasus/spessasynth_core) is licensed under Apache-2.0. See [the dependency notices](vendor/spessasynth-licenses/NOTICE.md).

The interfaces were rebuilt from scratch in HTML and CSS by looking at old screenshots, so none of Microsoft's skins or artwork are in here. The visualizations are a different story: they are Microsoft's actual visualizers, reverse-engineered and ported instruction for instruction to TypeScript by [WMP Legacy Visualizers](https://github.com/ryancircelli/wmp-legacy-visualizers).

Windows Media Player is a trademark of Microsoft. This project is not affiliated with Microsoft in any way.
