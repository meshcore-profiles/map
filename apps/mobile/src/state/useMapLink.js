import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { parseMapLink } from '@meshcore-map/core/links';
import { toMaplibreView } from '@meshcore-map/core/sites';

const DEFAULT_LINK_ZOOM = 13;
const TOOLS = ['measure', 'route', 'terrain', 'coverage'];

let initialTaken = false;

// The links the app is opened with (initial URL and later ones): a map link is parsed and handed to onLink.
const useIncomingLink = onLink => {
	useEffect(() => {
		const handle = url => {
			const link = parseMapLink(url);
			if (link) onLink(link);
		};

		// Followed once: the map is mounted again after the setup guide.
		if (!initialTaken) {
			initialTaken = true;
			Linking.getInitialURL().then(handle).catch(err => console.warn('Could not read the initial link:', err));
		}

		const subscription = Linking.addEventListener('url', ({ url }) => handle(url));

		return () => subscription.remove();
	}, [onLink]);
};

const toView = ({ lat, lon, zoom }) => toMaplibreView({ lat, lon, zoom: zoom ?? DEFAULT_LINK_ZOOM });

// Follows a map link in steps: first its filters (they may switch the region), then whatever needs the nodes, which may still be downloading.
// ready: the map can move. settled: the nodes of the current region are as complete as they get for now.
// actions: applyFilters(filters) (may be async), showNode(node), showNodes(nodes), openTool(id, initial), moveTo({ center, zoom }), reportMissingNode(),
// refreshNodes() (downloads newer nodes if there can be any; returns whether it started).
export const useMapLink = ({ ready, settled, byKey, actions }) => {
	const [link, setLink] = useState(null);
	const filtersTaken = useRef(null);
	const refreshedFor = useRef(null);
	const latestActions = useEffectEvent(() => actions);
	useIncomingLink(setLink);

	useEffect(() => {
		if (!link || !ready) return;

		const run = latestActions();
		if (link.filters) {
			if (filtersTaken.current === link) return;

			filtersTaken.current = link;
			const { filters, ...rest } = link;
			Promise.resolve(run.applyFilters(filters))
				.catch(err => console.error('Failed to apply the filters of a link:', err))
				.finally(() => setLink(current => current === link ? rest : current));
			return;
		}

		const { node, view, preview } = link;
		const tool = TOOLS.find(id => link[id]);
		const loaded = settled && byKey.size > 0;

		// The saved copy of the nodes may be older than the link, so a missing node is first looked for in a newer one, once per link.
		const lookInNewerNodes = () => {
			if (refreshedFor.current === link || !run.refreshNodes()) return false;

			refreshedFor.current = link;
			return true;
		};

		if (node) {
			const found = byKey.get(node);
			if (found) run.showNode(found);
			else if (!loaded || lookInNewerNodes()) return;
			else run.reportMissingNode();
		} else if (preview) {
			const found = preview.keys.map(key => byKey.get(key)).filter(Boolean);
			if (found.length < preview.keys.length && (!loaded || lookInNewerNodes())) return;

			if (found.length) run.showNodes(found);
			else run.reportMissingNode();
		} else if (tool) {
			// The nodes only name the points of a tool, so a load that failed does not hold it back.
			if (!settled && byKey.size === 0) return;

			run.openTool(tool, link[tool]);
		} else if (view) {
			run.moveTo(toView(view));
		}

		setLink(null);
	}, [link, ready, settled, byKey]);
};
