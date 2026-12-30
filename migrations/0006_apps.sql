-- Activity can come from ChatGPT and Slack too. SQLite can't change a check, so the table is copied.
create table activity_new (
  id integer primary key,
  libraryId text not null references library (id) on delete cascade,
  userId text references user (id) on delete set null,
  documentId text references document (id) on delete set null,
  action text not null,
  via text not null check (via in ('website', 'claude', 'chatgpt', 'slack')),
  createdAt text not null
);
insert into activity_new select id, libraryId, userId, documentId, action, via, createdAt from activity;
drop table activity;
alter table activity_new rename to activity;
create index activity_library on activity (libraryId, createdAt);
-- Which Mitra account a Slack user is. Slack's own ids are used because names there can change.
create table slack_link (
  teamId text not null,
  slackUserId text not null,
  userId text not null unique references user (id) on delete cascade,
  createdAt text not null,
  primary key (teamId, slackUserId)
);
create table slack_code (
  userId text primary key references user (id) on delete cascade,
  hash text not null,
  expiresAt text not null
);
