import { useCallback, useRef, useState } from 'react';

// What is open on top of the map: one bottom sheet (filters, stats, basemap, legend, settings) or one tool, and the tool menu. Opening a tool closes the menu, the sheet and the node panel.
export const usePanels = ({ onToolOpen }) => {
	const [sheet, setSheet] = useState(null);
	// { id, initial, session }: initial is what a link fills the tool with; each opening is a new session, so the tool starts over.
	const [tool, setTool] = useState(null);
	const [toolsOpen, setToolsOpen] = useState(false);
	const sessions = useRef(0);

	const closeSheet = useCallback(() => setSheet(null), []);
	const closeTool = useCallback(() => setTool(null), []);
	const toggleTools = useCallback(() => setToolsOpen(open => !open), []);
	const openBasemapSheet = useCallback(() => setSheet('basemap'), []);
	const openLegendSheet = useCallback(() => setSheet('legend'), []);

	const openTool = useCallback((id, initial = null) => {
		onToolOpen();
		setSheet(null);
		setToolsOpen(false);
		setTool({ id, initial, session: ++sessions.current });
	}, [onToolOpen]);

	return { sheet, openSheet: setSheet, closeSheet, openBasemapSheet, openLegendSheet, tool, openTool, closeTool, toolsOpen, toggleTools };
};
