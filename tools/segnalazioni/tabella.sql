-- Segnalazioni dal sito. Nessuno la legge o ci scrive da fuori: entra solo la funzione `segnala`, passando da `ricevi`.
create table public.segnalazioni (
  id text primary key check (id ~ '^[a-z0-9]{10,24}$'),
  arrivata timestamptz not null default now(),
  quando timestamptz,
  testo text not null check (length(testo) between 1 and 2000),
  versione text, dispositivo text, schermo text, installato boolean,
  passi jsonb, errori jsonb, stato jsonb,
  img text check (length(img) <= 240000),
  lavoro text not null default 'nuova', nota text
);
create index on public.segnalazioni (arrivata);
alter table public.segnalazioni enable row level security;
revoke all on public.segnalazioni from anon, authenticated;

-- Limiti uguali per tutti, senza salvare indirizzi: 30 all'ora, 100 al giorno, 1000 in tutto (il piano gratuito tiene 500 MB).
create function public.ricevi(m jsonb) returns text language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(727001);
  if exists (select 1 from public.segnalazioni where id = m->>'id') then return 'gia'; end if;
  if (select count(*) from public.segnalazioni where arrivata > now() - interval '1 hour') >= 30
    or (select count(*) from public.segnalazioni where arrivata > now() - interval '1 day') >= 100
    or (select count(*) from public.segnalazioni) >= 1000 then return 'piena'; end if;
  insert into public.segnalazioni (id, quando, testo, versione, dispositivo, schermo, installato, passi, errori, stato, img)
  values (m->>'id', (m->>'quando')::timestamptz, m->>'testo', m->>'versione', m->>'dispositivo', m->>'schermo', (m->>'installato')::boolean, m->'passi', m->'errori', m->'stato', m->>'img');
  return 'ok';
end $$;
revoke all on function public.ricevi(jsonb) from public, anon, authenticated;
grant execute on function public.ricevi(jsonb) to service_role;
grant select, insert on public.segnalazioni to service_role;
