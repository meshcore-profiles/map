import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const SIZE = 1024;
const assets = new URL('../Assets/', import.meta.url);
const webPublic = new URL('../../web/public/', import.meta.url);
const webLogo = new URL('images/logo/', webPublic);

const source = readFileSync(new URL('icon.svg', assets), 'utf8');
const smallIcon = readFileSync(new URL('icon-16.svg', webLogo), 'utf8');
const defs = source.match(/<defs>[\s\S]*?<\/defs>/)?.[0];
if (!defs) throw new Error('Missing icon definitions');

const render = (svg, size) => new Resvg(svg, { fitTo: { mode: 'width', value: size }, font: { loadSystemFonts: false } }).render().asPng();

const compose = (viewBox, content) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${viewBox}">${defs}${content}</svg>`;

const layer = id => {
	if (!defs.includes(`id="${id}"`)) throw new Error(`Missing icon layer: ${id}`);
	return `<use xlink:href="#${id}"/>`;
};

const createIco = images => {
	const header = Buffer.alloc(6 + images.length * 16);
	header.writeUInt16LE(1, 2);
	header.writeUInt16LE(images.length, 4);

	let offset = header.length;
	images.forEach(({ size, png }, index) => {
		const entry = 6 + index * 16;
		header.writeUInt8(size % 256, entry);
		header.writeUInt8(size % 256, entry + 1);
		header.writeUInt16LE(1, entry + 4);
		header.writeUInt16LE(32, entry + 6);
		header.writeUInt32LE(png.length, entry + 8);
		header.writeUInt32LE(offset, entry + 12);
		offset += png.length;
	});

	return Buffer.concat([header, ...images.map(({ png }) => png)]);
};

const artwork = layer('background') + layer('foreground');
const rounded = compose('0 0 1024 1024', `<clipPath id="tile"><rect width="1024" height="1024" rx="225"/></clipPath><g clip-path="url(#tile)">${artwork}</g>`);
const maskable = compose('-72 -72 1168 1168', artwork);

writeFileSync(new URL('icon.png', assets), render(source, SIZE));
for (const id of ['background', 'foreground', 'monochrome']) {
	writeFileSync(new URL(`adaptive-${id}.png`, assets), render(compose('-256 -256 1536 1536', layer(id)), SIZE));
}

writeFileSync(new URL('android-chrome-192x192.png', webLogo), render(rounded, 192));
writeFileSync(new URL('android-chrome-512x512.png', webLogo), render(rounded, 512));
writeFileSync(new URL('maskable-512x512.png', webLogo), render(maskable, 512));
writeFileSync(new URL('apple-touch-icon.png', webLogo), render(source, 180));
writeFileSync(new URL('favicon.ico', webPublic), createIco([16, 32, 48, 64, 128, 256].map(size => ({ size, png: render(size <= 48 ? smallIcon : rounded, size) }))));
