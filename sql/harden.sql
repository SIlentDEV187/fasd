-- Idempotente Härtung. Läuft nach JEDER Migration (scripts/migrate.ts).
-- Annahme: Eigentümer der Tabellen ist die Migrationsrolle; die Anwendung verbindet sich ausschließlich als crm_app/crm_worker (keine Eigentümer, kein BYPASSRLS).

create schema if not exists app;

-- ---------- Mandantenkontext ----------
-- Liefert den Mandanten nur, wenn die gesetzte Benutzeridentität dort eine aktive Mitgliedschaft besitzt.
create or replace function app.current_tenant() returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select m.tenant_id from memberships m join tenants t on t.id = m.tenant_id and t.active
   where m.tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
     and m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
     and m.status = 'active'
   limit 1
$$;

create or replace function app.memberships_of(p_user uuid) returns table (membership_id uuid, tenant_id uuid, tenant_name text)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.id, m.tenant_id, t.name from memberships m join tenants t on t.id = m.tenant_id and t.active
   where m.user_id = p_user and m.status = 'active' and not m.is_system order by m.created_at
$$;

create or replace function app.active_tenants() returns table (tenant_id uuid, system_user_id uuid)
language sql stable security definer set search_path = public, pg_temp as $$ select id, system_user_id from tenants where active $$;

create or replace function app.invitation_by_token(p_hash text) returns table (email text, display_name text, tenant_name text)
language sql stable security definer set search_path = public, pg_temp as $$
  select i.email, i.display_name, t.name from invitations i join tenants t on t.id = i.tenant_id
   where i.token_hash = p_hash and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
$$;

create or replace function app.accept_invitation(p_hash text, p_user uuid, p_email text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare i invitations; mid uuid;
begin
  select * into i from invitations where token_hash = p_hash and accepted_at is null and revoked_at is null and expires_at > now() for update;
  if not found or lower(i.email) <> lower(p_email) then raise exception 'Einladung ungültig oder abgelaufen'; end if;
  insert into memberships (tenant_id, user_id, display_name, email, employee_id, customer_id)
    values (i.tenant_id, p_user, i.display_name, i.email, i.employee_id, i.customer_id)
    on conflict (tenant_id, user_id) do nothing returning id into mid;
  if mid is null then raise exception 'Für diesen Zugang besteht bereits eine Mitgliedschaft'; end if;
  insert into user_roles (tenant_id, membership_id, role_id) values (i.tenant_id, mid, i.role_id);
  update invitations set accepted_at = now() where id = i.id;
  return mid;
end $$;

-- ---------- Hilfstrigger ----------
create or replace function app.touch() returns trigger language plpgsql as $$
begin new.updated_at := clock_timestamp(); new.tenant_id := old.tenant_id; return new; end $$;

create or replace function app.audit() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o jsonb := '{}'; n jsonb := '{}'; diff jsonb := '{}'; k text; r jsonb; act text := lower(tg_op);
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  r := case when tg_op = 'DELETE' then o else n end;
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      continue when k in ('updated_at') or o->k is not distinct from n->k;
      if k ~ '(_enc|token_hash|p256dh|^auth|strokes)$' then diff := diff || jsonb_build_object(k, jsonb_build_array('***','***'));
      else diff := diff || jsonb_build_object(k, jsonb_build_array(o->k, n->k)); end if;
    end loop;
    if diff = '{}' then return null; end if;
    if diff ? 'archived_at' then act := case when n->>'archived_at' is null then 'restore' else 'archive' end; end if;
  end if;
  insert into audit_logs (tenant_id, user_id, action, entity_type, entity_id, changes, context)
  values ((r->>'tenant_id')::uuid, nullif(current_setting('app.user_id', true), '')::uuid, act, tg_table_name, (r->>'id')::uuid, nullif(diff, '{}'), nullif(current_setting('app.context', true), ''));
  return null;
end $$;

-- ---------- Generische Härtung aller Mandantentabellen ----------
do $$
declare t record; f record; no_audit text[] := array['audit_logs','notifications','idempotency_keys','outbox_events','job_runs','automation_runs','number_ranges','push_subscriptions','saved_views'];
begin
  for t in select c.oid, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind = 'r' and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped)
  loop
    execute format('alter table public.%I enable row level security', t.relname);
    execute format('drop policy if exists tenant_isolation on public.%I', t.relname);
    execute format('create policy tenant_isolation on public.%I using (tenant_id = (select app.current_tenant())) with check (tenant_id = (select app.current_tenant()))', t.relname);
    if not exists (select 1 from pg_constraint where conrelid = t.oid and conname = t.relname || '_tenant_fk') then
      execute format('alter table public.%I add constraint %I foreign key (tenant_id) references public.tenants(id)', t.relname, t.relname || '_tenant_fk');
    end if;
    if t.relname <> 'audit_logs' then
      if not exists (select 1 from pg_constraint where conrelid = t.oid and conname = t.relname || '_tenant_id_uq') then
        execute format('alter table public.%I add constraint %I unique (tenant_id, id)', t.relname, t.relname || '_tenant_id_uq');
      end if;
      execute format('drop trigger if exists a_touch on public.%I', t.relname);
      execute format('create trigger a_touch before update on public.%I for each row execute function app.touch()', t.relname);
    end if;
    execute format('drop trigger if exists z_audit on public.%I', t.relname);
    if not t.relname = any(no_audit) then
      execute format('create trigger z_audit after insert or update or delete on public.%I for each row execute function app.audit()', t.relname);
    end if;
  end loop;

  -- Einfache FKs um den Mandanten ergänzen: eine Referenz auf fremde Mandanten ist damit auf DB-Ebene unmöglich.
  for f in select con.conname, con.conrelid::regclass::text as src, src.relname as srcname, dst.relname as dst, a.attname as col, con.confdeltype
             from pg_constraint con join pg_class src on src.oid = con.conrelid join pg_class dst on dst.oid = con.confrelid
             join pg_namespace n on n.oid = src.relnamespace
             join pg_attribute a on a.attrelid = con.conrelid and a.attnum = con.conkey[1]
            where con.contype = 'f' and n.nspname = 'public' and array_length(con.conkey, 1) = 1 and dst.relname <> 'tenants'
              and not exists (select 1 from pg_constraint x where x.conrelid = con.conrelid and x.conname = left(src.relname || '_' || a.attname, 55) || '_tfk')
  loop
    execute format('alter table public.%I add constraint %I foreign key (tenant_id, %I) references public.%I (tenant_id, id) on delete %s',
      f.srcname, left(f.srcname || '_' || f.col, 55) || '_tfk', f.col, f.dst,
      case f.confdeltype when 'c' then 'cascade' when 'n' then format('set null (%I)', f.col) else 'restrict' end);
  end loop;
end $$;

alter table tenants enable row level security;
drop policy if exists tenant_self on tenants;
create policy tenant_self on tenants using (id = (select app.current_tenant())) with check (id = (select app.current_tenant()));

-- ---------- Doppelbuchungsschutz ----------
create or replace function app.assignment_times() returns trigger language plpgsql as $$
declare a appointments;
begin
  select * into a from appointments where id = new.appointment_id;
  new.starts_at := a.starts_at; new.ends_at := a.ends_at; new.blocking := a.status not in ('storniert','ausgefallen');
  return new;
end $$;
drop trigger if exists b_times on assignments;
create trigger b_times before insert or update on assignments for each row execute function app.assignment_times();

create or replace function app.appointment_times_changed() returns trigger language plpgsql as $$
begin update assignments set starts_at = new.starts_at where appointment_id = new.id; return null; end $$;
drop trigger if exists c_sync on appointments;
create trigger c_sync after update of starts_at, ends_at, status on appointments for each row
  when (old.starts_at is distinct from new.starts_at or old.ends_at is distinct from new.ends_at or old.status is distinct from new.status) execute function app.appointment_times_changed();

do $$ declare col text; begin
  foreach col in array array['employee_id','vehicle_id','equipment_id'] loop
    if not exists (select 1 from pg_constraint where conname = 'assignments_no_overlap_' || col) then
      execute format('alter table assignments add constraint %I exclude using gist (tenant_id with =, %I with =, tstzrange(starts_at, ends_at) with &&) where (blocking and %I is not null) deferrable initially immediate', 'assignments_no_overlap_' || col, col, col);
    end if;
  end loop;
  if not exists (select 1 from pg_constraint where conname = 'appointments_range_ck') then alter table appointments add constraint appointments_range_ck check (ends_at > starts_at); end if;
  if not exists (select 1 from pg_constraint where conname = 'assignments_one_resource_ck') then alter table assignments add constraint assignments_one_resource_ck check (num_nonnulls(employee_id, vehicle_id, equipment_id) = 1); end if;
  if not exists (select 1 from pg_constraint where conname = 'payments_positive_ck') then alter table payments add constraint payments_positive_ck check (amount > 0); end if;
  if not exists (select 1 from pg_constraint where conname = 'allocations_positive_ck') then alter table payment_allocations add constraint allocations_positive_ck check (amount > 0); end if;
  if not exists (select 1 from pg_constraint where conname = 'time_entries_range_ck') then alter table time_entries add constraint time_entries_range_ck check (ended_at is null or ended_at >= started_at); end if;
end $$;
-- Höchstens eine laufende Zeitbuchung je Mitarbeiter
create unique index if not exists time_entries_one_running on time_entries (tenant_id, employee_id) where ended_at is null;

-- ---------- Statusverlauf Aufträge ----------
create or replace function app.order_history() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' or old.status is distinct from new.status then
    insert into order_status_history (tenant_id, order_id, from_status, to_status, reason) values (new.tenant_id, new.id, case when tg_op = 'UPDATE' then old.status end, new.status, nullif(current_setting('app.reason', true), ''));
  end if; return null;
end $$;
drop trigger if exists d_history on orders;
create trigger d_history after insert or update on orders for each row execute function app.order_history();

-- ---------- Unveränderlichkeit ----------
create or replace function app.protect_invoice() returns trigger language plpgsql as $$
declare allowed text[] := array['updated_at','status','payment_status','paid','sent_at','disputed','dunning_blocked','portal_visible'];
begin
  if old.status = 'entwurf' then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'DELETE' then raise exception 'Ausgestellte Rechnungen können nicht gelöscht werden' using errcode = 'P0001'; end if;
  if (to_jsonb(new) - allowed) is distinct from (to_jsonb(old) - allowed) then raise exception 'Ausgestellte Rechnungen sind unveränderlich. Bitte Storno oder Korrektur erstellen.' using errcode = 'P0001'; end if;
  if new.status = 'entwurf' or (old.status = 'storniert' and new.status <> 'storniert') then raise exception 'Unzulässiger Rechnungsstatus' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists b_protect on invoices;
create trigger b_protect before update or delete on invoices for each row execute function app.protect_invoice();

create or replace function app.protect_invoice_item() returns trigger language plpgsql as $$
declare s text;
begin
  select status into s from invoices where id = case when tg_op = 'INSERT' then new.invoice_id else old.invoice_id end;
  if s is not null and s <> 'entwurf' then raise exception 'Positionen ausgestellter Rechnungen sind unveränderlich' using errcode = 'P0001'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists b_protect on invoice_items;
create trigger b_protect before insert or update or delete on invoice_items for each row execute function app.protect_invoice_item();

create or replace function app.protect_quote_version() returns trigger language plpgsql as $$
begin
  if old.status in ('entwurf','pruefung','freigegeben') then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'DELETE' then raise exception 'Versendete Angebote können nicht gelöscht werden' using errcode = 'P0001'; end if;
  if (to_jsonb(new) - array['updated_at','status']) is distinct from (to_jsonb(old) - array['updated_at','status']) then raise exception 'Versendete Angebote sind unveränderlich. Bitte neue Version erstellen.' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists b_protect on quote_versions;
create trigger b_protect before update or delete on quote_versions for each row execute function app.protect_quote_version();

create or replace function app.protect_quote_item() returns trigger language plpgsql as $$
declare s text;
begin
  select status into s from quote_versions where id = case when tg_op = 'INSERT' then new.version_id else old.version_id end;
  if s is not null and s not in ('entwurf','pruefung') then raise exception 'Positionen freigegebener Angebote sind unveränderlich' using errcode = 'P0001'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists b_protect on quote_items;
create trigger b_protect before insert or update or delete on quote_items for each row execute function app.protect_quote_item();

create or replace function app.guard_acceptance() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from quotes q join quote_versions v on v.quote_id = q.id and v.version = q.current_version
                  where q.id = new.quote_id and v.id = new.version_id and v.status = 'versendet' and (v.valid_until is null or v.valid_until >= (now() at time zone 'Europe/Berlin')::date)) then
    raise exception 'Nur die aktuelle, versendete und noch gültige Angebotsversion kann angenommen werden' using errcode = 'P0001';
  end if; return new;
end $$;
drop trigger if exists b_guard on quote_acceptances;
create trigger b_guard before insert on quote_acceptances for each row execute function app.guard_acceptance();

create or replace function app.protect_document() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.locked or (old.retention_until is not null and old.retention_until > current_date) then raise exception 'Dokument unterliegt der Aufbewahrungspflicht' using errcode = 'P0001'; end if; return old;
  end if;
  if new.storage_key <> old.storage_key or new.sha256 <> old.sha256 or (old.locked and not new.locked) then raise exception 'Dokumentinhalte sind unveränderlich. Bitte neue Version hochladen.' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists b_protect on documents;
create trigger b_protect before update or delete on documents for each row execute function app.protect_document();

-- ---------- Fortgeschriebene Summen ----------
create or replace function app.apply_stock() returns trigger language plpgsql as $$
begin
  if tg_op <> 'INSERT' then raise exception 'Lagerbewegungen sind unveränderlich. Bitte Gegenbuchung erfassen.' using errcode = 'P0001'; end if;
  if new.kind <> 'umlagerung' then update inventory_items set stock = stock + new.quantity where id = new.item_id; end if;
  return null;
end $$;
drop trigger if exists d_stock on stock_movements;
create trigger d_stock after insert or update or delete on stock_movements for each row execute function app.apply_stock();

create or replace function app.recalc_payments() returns trigger language plpgsql as $$
declare inv uuid := case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end; pay uuid := case when tg_op = 'DELETE' then old.payment_id else new.payment_id end; s numeric; refunds numeric;
begin
  select coalesce(sum(case when p.direction = 'eingang' then a.amount else -a.amount end), 0), coalesce(sum(a.amount) filter (where p.direction = 'rueckzahlung'), 0) into s, refunds
    from payment_allocations a join payments p on p.id = a.payment_id where a.invoice_id = inv;
  update invoices set paid = s, payment_status = case when s = 0 and refunds > 0 then 'erstattet' when s <= 0 then 'offen' when s < gross - prepaid then 'teilbezahlt' when s = gross - prepaid then 'bezahlt' else 'ueberzahlt' end where id = inv;
  update payments set unallocated = amount - (select coalesce(sum(amount), 0) from payment_allocations where payment_id = pay) where id = pay;
  if exists (select 1 from payments where id = pay and unallocated < 0) then raise exception 'Zuordnung übersteigt den Zahlungsbetrag' using errcode = 'P0001'; end if;
  return null;
end $$;
drop trigger if exists d_recalc on payment_allocations;
create trigger d_recalc after insert or update or delete on payment_allocations for each row execute function app.recalc_payments();
create or replace function app.init_unallocated() returns trigger language plpgsql as $$ begin new.unallocated := new.amount; return new; end $$;
drop trigger if exists b_init on payments;
create trigger b_init before insert on payments for each row execute function app.init_unallocated();

-- ---------- Rechte ----------
revoke all on schema public from public;
grant usage on schema public, app to crm_app, crm_worker;
grant select, insert, update, delete on all tables in schema public to crm_app;
grant usage on all sequences in schema public to crm_app;
grant crm_app to crm_worker;
revoke insert, update, delete, truncate on audit_logs from crm_app;
revoke insert, update, delete on order_status_history from crm_app;
revoke insert, delete on tenants from crm_app;
revoke update, delete on stock_movements, access_code_reads, time_corrections, invoice_corrections, quote_acceptances from crm_app;
revoke all on all functions in schema app from public;
grant execute on function app.current_tenant(), app.memberships_of(uuid), app.invitation_by_token(text), app.accept_invitation(text, uuid, text) to crm_app;
grant execute on function app.active_tenants() to crm_worker;
grant execute on function app.touch(), app.audit(), app.assignment_times(), app.appointment_times_changed(), app.order_history(), app.protect_invoice(), app.protect_invoice_item(), app.protect_quote_version(), app.protect_quote_item(), app.guard_acceptance(), app.protect_document(), app.apply_stock(), app.recalc_payments(), app.init_unallocated() to crm_app;
revoke all on schema auth from public;
grant usage on schema auth to crm_auth;
grant select, insert, update, delete on all tables in schema auth to crm_auth;
