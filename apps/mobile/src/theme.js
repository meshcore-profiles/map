import { NEUTRALS, NODE_TYPE_ICON_NAMES, PALETTE } from '@meshcore-map/core/colors';

// The colors that do not depend on the theme; the neutrals are the website's. Accent colors: see state/ThemeContext.js.
export const colors = {
	bg: '#12151c',
	...NEUTRALS,
	// Text and marks on a filled accent, and on the map.
	onAccent: '#ffffff',
	mapHalo: '#000000',
	scrim: 'rgba(0, 0, 0, 0.6)',
	attributionBg: 'rgba(18, 21, 28, 0.55)',
	shadow: '#000000',
	qrDark: '#000000',
	qrLight: '#ffffff',
	...PALETTE,
};

export const NODE_TYPE_ICONS = Object.fromEntries(Object.entries(NODE_TYPE_ICON_NAMES).map(([type, name]) => [type, `${name}-plain`]));

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
// sm: badges and tooltips, md: controls, cards and notices, lg: dialogs and sheets, full: chips and round buttons.
export const radius = { sm: 6, md: 10, lg: 16, full: 999 };
export const MIN_TOUCH = 44;
// Buttons, inputs, dropdowns and segmented controls; a little under MIN_TOUCH, which buttons make up with a hit slop.
export const CONTROL_HEIGHT = 40;
export const SEARCH_BAR_HEIGHT = MIN_TOUCH + spacing.sm;
// The row of quick chips: the chips with spacing.sm above and below them.
export const QUICK_CHIPS_HEIGHT = 52;
// From the status bar to the bottom of the quick chips row: the bar's offset, the search bar and the chips.
export const TOP_BAR_HEIGHT = spacing.sm + SEARCH_BAR_HEIGHT + QUICK_CHIPS_HEIGHT;

const shadow = { elevation: 8, shadowColor: colors.shadow, shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } };

// The text styles of the app.
export const typography = {
	display: { color: colors.text, fontSize: 22, fontWeight: '700' },
	title: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '700' },
	label: { color: colors.text, fontSize: 16, fontWeight: '600' },
	body: { color: colors.text, fontSize: 15, lineHeight: 21 },
	action: { color: colors.text, fontSize: 14, fontWeight: '700' },
	secondary: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
	caption: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
	small: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
	mono: { color: colors.textMuted, fontSize: 13, fontFamily: 'monospace' },
};

// A tappable field: buttons, inputs, dropdowns, options.
export const control = { minHeight: CONTROL_HEIGHT, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border };
// A block of related information inside a sheet or a dialog.
export const card = { backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md };
// Whatever floats over the map or the screen: bars, menus, dialogs, notices.
export const surface = { backgroundColor: colors.panelSolid, borderWidth: 1, borderColor: colors.borderStrong, ...shadow };
// The look of a selected or marked element in the given color.
export const tint = color => ({ backgroundColor: `${color}26`, borderColor: `${color}99` });
