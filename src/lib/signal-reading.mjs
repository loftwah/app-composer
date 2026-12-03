export const signalRoomPath = "/activity/portfolio/room";

/**
 * @param {string} project
 * @param {{from: string, to: string}} period
 * @param {string} [metric]
 * @param {string} [date]
 */
export function signalReadingPath(project, period, metric, date) {
  const params = new URLSearchParams({ project, from: period.from, to: period.to });
  if (metric && date) {
    params.set("metric", metric);
    params.set("date", date);
  }
  return signalRoomPath + "?" + params;
}
