/**
 * The bulb's search, and the editor's check, off the main thread (see
 * `askHint` and `checkGrid` in live.js): on a low-end phone they can take a
 * couple of seconds, and the screen must keep drawing while they do.
 */

import { searchFrom, gridVerdict, searchNew, gridVerdictNew } from './live.js';

// `globalThis` is the worker's `self`, and still a name Node knows when the
// module checks (tools/check.mjs) import it outside a worker.
globalThis.onmessage = ({ data }) => {
  const task = { grid: gridVerdict, hintNew: searchNew, gridNew: gridVerdictNew }[data.task] || searchFrom;
  globalThis.postMessage({ job: data.job, result: task(data.ctx, data.state) });
};
