-- Short answers in Slack, written by Cloudflare's AI. Off until the library's owner or an admin turns them on.
alter table library add column shortAnswers integer not null default 0;
-- Counting one person's answers today.
create index activity_person on activity (userId, createdAt);
