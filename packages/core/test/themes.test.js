import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NEUTRALS, PALETTE } from '../src/colors.js';
import { getTheme, THEME_BY_REGION, THEMES } from '../src/themes.js';

const CSS_VARIABLES = { accent: '--red', accentBright: '--red-bright', accentLight: '--red-light', accentDark: '--red-dark', accentGlow: '--red-glow' };

const NEUTRAL_VARIABLES = { panelSolid: '--bg-panel-solid', panelHover: '--bg-panel-hover', chip: '--chip-bg', border: '--border', borderStrong: '--border-strong', text: '--text' };

const readCss = path => readFileSync(new URL(`../../../apps/web/public/css/${path}.css`, import.meta.url), 'utf8');
const cssVariables = css => Object.fromEntries([...css.matchAll(/(--[a-z-]+):\s*([^;]+);/g)].map(([, key, value]) => [key, value.trim()]));

for (const [name, theme] of Object.entries(THEMES)) {
	test(`theme "${name}" matches the website CSS`, () => {
		const css = cssVariables(readCss(`themes/${name}`));
		for (const [key, variable] of Object.entries(CSS_VARIABLES)) assert.equal(theme[key], css[variable], `${name}.${key}`);
	});
}

test('the red and indigo accents of the settings are the themes of the two sites', () => {
	const css = readCss('components/appearance');
	const common = cssVariables(css.match(/:root\[data-accent\][^{]*\{([^}]*)\}/)[1]);
	for (const [accent, name] of [['red', 'poland'], ['indigo', 'global']]) {
		const theme = cssVariables(readCss(`themes/${name}`));
		const swatch = cssVariables(css.match(new RegExp(`^\\[data-accent="${accent}"\\]\\s*\\{([^}]*)\\}`, 'm'))[1]);
		const own = cssVariables(css.match(new RegExp(`:root\\[data-accent="${accent}"\\][^{]*\\{([^}]*)\\}`))[1]);

		assert.equal(own['--red'] ?? common['--red'], 'var(--accent)');
		assert.equal(own['--red-bright'] ?? common['--red-bright'], 'var(--accent-highlight)');
		assert.equal(swatch['--accent'], theme['--red'], accent);
		assert.equal(swatch['--accent-highlight'], theme['--red-bright'], accent);
		for (const variable of ['--red-light', '--red-dark', '--red-glow', '--brand-gradient']) assert.equal(own[variable], theme[variable], `${accent} ${variable}`);
	}
});

test('neutral colors match the website CSS', () => {
	const css = cssVariables(readCss('global'));
	for (const [key, variable] of Object.entries(NEUTRAL_VARIABLES)) assert.equal(NEUTRALS[key], css[variable], key);
	assert.equal(PALETTE.textMuted, css['--text-muted']);
});

test('getTheme resolves the theme from the region and falls back to global', () => {
	assert.equal(getTheme('pl'), THEMES[THEME_BY_REGION.pl]);
	assert.equal(getTheme('all'), THEMES.global);
	assert.equal(getTheme(null), THEMES.global);
});
