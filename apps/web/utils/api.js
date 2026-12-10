import { SITES } from '@meshcore-map/core/sites';

// The JSON error answer of every API endpoint.
export const fail = (res, status, message) => res.status(status).json({ success: false, status, message });

// The region a request asks for ('pl' or 'all'), or null when it names none of them.
export const getRegion = req => Object.hasOwn(SITES, req.query.region) ? req.query.region : null;
