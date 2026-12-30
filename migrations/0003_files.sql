-- Files live in the database, in pieces, because one row can hold at most 2 MB.
alter table document drop column fileKey;
alter table document add column complete integer not null default 0;

create table file_part (
  documentId text not null references document (id) on delete cascade,
  position integer not null,
  data blob not null,
  primary key (documentId, position)
);
