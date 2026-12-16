-- Contact and custom order messages sent through the MYRIAD website forms.
create table if not exists contact_messages (
  id integer generated always as identity primary key,
  mode text not null default 'contact' check (mode in ('contact', 'order')),
  name text not null,
  email text not null,
  company text,
  inquiry text not null,
  budget text,
  timeline text,
  subject text not null,
  message text not null,
  page text,
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_created_at_idx
  on contact_messages (created_at desc);
