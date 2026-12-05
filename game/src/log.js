// log.js — the discovery log: every find is timestamped and kept, newest
// last, so the judge can read what this run actually found. The log is the
// game's memory: it is what the Ark pays for.

export function createLog() {
  return { entries: [] };
}

// missionTime is seconds since launch; the log stamps T+MM:SS.
export function logEntry(log, missionTime, text, kind) {
  const m = Math.floor(missionTime / 60);
  const s = Math.floor(missionTime % 60);
  const stamp = `T+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  log.entries.push({ stamp, text, kind: kind || 'info' });
  if (log.entries.length > 40) log.entries.shift();
  return log.entries[log.entries.length - 1];
}

export function lastEntries(log, n) {
  return log.entries.slice(-n);
}
