-- One row per visitor per site per day: daily unique visitors.
CREATE TABLE IF NOT EXISTS daily (
  site TEXT NOT NULL,
  day TEXT NOT NULL,
  vhash TEXT NOT NULL,
  PRIMARY KEY (site, day, vhash)
);

-- One row per visitor per page per day: daily unique visitors of a page.
CREATE TABLE IF NOT EXISTS daily_page (
  site TEXT NOT NULL,
  page TEXT NOT NULL,
  day TEXT NOT NULL,
  vhash TEXT NOT NULL,
  PRIMARY KEY (site, page, day, vhash)
);

-- The first time a visitor reaches a key, with the rank it was given.
-- Keys: "visit" for the site, "page:<path>" for a page, or an event key.
CREATE TABLE IF NOT EXISTS firsts (
  site TEXT NOT NULL,
  key TEXT NOT NULL,
  vhash TEXT NOT NULL,
  rank INTEGER NOT NULL,
  day TEXT NOT NULL,
  PRIMARY KEY (site, key, vhash)
);

-- Running totals of distinct visitors per key.
CREATE TABLE IF NOT EXISTS totals (
  site TEXT NOT NULL,
  key TEXT NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (site, key)
);
