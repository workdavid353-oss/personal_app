-- These let anyone with the public key read and change every user's tasks.
-- "todos: user owns rows" stays, so each signed-in user keeps full access to their own.
drop policy if exists "allow read todos"   on public.table_todos;
drop policy if exists "allow insert todos" on public.table_todos;
drop policy if exists "allow update todos" on public.table_todos;
drop policy if exists "allow delete todos" on public.table_todos;
