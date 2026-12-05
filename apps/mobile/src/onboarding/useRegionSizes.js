import { useEffect, useState } from 'react';
import { formatBytes } from '@meshcore-map/core/node-utils';
import { API_BASE } from '../config';
import { fetchRegionInfo } from '../data/nodesRepository';
import { useI18n } from '../i18n';

export const REGIONS = ['pl', 'all'];

// What each node set transfers and what it takes on the phone once unpacked, as the server reports it: { pl: { transfer, stored }, all }.
// "unknown size" until known.
export const useRegionSizes = () => {
	const { t } = useI18n();
	const [sizes, setSizes] = useState({});

	useEffect(() => {
		let canceled = false;
		REGIONS.forEach(region => fetchRegionInfo(API_BASE, region)
			.then(info => !canceled && setSizes(current => ({ ...current, [region]: info })))
			.catch(err => console.warn('Size of the node set unknown:', err.message)));

		return () => {
			canceled = true;
		};
	}, []);

	const text = bytes => bytes ? t('map:size.about', { size: formatBytes(bytes) }) : t('map:size.unknown');

	return Object.fromEntries(REGIONS.map(region => [region, { transfer: text(sizes[region]?.bytes), stored: text(sizes[region]?.dataBytes) }]));
};
