const US_EMBARGOED = ['CU', 'IR', 'KP', 'UA-09', 'UA-14', 'UA-40', 'UA-43'];

export const MAP_PROVIDERS = {
	osm: {
		name: 'OpenStreetMap',
		terms: 'https://operations.osmfoundation.org/policies/tiles/',
		hosts: ['openstreetmap.org'],
		permanentCache: true,
		offline: false,
		forbidsPrefetch: true,
		maps: {
			standard: {
				name: 'OpenStreetMap',
				category: 'maps',
				group: 'tiles',
				maxZoom: 19,
				url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
			},
		},
	},

	openFreeMap: {
		name: 'OpenFreeMap',
		terms: 'https://openfreemap.org/tos/',
		hosts: ['openfreemap.org'],
		permanentCache: true,
		offline: true,
		forbidsPrefetch: false,
		offlineDownload: { maxTiles: 3000, maxBytes: 50_000_000, parallelRequests: 4 },
		tileJson: 'https://tiles.openfreemap.org/planet',
		tileSource: 'openmaptiles',
		maps: {
			light: {
				name: 'OpenFreeMap',
				category: 'maps',
				group: 'vector',
				maxZoom: 20,
				url: 'https://tiles.openfreemap.org/styles/liberty',
			},
			dark: {
				name: 'OpenFreeMap Dark',
				category: 'maps',
				group: 'vector',
				maxZoom: 20,
				url: 'https://tiles.openfreemap.org/styles/dark',
			},
		},
	},

	versaTiles: {
		name: 'VersaTiles',
		terms: 'https://versatiles.org/terms/',
		hosts: ['versatiles.org'],
		permanentCache: false,
		offline: false,
		forbidsPrefetch: false,
		maps: {
			light: {
				name: 'VersaTiles',
				category: 'maps',
				group: 'vector',
				maxZoom: 20,
				url: 'https://tiles.versatiles.org/assets/styles/colorful/style.json',
			},
			dark: {
				name: 'VersaTiles Dark',
				category: 'maps',
				group: 'vector',
				maxZoom: 20,
				url: 'https://tiles.versatiles.org/assets/styles/colorful-dark/style.json',
			},
		},
	},

	esri: {
		name: 'Esri',
		terms: 'https://www.esri.com/content/dam/esrisites/en-us/media/legal/platform/platform-legal.pdf',
		hosts: ['arcgis.com'],
		permanentCache: false,
		offline: false,
		forbidsPrefetch: false,
		apiKey: { id: 'esriApiKey', url: 'https://location.arcgis.com' },
		maps: {
			hybrid: {
				name: 'Esri Hybrid',
				forbiddenIn: [...US_EMBARGOED, 'BY', 'RU', 'SY'],
				category: 'satellite',
				group: 'vector',
				maxZoom: 18,
				localizedByUrl: true,
				url: 'https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery?language={language}&token={key}',
			},
		},
	},

	openTopoMap: {
		name: 'OpenTopoMap',
		terms: 'https://opentopomap.org/about',
		hosts: ['opentopomap.org', 'mapterhorn.com'],
		permanentCache: true,
		offline: false,
		forbidsPrefetch: false,
		maps: {
			raster: {
				name: 'OpenTopoMap',
				category: 'terrain',
				group: 'tiles',
				maxZoom: 17,
				subdomains: 'abc',
				url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
			},
			vector: {
				name: 'OpenTopoMap Vector (Europe)',
				suspended: true,
				category: 'terrain',
				group: 'vector',
				maxZoom: 19,
				url: '/core/opentopomap.json',
			},
		},
	},

	maptiler: {
		name: 'MapTiler',
		terms: 'https://www.maptiler.com/terms/cloud/',
		hosts: ['maptiler.com'],
		permanentCache: false,
		offline: false,
		forbidsPrefetch: false,
		apiKey: { id: 'maptilerApiKey', url: 'https://cloud.maptiler.com/account/keys' },
		logo: {
			id: 'maptiler',
			src: 'https://api.maptiler.com/resources/logo.svg',
			url: 'https://www.maptiler.com',
			alt: 'MapTiler logo',
			width: 67,
			height: 20,
		},
		maps: {
			hybrid: {
				name: 'MapTiler Hybrid',
				forbiddenIn: US_EMBARGOED,
				category: 'satellite',
				group: 'vector',
				maxZoom: 20,
				url: 'https://api.maptiler.com/maps/{maptilerHybridMapId}/style.json?key={key}',
			},
			topo: {
				name: 'MapTiler Topo',
				category: 'terrain',
				group: 'vector',
				maxZoom: 20,
				url: 'https://api.maptiler.com/maps/topo-v4/style.json?key={key}',
			},
			topoDark: {
				name: 'MapTiler Topo Dark',
				category: 'terrain',
				group: 'vector',
				maxZoom: 20,
				url: 'https://api.maptiler.com/maps/topo-v4-dark/style.json?key={key}',
			},
			outdoor: {
				name: 'MapTiler Outdoor',
				category: 'terrain',
				group: 'tiles',
				maxZoom: 20,
				tileSize: 512,
				url: 'https://api.maptiler.com/maps/outdoor-v4/{z}/{x}/{y}.jpg?key={key}',
			},
		},
	},

	carto: {
		name: 'CARTO',
		terms: 'https://carto.com/legal/basemap-terms/',
		hosts: ['cartocdn.com'],
		permanentCache: false,
		offline: false,
		forbidsPrefetch: false,
		apiKey: { id: 'cartoApiKey', url: 'https://carto.com/basemaps/apikey' },
		maps: {
			positron: {
				name: 'CartoDB Positron',
				forbiddenIn: US_EMBARGOED,
				category: 'maps',
				group: 'tiles',
				maxZoom: 20,
				subdomains: 'abcd',
				url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key={key}',
			},
			dark: {
				name: 'CartoDB Dark',
				forbiddenIn: US_EMBARGOED,
				category: 'maps',
				group: 'tiles',
				maxZoom: 20,
				subdomains: 'abcd',
				url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key={key}',
			},
		},
	},

	osmFrance: {
		name: 'OpenStreetMap France',
		terms: 'https://www.openstreetmap.fr/usage/',
		hosts: ['openstreetmap.fr'],
		permanentCache: true,
		offline: false,
		forbidsPrefetch: true,
		maps: {
			cyclosm: {
				name: 'CyclOSM',
				category: 'specialty',
				group: 'tiles',
				maxZoom: 20,
				subdomains: 'abc',
				url: 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
			},
			humanitarian: {
				name: 'Humanitarian OSM',
				category: 'specialty',
				group: 'tiles',
				maxZoom: 20,
				subdomains: 'abc',
				url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
			},
		},
	},
};

export const BASEMAP_CATEGORIES = ['maps', 'satellite', 'terrain', 'specialty'];

export const BASEMAP_PRIORITY = {
	web: ['Esri Hybrid', 'MapTiler Hybrid', 'OpenFreeMap', 'OpenStreetMap', 'CartoDB Dark'],
	app: ['OpenFreeMap', 'OpenStreetMap', 'MapTiler Hybrid', 'CartoDB Dark'],
};
