-- Photo files live in Storage; the digest row only keeps a link.
-- Public read so <img> works. No write policies: only the secret key can upload or delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('news-images', 'news-images', true, 512000, array['image/jpeg'])
on conflict (id) do nothing;

alter table public.table_news_digest add column if not exists image_url text;
