-- One person belongs to at most one workspace.
create unique index member_one_workspace on member (userId);

create table workspace_code (
  organizationId text primary key references organization (id) on delete cascade,
  code text not null unique
);

create table join_request (
  id text primary key,
  organizationId text not null references organization (id) on delete cascade,
  userId text not null references user (id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'declined')),
  decidedBy text references user (id) on delete set null,
  decidedAt text,
  createdAt text not null
);
create unique index join_request_one_waiting on join_request (userId) where status = 'waiting';
create index join_request_workspace on join_request (organizationId, status);

create table library (
  id text primary key,
  ownerUserId text unique references user (id) on delete cascade,
  organizationId text unique references organization (id) on delete cascade,
  createdAt text not null,
  check ((ownerUserId is null) <> (organizationId is null))
);

create table document (
  id text primary key,
  libraryId text not null references library (id) on delete cascade,
  title text not null,
  note text not null default '',
  fileKey text not null,
  fileType text not null,
  sizeBytes integer not null,
  textStatus text not null check (textStatus in ('ready', 'no_text', 'failed')),
  audience text not null default 'tags' check (audience in ('tags', 'named_people')),
  documentDate text,
  uploadedBy text references user (id) on delete set null,
  createdAt text not null,
  updatedAt text not null
);
create index document_library on document (libraryId, createdAt);

create table tag (
  id text primary key,
  libraryId text not null references library (id) on delete cascade,
  name text not null collate nocase,
  colour integer not null default 0,
  access text not null default 'restricted' check (access in ('open', 'restricted')),
  labelOwnerId text references member (id) on delete cascade
);
create unique index tag_name on tag (libraryId, coalesce(labelOwnerId, ''), name);

create table document_tag (
  documentId text not null references document (id) on delete cascade,
  tagId text not null references tag (id) on delete cascade,
  addedBy text references user (id) on delete set null,
  primary key (documentId, tagId)
);
create index document_tag_tag on document_tag (tagId);

create table tag_access (
  tagId text not null references tag (id) on delete cascade,
  memberId text not null references member (id) on delete cascade,
  grantedBy text references user (id) on delete set null,
  grantedAt text not null,
  primary key (tagId, memberId)
);

create table document_person (
  documentId text not null references document (id) on delete cascade,
  memberId text not null references member (id) on delete cascade,
  primary key (documentId, memberId)
);

create table passage (
  id integer primary key,
  documentId text not null references document (id) on delete cascade,
  position integer not null,
  page integer,
  heading text not null default '',
  text text not null
);
create index passage_document on passage (documentId, position);
create virtual table passage_search using fts5 (heading, text, content='passage', content_rowid='id', tokenize='porter unicode61');
create trigger passage_added after insert on passage begin
  insert into passage_search (rowid, heading, text) values (new.id, new.heading, new.text);
end;
create trigger passage_removed after delete on passage begin
  insert into passage_search (passage_search, rowid, heading, text) values ('delete', old.id, old.heading, old.text);
end;

create table question (
  id text primary key,
  libraryId text not null references library (id) on delete cascade,
  askedBy text not null references user (id) on delete cascade,
  question text not null,
  reply text,
  status text not null default 'open' check (status in ('open', 'answered')),
  createdAt text not null
);

create table activity (
  id integer primary key,
  libraryId text not null references library (id) on delete cascade,
  userId text references user (id) on delete set null,
  documentId text references document (id) on delete set null,
  action text not null,
  via text not null check (via in ('website', 'claude')),
  createdAt text not null
);
create index activity_library on activity (libraryId, createdAt);
