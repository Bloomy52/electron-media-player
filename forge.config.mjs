import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerZIP } from '@electron-forge/maker-zip';
import { MakerDeb } from '@electron-forge/maker-deb';
import { MakerRpm } from '@electron-forge/maker-rpm';
import { AutoUnpackNativesPlugin } from '@electron-forge/plugin-auto-unpack-natives';
import { WebpackPlugin } from '@electron-forge/plugin-webpack';
import { FusesPlugin } from '@electron-forge/plugin-fuses';
import { FuseV1Options, FuseVersion } from '@electron/fuses';

// The packaged Linux binary uses the product name, not the npm package name.
const linuxOptions = {
  options: { bin: 'Electron Media Player', icon: './assets/icon.png' },
};

const config = {
  packagerConfig: {
    asar: true,
    // Each platform adds its own extension. macOS uses both .icon and .icns.
    icon: './assets/icon',
    // Ad-hoc signature: keeps the bundle valid without an Apple Developer ID.
    // It is not notarized, so macOS still asks before the first launch.
    osxSign: {
      identity: '-',
      identityValidation: false,
      optionsForFile: () => ({ hardenedRuntime: false }),
    },
    extraResource: [
      './vendor/ffmpeg/NOTICE.md',
      './vendor/ffmpeg/AUDIT.md',
      './vendor/ffmpeg/licenses',
      './vendor/ffmpeg/AUDIO-BUILD.md',
      './vendor/ffmpeg/Dockerfile.audio-arm64',
      './vendor/ffmpeg/audio-core-flags.sh',
      './vendor/ffmpeg/build-scripts.patch',
      './vendor/ffmpeg/fftools-n7.1.patch',
      './vendor/ffmpeg/manifest.json',
      './vendor/wmp-legacy-visualizers',
      './vendor/spessasynth-licenses',
    ],
  },
  rebuildConfig: {},
  makers: [
    new MakerSquirrel({ setupIcon: './assets/icon.ico' }),
    new MakerZIP({}, ['darwin']),
    new MakerRpm(linuxOptions),
    new MakerDeb(linuxOptions),
  ],
  plugins: [
    new AutoUnpackNativesPlugin({}),
    new WebpackPlugin({
      mainConfig: './webpack.main.config.mjs',
      devContentSecurityPolicy:
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; media-src blob:; img-src 'self' data: blob:; connect-src 'self'",
      // Keep dev-server code out of sandboxed preload scripts. Reload with View → Reload.
      devServer: {
        headers: {
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'require-corp',
        },
        client: false,
        hot: false,
        liveReload: false,
        host: '127.0.0.1',
      },
      renderer: {
        config: './webpack.renderer.config.mjs',
        entryPoints: [
          {
            html: './src/index.html',
            js: './src/renderer.js',
            name: 'main_window',
            preload: {
              js: './src/preload.js',
            },
          },
        ],
      },
    }),
    // Fuses are used to enable/disable various Electron functionality
    // at package time, before code signing the application
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};

export default config;
