import { useCallback } from 'react';
import { getApiBase } from '../config';
import { useCopy } from './useCopy';

export const useShareLink = () => {
	const copy = useCopy();

	return useCallback((query, message) => copy(`${getApiBase()}/?${query}`, message), [copy]);
};
