-- One row per visitor per site per day. A visitor is a daily hash, see dayHash in src/index.js.
CREATE TABLE IF NOT EXISTS daily (
  site TEXT NOT NULL,
  day TEXT NOT NULL,
  vhash TEXT NOT NULL,
  PRIMARY KEY (site, day, vhash)
);

-- One row per visitor per page per day.
CREATE TABLE IF NOT EXISTS daily_page (
  site TEXT NOT NULL,
  page TEXT NOT NULL,
  day TEXT NOT NULL,
  vhash TEXT NOT NULL,
  PRIMARY KEY (site, page, day, vhash)
);

-- One row per visitor per event key per day, so an event is counted once a day per visitor.
CREATE TABLE IF NOT EXISTS daily_event (
  site TEXT NOT NULL,
  key TEXT NOT NULL,
  day TEXT NOT NULL,
  vhash TEXT NOT NULL,
  PRIMARY KEY (site, key, day, vhash)
);

-- Running totals. "visit" and "page:<path>" sum daily visitors; event keys count first arrivals.
CREATE TABLE IF NOT EXISTS totals (
  site TEXT NOT NULL,
  key TEXT NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (site, key)
);

DROP TABLE IF EXISTS firsts;
