-- One row per visitor per site per day. A visitor is a daily hash, see dayHash in src/index.js.
CREATE TABLE IF NOT EXISTS daily (
  site TEXT NOT NULL,
  day TEXT NOT NULL,
  vhash TEXT NOT NULL,
  PRIMARY KEY (site, day, vhash)
);

-- Running totals. The "visit" row of a site sums its daily visitors.
CREATE TABLE IF NOT EXISTS totals (
  site TEXT NOT NULL,
  key TEXT NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (site, key)
);

DROP TABLE IF EXISTS firsts;
DROP TABLE IF EXISTS daily_page;
DROP TABLE IF EXISTS daily_event;
DELETE FROM totals WHERE key <> 'visit';
