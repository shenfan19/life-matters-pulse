-- One row per visitor per site per day. A visitor is a daily hash, see dayHash in src/index.js.
-- Rows are kept for today and yesterday only; a daily scheduled job deletes older ones.
CREATE TABLE IF NOT EXISTS daily (
  site TEXT NOT NULL,
  day TEXT NOT NULL,
  vhash TEXT NOT NULL,
  PRIMARY KEY (site, day, vhash)
);

-- Distinct visitors per site per day. This is the history the admin page reads.
CREATE TABLE IF NOT EXISTS daycount (
  site TEXT NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (site, day)
);

-- Running totals. The "visit" row of a site sums its daily visitors.
CREATE TABLE IF NOT EXISTS totals (
  site TEXT NOT NULL,
  key TEXT NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (site, key)
);

-- Rebuild the counts of every day whose hashes are still present. Safe to run again: days whose hashes
-- were already deleted keep their stored count.
INSERT OR REPLACE INTO daycount (site, day, n) SELECT site, day, COUNT(*) FROM daily GROUP BY site, day;

DROP TABLE IF EXISTS firsts;
DROP TABLE IF EXISTS daily_page;
DROP TABLE IF EXISTS daily_event;
DELETE FROM totals WHERE key <> 'visit';
