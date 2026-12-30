-- One-time codes that set a new password. Only a fingerprint of each code is kept.
create table reset_code (
  userId text not null references user (id) on delete cascade,
  kind text not null check (kind in ('own', 'admin')),
  hash text not null,
  expiresAt text,
  createdAt text not null,
  primary key (userId, kind)
);
