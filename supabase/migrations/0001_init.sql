-- =====================================================================
-- 구분회계 시스템 초기 스키마
-- Supabase SQL Editor 또는 `supabase db push` 로 실행
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 열거형
-- ---------------------------------------------------------------------
create type public.user_role as enum ('admin', 'accountant', 'viewer');
create type public.segment_kind as enum ('business', 'common');
create type public.account_type as enum ('asset', 'liability', 'equity', 'revenue', 'expense');
create type public.period_status as enum ('open', 'closed');
create type public.entry_status as enum ('draft', 'posted');
create type public.entry_source as enum ('manual', 'import', 'allocation');
create type public.allocation_basis as enum ('headcount', 'revenue', 'asset', 'direct_cost', 'area', 'manual');

-- ---------------------------------------------------------------------
-- 공통 함수
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 사용자 프로필 / 권한
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  role public.user_role not null default 'viewer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- 최초 가입자는 admin, 이후 가입자는 viewer
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_role public.user_role := 'viewer';
begin
  if not exists (select 1 from public.profiles) then
    v_role := 'admin';
  end if;
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)), v_role);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.current_user_role()
returns public.user_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean language sql stable as $$
  select coalesce(public.current_user_role() = 'admin', false);
$$;

create or replace function public.can_write()
returns boolean language sql stable as $$
  select coalesce(public.current_user_role() in ('admin', 'accountant'), false);
$$;

-- 일반 사용자는 자기 role 을 바꿀 수 없음.
-- auth.uid() 가 없는 경우(SQL Editor, service_role 등 신뢰된 서버 컨텍스트)는 허용한다.
-- 관리자가 실수로 스스로의 권한을 내려 잠기더라도 SQL Editor 에서 복구할 수 있어야 하기 때문이다.
-- 일반 사용자 경로는 RLS 정책이 이미 차단한다.
create or replace function public.guard_profile_role()
returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception '권한(role)은 관리자만 변경할 수 있습니다.';
  end if;
  return new;
end $$;

create trigger trg_profiles_role_guard before update on public.profiles
  for each row execute function public.guard_profile_role();

-- ---------------------------------------------------------------------
-- 구분회계 단위
-- ---------------------------------------------------------------------
create table public.segments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  kind public.segment_kind not null default 'business',
  description text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_segments_updated before update on public.segments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 회계기간 (월 단위)
-- ---------------------------------------------------------------------
create table public.fiscal_periods (
  id uuid primary key default gen_random_uuid(),
  fiscal_year int not null,
  period_no int not null check (period_no between 1 and 12),
  start_date date not null,
  end_date date not null,
  status public.period_status not null default 'open',
  closed_at timestamptz,
  closed_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (fiscal_year, period_no),
  check (start_date <= end_date)
);

-- ---------------------------------------------------------------------
-- 배부기준
-- ---------------------------------------------------------------------
create table public.allocation_rules (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  basis public.allocation_basis not null default 'manual',
  description text,
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_allocation_rules_updated before update on public.allocation_rules
  for each row execute function public.set_updated_at();

-- 기본 배부기준은 하나만
create unique index allocation_rules_single_default on public.allocation_rules (is_default) where is_default;

-- 배부비율 (fiscal_year = 0 이면 모든 연도 기본값)
create table public.allocation_ratios (
  id uuid primary key default gen_random_uuid(),
  rule_id uuid not null references public.allocation_rules (id) on delete cascade,
  fiscal_year int not null default 0,
  segment_id uuid not null references public.segments (id) on delete cascade,
  driver_value numeric(18, 4) not null default 0 check (driver_value >= 0),
  note text,
  updated_at timestamptz not null default now(),
  unique (rule_id, fiscal_year, segment_id)
);
create trigger trg_allocation_ratios_updated before update on public.allocation_ratios
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 계정과목
-- ---------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  type public.account_type not null,
  category text,                       -- 보고서 소계 그룹 (예: 매출액, 판매비와관리비)
  allocation_rule_id uuid references public.allocation_rules (id) on delete set null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_accounts_updated before update on public.accounts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 배부 실행 이력
-- ---------------------------------------------------------------------
create table public.allocation_runs (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.fiscal_periods (id) on delete cascade,
  run_at timestamptz not null default now(),
  run_by uuid references auth.users (id),
  status text not null default 'completed' check (status in ('completed', 'reversed')),
  reversed_at timestamptz,
  note text,
  summary jsonb not null default '{}'::jsonb
);

-- ---------------------------------------------------------------------
-- 전표
-- ---------------------------------------------------------------------
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  entry_no bigint generated always as identity,
  entry_date date not null,
  period_id uuid not null references public.fiscal_periods (id),
  description text,
  source public.entry_source not null default 'manual',
  status public.entry_status not null default 'draft',
  allocation_run_id uuid references public.allocation_runs (id) on delete set null,
  created_by uuid references auth.users (id),
  posted_at timestamptz,
  posted_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index journal_entries_period_idx on public.journal_entries (period_id);
create index journal_entries_date_idx on public.journal_entries (entry_date);
create trigger trg_journal_entries_updated before update on public.journal_entries
  for each row execute function public.set_updated_at();

create table public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.journal_entries (id) on delete cascade,
  line_no int not null default 1,
  account_id uuid not null references public.accounts (id),
  segment_id uuid not null references public.segments (id),
  debit numeric(18, 0) not null default 0 check (debit >= 0),
  credit numeric(18, 0) not null default 0 check (credit >= 0),
  memo text,
  check (not (debit > 0 and credit > 0))
);
create index journal_lines_entry_idx on public.journal_lines (entry_id);
create index journal_lines_account_idx on public.journal_lines (account_id);
create index journal_lines_segment_idx on public.journal_lines (segment_id);

alter table public.allocation_runs
  add column entry_id uuid references public.journal_entries (id) on delete set null;

-- ---------------------------------------------------------------------
-- 무결성 트리거: 마감된 기간 / 승인된 전표 보호
-- ---------------------------------------------------------------------
create or replace function public.assert_period_open(p_period_id uuid)
returns void language plpgsql as $$
declare v_status public.period_status;
begin
  select status into v_status from public.fiscal_periods where id = p_period_id;
  if v_status = 'closed' then
    raise exception '마감된 회계기간입니다. 마감을 해제한 후 수정하세요.';
  end if;
end $$;

create or replace function public.guard_journal_entry()
returns trigger language plpgsql as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.assert_period_open(new.period_id);
    -- 전표일자가 회계기간 범위 안에 있어야 함
    if not exists (
      select 1 from public.fiscal_periods
      where id = new.period_id and new.entry_date between start_date and end_date
    ) then
      raise exception '전표일자가 회계기간 범위를 벗어났습니다.';
    end if;
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.assert_period_open(old.period_id);
  end if;
  if tg_op = 'DELETE' then
    -- 승인된 전표는 승인취소(또는 배부취소) 후에만 삭제 가능
    if old.status = 'posted' and current_setting('app.allow_posted_edit', true) is distinct from 'on' then
      raise exception '승인된 전표는 삭제할 수 없습니다. 승인을 취소한 후 삭제하세요.';
    end if;
    return old;
  end if;
  return new;
end $$;

create trigger trg_journal_entry_guard
  before insert or update or delete on public.journal_entries
  for each row execute function public.guard_journal_entry();

create or replace function public.guard_journal_line()
returns trigger language plpgsql as $$
declare
  v_entry public.journal_entries%rowtype;
  v_id uuid := coalesce(new.entry_id, old.entry_id);
begin
  select * into v_entry from public.journal_entries where id = v_id;
  if not found then
    -- 부모 전표가 이미 삭제된 경우(cascade) 그대로 진행
    if tg_op = 'DELETE' then return old; end if;
    raise exception '전표를 찾을 수 없습니다.';
  end if;
  perform public.assert_period_open(v_entry.period_id);
  if v_entry.status = 'posted' and current_setting('app.allow_posted_edit', true) is distinct from 'on' then
    raise exception '승인된 전표의 분개는 수정할 수 없습니다. 승인을 취소한 후 수정하세요.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger trg_journal_line_guard
  before insert or update or delete on public.journal_lines
  for each row execute function public.guard_journal_line();

-- ---------------------------------------------------------------------
-- 전표 승인 / 승인취소
-- ---------------------------------------------------------------------
create or replace function public.post_entry(p_entry_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_debit numeric; v_credit numeric; v_cnt int;
begin
  if not public.can_write() then raise exception '권한이 없습니다.'; end if;
  select coalesce(sum(debit), 0), coalesce(sum(credit), 0), count(*)
    into v_debit, v_credit, v_cnt
  from public.journal_lines where entry_id = p_entry_id;
  if v_cnt = 0 then raise exception '분개 라인이 없는 전표는 승인할 수 없습니다.'; end if;
  if v_debit <> v_credit then
    raise exception '차변(%)과 대변(%)이 일치하지 않습니다.', v_debit, v_credit;
  end if;
  update public.journal_entries
     set status = 'posted', posted_at = now(), posted_by = auth.uid()
   where id = p_entry_id and status = 'draft';
end $$;

create or replace function public.unpost_entry(p_entry_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_source public.entry_source;
begin
  if not public.can_write() then raise exception '권한이 없습니다.'; end if;
  select source into v_source from public.journal_entries where id = p_entry_id;
  if v_source = 'allocation' then
    raise exception '배부 전표는 배부 취소 기능으로 처리하세요.';
  end if;
  update public.journal_entries
     set status = 'draft', posted_at = null, posted_by = null
   where id = p_entry_id and status = 'posted';
end $$;

-- ---------------------------------------------------------------------
-- 회계기간 마감 / 해제
-- ---------------------------------------------------------------------
create or replace function public.close_period(p_period_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_draft int;
begin
  if not public.can_write() then raise exception '권한이 없습니다.'; end if;
  select count(*) into v_draft from public.journal_entries
   where period_id = p_period_id and status = 'draft';
  if v_draft > 0 then
    raise exception '미승인(임시) 전표가 % 건 있어 마감할 수 없습니다.', v_draft;
  end if;
  update public.fiscal_periods
     set status = 'closed', closed_at = now(), closed_by = auth.uid()
   where id = p_period_id;
end $$;

create or replace function public.reopen_period(p_period_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '마감 해제는 관리자만 가능합니다.'; end if;
  update public.fiscal_periods
     set status = 'open', closed_at = null, closed_by = null
   where id = p_period_id;
end $$;

-- ---------------------------------------------------------------------
-- 공통비 배부 취소
-- ---------------------------------------------------------------------
create or replace function public.reverse_allocation(p_run_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_run public.allocation_runs%rowtype;
begin
  if not public.can_write() then raise exception '권한이 없습니다.'; end if;
  select * into v_run from public.allocation_runs where id = p_run_id;
  if not found then raise exception '배부 이력을 찾을 수 없습니다.'; end if;
  if v_run.status = 'reversed' then return; end if;
  perform public.assert_period_open(v_run.period_id);
  perform set_config('app.allow_posted_edit', 'on', true);
  if v_run.entry_id is not null then
    delete from public.journal_entries where id = v_run.entry_id;
  end if;
  perform set_config('app.allow_posted_edit', 'off', true);
  update public.allocation_runs
     set status = 'reversed', reversed_at = now(), entry_id = null
   where id = p_run_id;
end $$;

-- ---------------------------------------------------------------------
-- 공통비 배부 실행
--   공통(kind = common) 단위에 집계된 수익·비용 계정 잔액을
--   계정별 배부기준(없으면 기본 배부기준)에 따라 사업 단위로 배부
-- ---------------------------------------------------------------------
create or replace function public.run_allocation(p_period_id uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_period public.fiscal_periods%rowtype;
  v_run_id uuid;
  v_entry_id uuid;
  v_default_rule uuid;
  v_line_no int := 0;
  v_acct_cnt int := 0;
  v_total numeric := 0;
  v_year int;
  v_total_driver numeric;
  v_remaining numeric;
  v_alloc numeric;
  v_run record;
  v_acct record;
  v_seg record;
begin
  if not public.can_write() then raise exception '권한이 없습니다.'; end if;

  select * into v_period from public.fiscal_periods where id = p_period_id;
  if not found then raise exception '회계기간을 찾을 수 없습니다.'; end if;
  if v_period.status = 'closed' then raise exception '마감된 회계기간입니다.'; end if;

  -- 기존 배부 취소 (재실행)
  for v_run in select id from public.allocation_runs where period_id = p_period_id and status = 'completed' loop
    perform public.reverse_allocation(v_run.id);
  end loop;

  select id into v_default_rule from public.allocation_rules where is_default and is_active limit 1;

  insert into public.allocation_runs (period_id, run_by, note)
  values (p_period_id, auth.uid(), p_note)
  returning id into v_run_id;

  insert into public.journal_entries (entry_date, period_id, description, source, status, created_by, allocation_run_id)
  values (v_period.end_date, p_period_id,
          format('%s년 %s월 공통비 배부', v_period.fiscal_year, v_period.period_no),
          'allocation', 'draft', auth.uid(), v_run_id)
  returning id into v_entry_id;

  for v_acct in
    select jl.account_id,
           jl.segment_id as common_segment_id,
           a.code, a.name,
           coalesce(a.allocation_rule_id, v_default_rule) as rule_id,
           sum(jl.debit) - sum(jl.credit) as net
      from public.journal_lines jl
      join public.journal_entries je on je.id = jl.entry_id
      join public.segments sg on sg.id = jl.segment_id
      join public.accounts a on a.id = jl.account_id
     where je.period_id = p_period_id
       and je.status = 'posted'
       and je.source <> 'allocation'
       and sg.kind = 'common'
       and a.type in ('revenue', 'expense')
     group by jl.account_id, jl.segment_id, a.code, a.name, a.allocation_rule_id
    having sum(jl.debit) - sum(jl.credit) <> 0
     order by a.code
  loop
    if v_acct.rule_id is null then
      raise exception '계정 [%] % 에 적용할 배부기준이 없습니다. 계정과목에 배부기준을 지정하거나 기본 배부기준을 설정하세요.',
        v_acct.code, v_acct.name;
    end if;

    -- 연도별 비율이 있으면 사용, 없으면 기본(fiscal_year = 0) 비율
    v_year := v_period.fiscal_year;
    select sum(ar.driver_value) into v_total_driver
      from public.allocation_ratios ar
      join public.segments sg on sg.id = ar.segment_id
     where ar.rule_id = v_acct.rule_id and ar.fiscal_year = v_year
       and sg.kind = 'business' and sg.is_active;
    if coalesce(v_total_driver, 0) = 0 then
      v_year := 0;
      select sum(ar.driver_value) into v_total_driver
        from public.allocation_ratios ar
        join public.segments sg on sg.id = ar.segment_id
       where ar.rule_id = v_acct.rule_id and ar.fiscal_year = 0
         and sg.kind = 'business' and sg.is_active;
    end if;
    if coalesce(v_total_driver, 0) = 0 then
      raise exception '계정 [%] % 의 배부기준에 배부비율(기준값)이 등록되어 있지 않습니다.',
        v_acct.code, v_acct.name;
    end if;

    v_remaining := v_acct.net;
    v_acct_cnt := v_acct_cnt + 1;
    v_total := v_total + abs(v_acct.net);

    for v_seg in
      select ar.segment_id, ar.driver_value,
             row_number() over (order by ar.driver_value desc, sg.sort_order, sg.code) as rn,
             count(*) over () as cnt
        from public.allocation_ratios ar
        join public.segments sg on sg.id = ar.segment_id
       where ar.rule_id = v_acct.rule_id and ar.fiscal_year = v_year
         and sg.kind = 'business' and sg.is_active and ar.driver_value > 0
    loop
      if v_seg.rn = v_seg.cnt then
        v_alloc := v_remaining;              -- 마지막 단위에 단수차 반영
      else
        v_alloc := round(v_acct.net * v_seg.driver_value / v_total_driver);
      end if;
      v_remaining := v_remaining - v_alloc;
      if v_alloc <> 0 then
        v_line_no := v_line_no + 1;
        insert into public.journal_lines (entry_id, line_no, account_id, segment_id, debit, credit, memo)
        values (v_entry_id, v_line_no, v_acct.account_id, v_seg.segment_id,
                greatest(v_alloc, 0), greatest(-v_alloc, 0), '공통비 배부');
      end if;
    end loop;

    -- 공통 단위 상계 라인
    v_line_no := v_line_no + 1;
    insert into public.journal_lines (entry_id, line_no, account_id, segment_id, debit, credit, memo)
    values (v_entry_id, v_line_no, v_acct.account_id, v_acct.common_segment_id,
            greatest(-v_acct.net, 0), greatest(v_acct.net, 0), '공통비 배부 대체');
  end loop;

  if v_line_no = 0 then
    delete from public.journal_entries where id = v_entry_id;
    v_entry_id := null;
  else
    update public.journal_entries
       set status = 'posted', posted_at = now(), posted_by = auth.uid()
     where id = v_entry_id;
  end if;

  update public.allocation_runs
     set entry_id = v_entry_id,
         summary = jsonb_build_object(
           'account_count', v_acct_cnt,
           'line_count', v_line_no,
           'total_amount', v_total)
   where id = v_run_id;

  return v_run_id;
end $$;

-- ---------------------------------------------------------------------
-- 보고서용 뷰: 승인 전표 기준 기간·단위·계정별 집계
-- ---------------------------------------------------------------------
create or replace view public.v_segment_balances
with (security_invoker = true) as
select fp.id as period_id,
       fp.fiscal_year,
       fp.period_no,
       jl.segment_id,
       jl.account_id,
       je.source,
       sum(jl.debit)::numeric(18, 0) as debit,
       sum(jl.credit)::numeric(18, 0) as credit
  from public.journal_lines jl
  join public.journal_entries je on je.id = jl.entry_id
  join public.fiscal_periods fp on fp.id = je.period_id
 where je.status = 'posted'
 group by fp.id, fp.fiscal_year, fp.period_no, jl.segment_id, jl.account_id, je.source;

-- 전표 목록용 뷰 (합계 포함)
create or replace view public.v_journal_entry_totals
with (security_invoker = true) as
select je.id,
       coalesce(sum(jl.debit), 0)::numeric(18, 0) as total_debit,
       coalesce(sum(jl.credit), 0)::numeric(18, 0) as total_credit,
       count(jl.id) as line_count
  from public.journal_entries je
  left join public.journal_lines jl on jl.entry_id = je.id
 group by je.id;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.segments enable row level security;
alter table public.fiscal_periods enable row level security;
alter table public.allocation_rules enable row level security;
alter table public.allocation_ratios enable row level security;
alter table public.accounts enable row level security;
alter table public.allocation_runs enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;

-- profiles
create policy "profiles read" on public.profiles for select to authenticated using (true);
create policy "profiles update self or admin" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy "profiles delete admin" on public.profiles for delete to authenticated using (public.is_admin());

-- 마스터/거래 테이블: 로그인 사용자 조회, 회계담당 이상 쓰기
do $$
declare t text;
begin
  foreach t in array array['segments', 'fiscal_periods', 'allocation_rules', 'allocation_ratios',
                           'accounts', 'allocation_runs', 'journal_entries', 'journal_lines']
  loop
    execute format('create policy "%s read" on public.%I for select to authenticated using (true);', t, t);
    execute format('create policy "%s insert" on public.%I for insert to authenticated with check (public.can_write());', t, t);
    execute format('create policy "%s update" on public.%I for update to authenticated using (public.can_write()) with check (public.can_write());', t, t);
    execute format('create policy "%s delete" on public.%I for delete to authenticated using (public.can_write());', t, t);
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
grant select on public.v_segment_balances, public.v_journal_entry_totals to authenticated;
