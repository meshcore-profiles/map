// Colors shared by the website (JS parts) and the mobile app. CSS keeps its own variables (public/css/global.css).
export const PALETTE = {
	blue: '#4dabf7',
	green: '#2dd881',
	amber: '#f2b134',
	red: '#e01230',
	redBright: '#ff3352',
	violet: '#b197fc',
	textMuted: '#99a1b5',
};

// The neutral surfaces and text of both themes (test/themes.test.js keeps them equal to public/css/global.css).
export const NEUTRALS = {
	panelSolid: '#1c2029',
	panelHover: '#262b38',
	chip: 'rgba(148, 166, 204, 0.12)',
	border: 'rgba(148, 166, 204, 0.16)',
	borderStrong: 'rgba(148, 166, 204, 0.3)',
	text: '#eef1f8',
};

export const STATUS_COLORS = {
	none: '#667b89',
	recent: '#319712',
	stale: '#e4af00',
	old: '#e35e3a',
	extinct: '#787878',
};

export const NODE_TYPE_COLORS = { 1: '#ffffff', 2: PALETTE.blue, 3: PALETTE.amber, 4: PALETTE.violet };

export const NODE_TYPE_ICON_NAMES = { 1: 'client', 2: 'repeater', 3: 'room-server', 4: 'sensor' };
