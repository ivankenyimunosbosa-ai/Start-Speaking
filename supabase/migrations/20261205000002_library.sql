-- Start Speaking — technical library for RAG (P1)
-- Requires the pgvector extension (available in Supabase: schema `extensions`).
-- Embedding size 768 is a placeholder: set it to the dimension of the chosen
-- embedding model BEFORE ingesting documents (changing it later means re-embedding).

create extension if not exists vector with schema extensions;

create table public.technical_sources (
  id             uuid primary key default gen_random_uuid(),
  publisher      text not null,                 -- manufacturer or official body
  kind           text not null check (kind in ('manufacturer', 'official_body', 'academic', 'glossary', 'other')),
  website        text,
  usage_rights   text not null,                 -- licence / terms reviewed by a person
  created_at     timestamptz not null default now()
);

create table public.technical_documents (
  id              uuid primary key default gen_random_uuid(),
  source_id       uuid not null references public.technical_sources (id),
  specialty_id    smallint not null references public.specialties (id),
  category        text not null,                -- e.g. 'ro_membranes', 'pumps'
  equipment       text,
  concept         text,
  title           text not null,
  url             text,
  doc_type        text not null check (doc_type in ('catalogue', 'datasheet', 'manual', 'article', 'glossary', 'standard_summary', 'educational')),
  language        text not null default 'en',
  version         text,
  published_at    date,
  ingested_at     timestamptz not null default now(),
  review_status   text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected')),
  usage_rights_ok boolean not null default false
);
create index technical_documents_specialty_idx on public.technical_documents (specialty_id, category);

create table public.document_chunks (
  id           bigint generated always as identity primary key,
  document_id  uuid not null references public.technical_documents (id) on delete cascade,
  position     integer not null,
  content      text not null,
  embedding    extensions.vector(768),
  metadata     jsonb not null default '{}',
  unique (document_id, position)
);
create index document_chunks_embedding_idx on public.document_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

-- Sources cited in a session (shown in the summary).
create table public.session_sources (
  session_id  uuid not null references public.sessions (id) on delete cascade,
  chunk_id    bigint not null references public.document_chunks (id) on delete cascade,
  primary key (session_id, chunk_id)
);

alter table public.technical_sources   enable row level security;
alter table public.technical_documents enable row level security;
alter table public.document_chunks     enable row level security;
alter table public.session_sources     enable row level security;

-- Only reviewed documents with cleared usage rights are visible.
create policy "read approved documents" on public.technical_documents for select to authenticated
  using (review_status = 'approved' and usage_rights_ok);
create policy "read sources" on public.technical_sources for select to authenticated using (true);
create policy "read approved chunks" on public.document_chunks for select to authenticated
  using (exists (select 1 from public.technical_documents d
                 where d.id = document_id and d.review_status = 'approved' and d.usage_rights_ok));
create policy "read own session sources" on public.session_sources for select to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = (select auth.uid())));

revoke all on public.technical_sources, public.technical_documents,
  public.document_chunks, public.session_sources from anon, authenticated;
grant select on public.technical_sources, public.technical_documents,
  public.document_chunks, public.session_sources to authenticated;
