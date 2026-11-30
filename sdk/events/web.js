// The session report in the browser: the pure report with the browser's
// clock. The report stays on the device; the UI offers it as a download.

import { createReportState, summarize, trackReport, reportToJson, reportToCsv } from './core/report.js';
import { describeValue } from './core/describe.js';

/**
 * @typedef {object} SessionReport
 * @property {() => Promise<void>} start  Starts a new report and records its events.
 * @property {() => void} stop  Stops recording. The report so far stays readable.
 * @property {() => import('./core/report.js').Report} getReport  The report so far.
 * @property {() => string} toJson  The report as JSON, with the time it was made.
 * @property {() => string} toCsv  The report as CSV: the scenes table, an empty line and the timeline table.
 */

/**
 * Creates the session report. It records nothing until start().
 * @param {{ events: import('./core/bus.js').Events }} options
 * @returns {SessionReport}
 */
export function createSessionReport({ events } = /** @type {any} */ ({})) {
  if (!events || typeof events.on !== 'function') {
    throw new TypeError(`createSessionReport({ events }): events is ${describeValue(events)}, not an events bus. Pass the bus that createEvents() returns.`);
  }
  const now = () => performance.now();
  let tracker = null;
  const getReport = () => (tracker ? tracker.getReport() : summarize(createReportState(), 0));

  return {
    start() {
      tracker?.stop();
      tracker = trackReport({ events, now });
      return Promise.resolve();
    },
    stop() {
      tracker?.stop();
    },
    getReport,
    toJson: () => reportToJson(getReport(), new Date().toISOString()),
    toCsv: () => reportToCsv(getReport()),
  };
}
