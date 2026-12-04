import { getCachedNodes } from '../../../global/services/nodeCache.js';
import { createNodeBundles } from '../utils/nodeBundles.js';

export default createNodeBundles(getCachedNodes);
