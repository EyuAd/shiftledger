// Render the editable S-road vector with consistent platform safe areas.
// Set SHIFTLEDGER_SHARP to a Sharp module path when it is not installed locally.
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require(process.env.SHIFTLEDGER_SHARP || 'sharp');
const directory = path.resolve(__dirname, '../assets');
(async () => {
  const source = await fs.readFile(path.join(directory, 'icon.svg'), 'utf8');
  const paths = source.slice(source.indexOf('  <path'), source.indexOf('</svg>'));
  function svg({ background, inset = 0, dark = false, monochrome = false }) {
    const shapes = monochrome ? paths.replace(/#112B3C|#13A77A/g, '#FFFFFF') : dark ? paths.replace('#112B3C', '#EDF4F7').replace('#13A77A', '#43D5A3') : paths;
    return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 256 256">${background ? `<rect width="256" height="256" fill="${background}"/>` : ''}<g transform="translate(${inset} ${inset}) scale(${(256 - inset * 2) / 256})">${shapes}</g></svg>`);
  }
  const variants = [
    ['icon.png', 1024, { background: '#F5F6F2', inset: 36 }],
    ['android-icon-foreground.png', 1024, { inset: 52 }],
    ['android-icon-monochrome.png', 1024, { inset: 52, monochrome: true }],
    ['android-icon-background.png', 1024, { background: '#F5F6F2', inset: 128 }],
    ['shiftledger-symbol.png', 512, { inset: 10 }],
    ['shiftledger-symbol-dark.png', 512, { inset: 10, dark: true }],
    ['splash-icon.png', 512, { inset: 10 }],
    ['splash-icon-dark.png', 512, { inset: 10, dark: true }],
    ['favicon.png', 64, { background: '#F5F6F2', inset: 28 }],
  ];
  for (const [name, size, options] of variants) {
    await sharp(svg(options)).resize(size, size).png().toFile(path.join(directory, name));
    console.log(name);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
