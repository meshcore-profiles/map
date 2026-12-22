import createTimeout from '../../../global/middleware/timeout.js';
import HttpError from '../utils/httpError.js';

export default () => createTimeout({ ms: 15 * 1000, onTimeout: (req, res) => HttpError(res, 503) });
