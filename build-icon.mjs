import { SVGIcons2SVGFontStream } from 'svgicons2svgfont';
import { createReadStream, writeFileSync } from 'node:fs';
import svg2ttf from 'svg2ttf';

const stream = new SVGIcons2SVGFontStream({ fontName: 'CodexSwitcher', fontHeight: 1000, normalize: true, log: () => {} });
const chunks = [];
stream.on('data', chunk => chunks.push(chunk));
stream.on('end', () => {
  const ttf = svg2ttf(chunks.join(''), {});
  writeFileSync('codex-icon.ttf', Buffer.from(ttf.buffer));
});
const glyph = createReadStream('codex-outline.svg');
glyph.metadata = { unicode: ['\uE001'], name: 'codex-switcher' };
stream.write(glyph);
stream.end();
