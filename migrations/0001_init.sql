-- Notes live only here (D1), never in the git repository.
--
-- A post has two layers:
--   draft_*     what the editor autosaves; never shown publicly
--   published   the snapshot the public site serves (title … body_html), written only on publish
CREATE TABLE posts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT    NOT NULL UNIQUE,
  status        TEXT    NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),

  draft_md      TEXT    NOT NULL DEFAULT '',
  draft_title   TEXT    NOT NULL DEFAULT '',
  draft_updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

  title         TEXT    NOT NULL DEFAULT '',
  summary       TEXT    NOT NULL DEFAULT '',
  tags          TEXT    NOT NULL DEFAULT '[]',
  body_md       TEXT    NOT NULL DEFAULT '',
  body_html     TEXT    NOT NULL DEFAULT '',
  toc           TEXT    NOT NULL DEFAULT '[]',
  reading_min   INTEGER NOT NULL DEFAULT 1,
  published_at  TEXT,
  updated_at    TEXT,

  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX posts_public ON posts (status, published_at DESC);

CREATE TABLE revisions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id    INTEGER NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  body_md    TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX revisions_post ON revisions (post_id, created_at DESC);
