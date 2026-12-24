# Electron Media Player

Every Windows Media Player from version 7 to version 12, now with less Windows.

**Electron Media Player** (EMP) is a desktop media player built using Electron that recreates the user interfaces and visualizations from Windows Media Player versions 7 through 12. All six versions use the same underlying audio engine and music library.

## Why This Exists

One of my favorite features of Windows Media Player was its visualizations (specifically Alchemy). With Microsoft replacing Windows Media Player with the new Media Player app, I wanted to recreate the experience of using the older versions of Windows Media Player while also being able to use them on my Mac.

Instead of creating six separate applications, I decided to have all six versions use the same underlying media player. This means you can switch between different versions of Windows Media Player without having to restart the app or the song you are currently playing.

And yes, I decided to recreate Windows Media Player using Electron. Why is your RAM gone? I don't know. Not my problem. But at least I didn't have to build it with C++. :)

## How This Program Works

Electron Media Player uses multiple methods for playing audio depending on the format of the file being played.

1. The program determines the format of the audio file based on its contents rather than just its file extension.
2. If the audio format is natively supported by Chromium, the program uses Chromium to play the audio.
3. For formats that Chromium does not support (such as WMA), the program uses a custom audio-only build of FFmpeg compiled to WebAssembly (WASM).
4. MIDI files are played using [SpessaSynth Core](https://github.com/spessasus/spessasynth_core) along with a user-provided SoundFont.
5. All three methods of playing audio use the same equalizer and visualization system.

The user interfaces for each version of Windows Media Player were recreated using HTML and CSS. When switching between versions, the existing media player is moved into the interface of the selected version rather than creating another instance of the player.

## Features

- Recreated user interfaces from Windows Media Player 7, 8, 9, 10, 11, and 12
- Music library with album art, searching, and sorting
- Playlists and playback queue management
- Shuffle and repeat functionality
- Media key support
- 10-band equalizer
- Support for embedded loop points in audio files
- MIDI playback using SoundFont 2 (`.sf2`) files
- Windows Media Player visualizations, including Alchemy, Battery, Bars and Waves, and Musical Colors

The music library references your existing audio files. Electron Media Player does not move, modify, or delete your music files.

### Supported Audio Formats

- MP3
- WAV
- WMA
- FLAC
- Ogg Vorbis
- Opus
- AAC
- ALAC
- AIFF
- MIDI

You can find more information about the supported audio formats and how they are played in [SUPPORTED-FORMATS.md](docs/SUPPORTED-FORMATS.md).

### Visualizations

The visualizations used in Electron Media Player come from the [WMP Legacy Visualizers](https://github.com/ryancircelli/wmp-legacy-visualizers) project by Ryan Circelli. This project reverse-engineered the original Windows Media Player visualizations and ported them to TypeScript.

More information about the visualizations and how they are implemented in Electron Media Player can be found in [VISUALIZATIONS.md](docs/VISUALIZATIONS.md).

## Using the Software

> [!NOTE]
> Electron Media Player has been tested on Windows and macOS. While the software should work on Linux, it has not been tested on Linux yet.

### Downloads

When a version has been released, its installers are on the [Releases](https://github.com/Bloomy52/electron-media-player/releases) page. If there isn't one for your system, you can build the software from source.

The builds are not signed with a paid developer certificate, so your system will warn you the first time you open the app:

- **macOS:** Try to open the app once, then go to **System Settings → Privacy & Security** and click **Open Anyway**.
- **Windows:** If SmartScreen appears, click **More info → Run anyway**.

### Building from Source

You will need:

- Git
- [Node.js](https://nodejs.org/) version 24 or newer

1. Clone the GitHub Repository & cd into the directory

```bash
git clone https://github.com/Bloomy52/electron-media-player.git
cd electron-media-player
```

2. Install the dependencies

```bash
npm ci
```

3. Run the app

```bash
npm start
```

Once the app has opened, you can drag and drop an audio file into the player or use **File → Open**. You can switch between versions of Windows Media Player using the **Player version** menu.

### Packaging the App

If you want to package Electron Media Player so you don't have to run it from the terminal every time, you can use the following command:

```bash
npm run package
```

The packaged app can be found in the `out/` directory.

### Publishing a Release

Pushing a version tag builds the app for macOS, Windows, and Linux and publishes the files as a GitHub release. The tag has to match the version in `package.json`:

1. Update the version with `npm version 1.1.0 --no-git-tag-version`, then commit it and merge it into `main`.
2. Tag the updated `main` and push the tag:

```bash
git tag -a v1.1.0 -m "v1.1.0"
git push origin v1.1.0
```

Tags with a suffix, such as `v1.1.0-beta.1`, are published as pre-releases.

The release notes list the commits since the last full release. Commits starting with `feat` or `fix` go under Features or Fixes, and everything else goes under Other changes.

### What About MIDI Files?

Electron Media Player uses a Bring Your Own SoundFont (BYOSF) system for playing MIDI files.

There are two ways you can provide a SoundFont to the program:

1. Place a `.sf2` file with the same name as the MIDI file in the same directory as the MIDI file. Electron Media Player will automatically use that SoundFont.
2. Set a default SoundFont by using **File → Choose Default MIDI SoundFont…**.

For example, if you have a MIDI file named `song.mid` and want to use a specific SoundFont for that MIDI file, your directory would look like this:

```
music/
├── song.mid
└── song.sf2
```

## Other Documentation

This repo has more documentation in the `docs/` folder if you want to read further into this stuff. It contains the following:

- [HISTORICAL-INTERFACES.md](docs/HISTORICAL-INTERFACES.md) - Information about the recreated Windows Media Player interfaces
- [SUPPORTED-FORMATS.md](docs/SUPPORTED-FORMATS.md) - Information about supported audio formats, decoding methods, and embedded loop points
- [AUDIO-ARCHITECTURE.md](docs/AUDIO-ARCHITECTURE.md) - How the underlying audio engine works
- [VISUALIZATIONS.md](docs/VISUALIZATIONS.md) - Information about the visualizations and their implementation
- [TESTING.md](docs/TESTING.md) - How to run the tests for Electron Media Player

## Contributing

Contributions are welcome! If you find a bug, notice something inaccurate, or have a small improvement to suggest, feel free to open an issue or submit a pull request.

Please keep changes focused on the purpose of the project. For larger changes, opening an issue first is appreciated.

## License and Credits

- **Electron Media Player:** This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
- **Visualizations:** Provided by [WMP Legacy Visualizers](https://github.com/ryancircelli/wmp-legacy-visualizers) by Ryan Circelli. See [VISUALIZATIONS.md](docs/VISUALIZATIONS.md) for licensing information.
- **FFmpeg:** This software uses code of [FFmpeg](https://ffmpeg.org), Copyright © 2000-2026 the FFmpeg developers, licensed under the LGPL version 2.1 or later. The custom WASM build also includes LAME, Ogg, Vorbis, Opus, and zlib, and is based on [ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) by Jerome Wu. See [NOTICE.md](vendor/ffmpeg/NOTICE.md) for credits, the [source code release](https://github.com/Bloomy52/electron-media-player/releases/tag/ffmpeg-core-7.1.6), and [AUDIT.md](vendor/ffmpeg/AUDIT.md) for build details.
- **SpessaSynth Core:** Licensed under the Apache 2.0 License. See [NOTICE.md](vendor/spessasynth-licenses/NOTICE.md) for more information.

The Windows Media Player interfaces were recreated using HTML and CSS based on screenshots of the original software. Microsoft's original skins and artwork are not included in the project.

Windows Media Player is a trademark of Microsoft. This project is not affiliated with Microsoft.
