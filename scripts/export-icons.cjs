// Regenerates every other app icon from assets/icon.icon. Run this on a Mac with
// Xcode 26 or later after changing that file in Icon Composer:
//   node scripts/export-icons.cjs
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const assets = path.join(__dirname, '..', 'assets');
const source = path.join(assets, 'icon.icon');
const developer = execFileSync('xcode-select', ['-p']).toString().trim();
const composer = path.join(
  developer,
  '../Applications/Icon Composer.app/Contents/Executables/ictool',
);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'emp-icons-'));

// Icon Composer exports 16-bit Display P3 images, which Windows icons can't hold.
// Redraw them as 8-bit sRGB, with the margin that older macOS icons need.
const redraw = `
import AppKit
let a = CommandLine.arguments
let size = Int(a[3])!, margin = Double(a[4])! * Double(size)
let image = NSBitmapImageRep(data: try! Data(contentsOf: URL(fileURLWithPath: a[1])))!.cgImage!
let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
  space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
context.interpolationQuality = .high
context.draw(image, in: CGRect(x: 0, y: 0, width: size, height: size).insetBy(dx: margin, dy: margin))
try! NSBitmapImageRep(cgImage: context.makeImage()!).representation(using: .png, properties: [:])!
  .write(to: URL(fileURLWithPath: a[2]))
`;
const redrawTool = path.join(temp, 'redraw');
fs.writeFileSync(`${redrawTool}.swift`, redraw);
execFileSync('swiftc', [`${redrawTool}.swift`, '-o', redrawTool]);

function render(size, margin = 0) {
  const drawn = String(Math.round(size * (1 - 2 * margin)));
  const exported = path.join(temp, 'exported.png');
  const file = path.join(temp, 'redrawn.png');
  execFileSync(composer, [
    source,
    '--export-image',
    '--output-file',
    exported,
    '--platform',
    'macOS',
    '--rendition',
    'Default',
    '--width',
    drawn,
    '--height',
    drawn,
    '--scale',
    '1',
  ]);
  execFileSync(redrawTool, [exported, file, String(size), String(margin)]);
  return fs.readFileSync(file);
}
// An .ico file is a small directory followed by one PNG for each size.
function ico(sizes) {
  const images = sizes.map((size) => render(size));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(size % 256, entry);
    header.writeUInt8(size % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(images[index].length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += images[index].length;
  });
  return Buffer.concat([header, ...images]);
}
try {
  fs.writeFileSync(path.join(assets, 'icon.png'), render(512));
  fs.writeFileSync(
    path.join(assets, 'icon.ico'),
    ico([16, 24, 32, 48, 64, 128, 256]),
  );
  // Older versions of macOS expect the icon to fill 824 of its 1024 pixels.
  const iconset = path.join(temp, 'icon.iconset');
  fs.mkdirSync(iconset);
  for (const size of [16, 32, 128, 256, 512])
    for (const scale of [1, 2])
      fs.writeFileSync(
        path.join(
          iconset,
          `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`,
        ),
        render(size * scale, 100 / 1024),
      );
  execFileSync('iconutil', [
    '-c',
    'icns',
    iconset,
    '-o',
    path.join(assets, 'icon.icns'),
  ]);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
