-- These let anyone with the public key read and change every saved link, including usernames and passwords.
-- "links: user owns rows" and "links_group: user owns rows" stay, so each signed-in user keeps full access to their own.
drop policy if exists "SelectTable_links_for_all" on public.table_links;
drop policy if exists "allow insert links" on public.table_links;
drop policy if exists "allow update links" on public.table_links;
drop policy if exists "allow delete links" on public.table_links;
drop policy if exists "select_for_links"    on public.table_links_group;
drop policy if exists "allow insert groups" on public.table_links_group;
drop policy if exists "allow update groups" on public.table_links_group;
drop policy if exists "allow delete groups" on public.table_links_group;
