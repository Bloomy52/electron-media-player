# Historical player presentations

Electron Media Player recreates the full-mode windows of Windows Media Player **7/7.1**, **8**, **9 Series**, **10**, **11** and **12**.
All six share one AudioEngine, library, queue, set of playlists and visualization integration. An interface is a template
with slots; the controller moves the one set of live controls (seek, volume, playlist, canvas and so on) into it, so
switching never reloads the track or creates a second player.

| Version | Window and navigation                                                                                           |
| ------- | --------------------------------------------------------------------------------------------------------------- |
| 7/7.1   | Windows 2000 title and menu bars around a sculpted silver housing, picture task tiles on the left, black screen |
| 8       | Shaped blue Windows XP window with no title bar, task list on the left, controls hanging below the window       |
| 9       | Windows 2000 title and menu bars around a swept pale-blue shell, task list with album cover pane                |
| 10      | Rounded silver-blue window, task tabs across the top, tree library, playback deck with a slanted display        |
| 11      | Glass frame, black tab strip with drop arrows, back/forward, breadcrumb, albums beside their tracks             |
| 12      | Light-blue Library window with command bar and list pane, plus a separate small Now Playing window              |

## The window

The app draws its own title bars, so there is no macOS or Windows frame. Drag the title bar to move the window (in
version 8, the silver bar or the blue tab at the top right), drag any edge or corner to resize it, and use the drawn
window buttons.

The window buttons follow your computer. On macOS, every version has the round close, minimize and zoom buttons at the top
left. On Windows and Linux, each version has its own period buttons at the top right, and version 8 has no maximize button, as
in the original.

Versions 7, 8 and 9 aren't rectangles inside, so their shells are drawn as SVG for the exact window size and redrawn when
it changes. Version 8's window is transparent outside its outline. Clicks on the empty
parts go to whatever is behind the player, and its resize edges follow the drawn outline. The smallest window is 700×545.

Version 12's Now Playing uses a smaller window (400×420 to begin with, at least 340×300). Its size and the Library's size are
remembered separately until you close the app. If you switch views while maximized, the new view gets
its own size back when you restore the window. Its controls appear when the pointer is over the window.

## Getting around

- **Change version:** Version Chooser (7, 8, 9), Player Version (10, 11), Version (12), or View → Player version.
- **Menus:** versions 7 and 9 have a menu bar. Versions 8 and 10 have a Menus button, version 12 has Organize, and version 11 has
  Menus at the end of the Now Playing and Library arrow menus. **Ctrl+M** opens the menus in any version.
- **Repeat:** the Repeat button steps through Off, All tracks and One track, and shows a small 1 for One track. Songs
  with loop markers add a fourth step, Embedded loop, shown as ∞. The Play menu's Repeat list has the same choices.
- **Playlists:** pick a saved playlist to play it. New playlist, Create playlist and Save list open the Playlists options.
- **Visualizations:** pick a family from the Visual Effects or Visuals menu. The star button or Choose a preset lists presets.
  In version 12's Now Playing, right-click the visualization.
- **Album art:** versions 11 and 12 can show the cover in place of the visualization. This pauses visualization work.
- **Options:** playback, library folders and filters, playlists, visualizations and the equalizer share one window, styled for
  each version. The settings themselves are the same everywhere.
- **Missing Files:** versions 7 to 10 list it in the library tree. In 11 and 12 use Options → Library → Show.

Only one menu opens at a time. Clicking elsewhere, Escape, switching apps or resizing the window closes it. Arrow keys, Home
and End move through menus.

The chosen version, library grouping per version, album-art preference and playlist-pane preference are saved. Search text and
back/forward history last for the session.

## Visualization compatibility

The [version compatibility table](VISUALIZATIONS.md#version-compatibility) lists bundled families; the pinned upstream catalog
selects implementations. WMP 10 bundles Alchemy, Ambience, Bars and Waves, Battery, Particle, Plenoptic
and Spikes. WMP 11 bundles only Alchemy, Bars and Waves and Battery. Musical Colors is not a default in
either. Optional packs and third-party effects remain separately labeled in extended/unrestricted catalogs.

WMP 10 uses Alchemy preset 2, its older Bars/Scope variants and appropriate Battery variants; WMP 11
uses Alchemy preset 3, the shared unversioned Bars/Waves implementation and WMP 11 Battery variants.
The upstream verification record documents WMP 11 Bars drawing the same output as the current version.
WMP 10's Spikes color is the upstream documented player color. The historical analyzer uses `wmp9`
arithmetic for 9/10 and `wmp11` arithmetic for 11. No upstream algorithms, source assets or WASM core
were modified. See [visualization architecture](VISUALIZATIONS.md) for timing, rendering and licensing.

## What is ours, and what is approximate

These are original HTML, CSS and SVG drawings based on period screenshots. No Microsoft skins, logos, artwork or libraries
are included. Three things are deliberately our own in every version:

- The logo, a play symbol with an orbiting electron, stands where the Windows logo was.
- The seek handle is the same orange electron.
- Buttons for things this app can't do (CD burning, radio, online stores, device sync) are replaced with ones it can: Add Music, My
  Playlists, Visual Effects, Graphic Equalizer, Version Chooser and similar.

Some details could not be confirmed from the screenshots and are our best estimates: all of version 10's exact colors, version
11's glass tint and play button color, the library layouts of 7, 8, 9 and 10, and parts of Now Playing in 7, 10, 11 and 12.
Text uses the fonts installed on your computer, so it varies slightly between macOS and Windows.

Not recreated: skin mode, mini player mode, collapsing library tree branches, Windows Aero transparency behind the window, star
ratings and metadata editing. The library doesn't watch folders; use Look for changes in Options → Library.

## References

- Microsoft's [WMP 10](https://news.microsoft.com/source/2004/09/02/final-availability-of-windows-media-player-10-brings-more-music-and-more-choices-to-music-fans/)
  and [WMP 11](https://news.microsoft.com/source/2006/10/30/microsoft-releases-windows-media-player-11-for-windows-xp/) release announcements
- WMP 10 task arrangement: [Advent/Medion guide](https://cdn.medion.com/downloads/anleitungen/bdapcadv20027907uk.pdf), printed page 34
- WMP 11 layout: [Pearson's Vista chapter](https://ptgmedia.pearsoncmg.com/images/9780789734723/samplechapter/0789734729_Chapter_08.pdf), printed pages 263–267
- WMP 12: [DiscoverSkills guide](https://manuals.plus/m/2126e96225b1c253b2f1299d85d8ede38a24281dc52defdc02d9073d0271d023) and the
  [Philips manual, printed page 21](https://www.documents.philips.com/assets/20231127/124583ab4f42402ab015b0c7007951f9.pdf)
