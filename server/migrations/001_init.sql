-- Brindo · esquema inicial
-- Importes en céntimos (integer). Fechas en timestamptz. Todo con claves foráneas e índices.

create table islands (
  id smallserial primary key,
  slug text not null unique,
  name text not null,
  sort smallint not null default 0,
  active boolean not null default true
);

create table municipalities (
  id serial primary key,
  island_id smallint not null references islands(id) on delete restrict,
  slug text not null,
  name text not null,
  active boolean not null default true,
  unique (island_id, slug)
);
create index municipalities_island_idx on municipalities(island_id);

create table categories (
  id serial primary key,
  parent_id integer references categories(id) on delete restrict,
  slug text not null unique,
  name text not null,
  sort smallint not null default 0,
  active boolean not null default true
);
create index categories_parent_idx on categories(parent_id);

-- ---------- usuarios y acceso ----------
create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text not null,
  full_name text not null,
  phone text,
  account_type text not null default 'person' check (account_type in ('person','company')),
  island_id smallint references islands(id),
  municipality_id integer references municipalities(id),
  status text not null default 'active' check (status in ('active','blocked','deactivated')),
  must_change_password boolean not null default false,
  email_verified_at timestamptz,
  mfa_enabled boolean not null default false,
  mfa_secret_enc text,
  failed_logins integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  referred_by_user_id uuid references users(id) on delete set null,
  is_demo boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index users_email_uq on users (lower(email));
create index users_status_idx on users(status);
create index users_referred_idx on users(referred_by_user_id);

create table user_roles (
  user_id uuid not null references users(id) on delete cascade,
  role text not null check (role in ('client','professional','organizer','collaborator','admin','superadmin')),
  granted_by uuid references users(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);
create index user_roles_role_idx on user_roles(role);

create table user_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  csrf_token text not null,
  ip text,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index user_sessions_user_idx on user_sessions(user_id) where revoked_at is null;

create table login_attempts (
  id bigserial primary key,
  email text,
  ip text,
  success boolean not null,
  reason text,
  created_at timestamptz not null default now()
);
create index login_attempts_email_idx on login_attempts (lower(email), created_at desc);
create index login_attempts_ip_idx on login_attempts (ip, created_at desc);

create table password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- empresas, organizadores, colaboradores ----------
create table companies (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references users(id) on delete restrict,
  kind text not null default 'empresa' check (kind in ('empresa','ayuntamiento','hotel','asociacion','productora','discoteca','comision_fiestas','otro')),
  legal_name text not null,
  trade_name text,
  tax_id text,
  address text,
  island_id smallint references islands(id),
  municipality_id integer references municipalities(id),
  phone text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index companies_owner_idx on companies(owner_user_id);

create table company_members (
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  member_role text not null default 'member' check (member_role in ('owner','member')),
  added_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index company_members_user_idx on company_members(user_id);

create table company_invites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  email text not null,
  invited_by uuid references users(id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (company_id, email)
);

create table organizer_profiles (
  user_id uuid primary key references users(id) on delete cascade,
  company_id uuid references companies(id) on delete set null,
  position text,
  created_at timestamptz not null default now()
);

create table collaborator_profiles (
  user_id uuid primary key references users(id) on delete cascade,
  referral_code text not null unique,
  zone text,
  notes text,
  commission_enabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table referral_contacts (
  id uuid primary key default gen_random_uuid(),
  collaborator_user_id uuid not null references users(id) on delete cascade,
  name text not null,
  business_name text,
  category_id integer references categories(id),
  island_id smallint references islands(id),
  phone text,
  email text,
  notes text,
  status text not null default 'contacted' check (status in ('contacted','invited','registered','approved','declined')),
  invited_at timestamptz,
  registered_user_id uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index referral_contacts_collab_idx on referral_contacts(collaborator_user_id);

-- ---------- profesionales ----------
create table professional_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references users(id) on delete cascade,
  slug text not null unique,
  business_name text not null,
  headline text,
  description text,
  category_id integer references categories(id),
  island_id smallint references islands(id),
  municipality_id integer references municipalities(id),
  base_price_cents integer check (base_price_cents is null or base_price_cents >= 0),
  price_unit text not null default 'evento' check (price_unit in ('evento','hora','persona','dia')),
  invoices_igic boolean not null default false,
  contact_phone text,
  contact_email text,
  website text,
  response_hours integer,
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected','suspended')),
  review_note text,
  reviewed_by uuid references users(id) on delete set null,
  reviewed_at timestamptz,
  featured boolean not null default false,
  founder boolean not null default false,
  founder_number integer unique,
  founder_since timestamptz,
  priority integer not null default 0,
  rating_avg numeric(3,2) not null default 0,
  rating_count integer not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pp_status_idx on professional_profiles(status);
create index pp_cat_idx on professional_profiles(category_id);
create index pp_island_idx on professional_profiles(island_id);

create table professional_categories (
  profile_id uuid not null references professional_profiles(id) on delete cascade,
  category_id integer not null references categories(id) on delete restrict,
  primary key (profile_id, category_id)
);
create index pc_cat_idx on professional_categories(category_id);

create table professional_travel (
  profile_id uuid not null references professional_profiles(id) on delete cascade,
  island_id smallint not null references islands(id),
  fee_cents integer not null default 0 check (fee_cents >= 0),
  primary key (profile_id, island_id)
);

create table services (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references professional_profiles(id) on delete cascade,
  name text not null,
  description text,
  price_cents integer check (price_cents is null or price_cents >= 0),
  price_unit text not null default 'evento' check (price_unit in ('evento','hora','persona','dia')),
  active boolean not null default true,
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);
create index services_profile_idx on services(profile_id);

create table media (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references users(id) on delete cascade,
  profile_id uuid references professional_profiles(id) on delete cascade,
  kind text not null check (kind in ('image','video','document')),
  storage_key text,
  url text,
  mime text,
  size_bytes integer,
  title text,
  is_public boolean not null default true,
  is_stock boolean not null default false,
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);
create index media_profile_idx on media(profile_id);

create table availability_blocks (
  profile_id uuid not null references professional_profiles(id) on delete cascade,
  day date not null,
  kind text not null default 'blocked' check (kind in ('blocked','booked')),
  booking_id uuid,
  created_at timestamptz not null default now(),
  primary key (profile_id, day)
);

-- ---------- eventos, solicitudes, propuestas ----------
create table events (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references users(id) on delete cascade,
  company_id uuid references companies(id) on delete set null,
  title text not null,
  event_type text not null,
  event_date date not null,
  start_time time,
  end_time time,
  island_id smallint not null references islands(id),
  municipality_id integer references municipalities(id),
  venue text,
  guests integer check (guests is null or guests >= 0),
  budget_cents integer check (budget_cents is null or budget_cents >= 0),
  description text,
  extra_info text,
  status text not null default 'open' check (status in ('open','closed','cancelled','completed')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index events_owner_idx on events(owner_user_id);
create index events_company_idx on events(company_id);
create index events_date_idx on events(event_date);

create table event_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  category_id integer not null references categories(id),
  target_profile_id uuid references professional_profiles(id) on delete cascade,
  details text,
  budget_cents integer check (budget_cents is null or budget_cents >= 0),
  status text not null default 'open' check (status in ('open','closed','cancelled')),
  created_at timestamptz not null default now()
);
create index er_event_idx on event_requests(event_id);
create index er_cat_status_idx on event_requests(category_id, status);
create index er_target_idx on event_requests(target_profile_id);

create table request_declines (
  request_id uuid not null references event_requests(id) on delete cascade,
  profile_id uuid not null references professional_profiles(id) on delete cascade,
  reason text,
  created_at timestamptz not null default now(),
  primary key (request_id, profile_id)
);

create table proposals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references event_requests(id) on delete cascade,
  profile_id uuid not null references professional_profiles(id) on delete cascade,
  title text not null,
  subtotal_cents integer not null check (subtotal_cents >= 0),
  travel_cents integer not null default 0 check (travel_cents >= 0),
  igic_rate numeric(5,2) not null default 0 check (igic_rate >= 0 and igic_rate <= 25),
  igic_cents integer not null default 0,
  total_cents integer not null,
  includes text,
  excludes text,
  availability_confirmed boolean not null default true,
  conditions text,
  cancellation_policy text,
  deposit_pct smallint check (deposit_pct is null or (deposit_pct between 0 and 100)),
  valid_until date,
  status text not null default 'sent' check (status in ('sent','shortlisted','discarded','accepted','rejected','withdrawn','expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, profile_id)
);
create index proposals_profile_idx on proposals(profile_id);
create index proposals_request_idx on proposals(request_id);

create table proposal_items (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references proposals(id) on delete cascade,
  description text not null,
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  sort smallint not null default 0
);
create index proposal_items_proposal_idx on proposal_items(proposal_id);

-- ---------- mensajería ----------
create table conversations (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references professional_profiles(id) on delete cascade,
  client_user_id uuid not null references users(id) on delete cascade,
  event_id uuid references events(id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  unique nulls not distinct (profile_id, client_user_id, event_id)
);
create index conversations_client_idx on conversations(client_user_id);
create index conversations_profile_idx on conversations(profile_id);

create table conversation_participants (
  conversation_id uuid not null references conversations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);
create index cp_user_idx on conversation_participants(user_id);

create table messages (
  id bigserial primary key,
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_user_id uuid not null references users(id) on delete cascade,
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index messages_conv_idx on messages(conversation_id, created_at);

create table favorites (
  user_id uuid not null references users(id) on delete cascade,
  profile_id uuid not null references professional_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, profile_id)
);

-- ---------- reservas, pagos, opiniones ----------
create table bookings (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null unique references proposals(id) on delete restrict,
  event_id uuid not null references events(id) on delete restrict,
  profile_id uuid not null references professional_profiles(id) on delete restrict,
  client_user_id uuid not null references users(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','confirmed','cancelled','completed','disputed')),
  amount_cents integer not null check (amount_cents >= 0),
  commission_rate numeric(5,4) not null,
  commission_cap_cents integer not null,
  commission_estimated_cents integer not null,
  commission_waived_reason text,
  payment_status text not null default 'not_enabled' check (payment_status in ('not_enabled','pending','paid','refunded','failed')),
  note text,
  cancel_reason text,
  cancelled_by uuid references users(id) on delete set null,
  dispute_reason text,
  requested_at timestamptz not null default now(),
  responded_at timestamptz,
  confirmed_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_profile_idx on bookings(profile_id);
create index bookings_client_idx on bookings(client_user_id);
create index bookings_status_idx on bookings(status);

create table booking_history (
  id bigserial primary key,
  booking_id uuid not null references bookings(id) on delete cascade,
  from_status text,
  to_status text not null,
  by_user_id uuid references users(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index booking_history_idx on booking_history(booking_id);

create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id) on delete restrict,
  subscription_id uuid,
  provider text not null,
  provider_ref text,
  kind text not null check (kind in ('booking','commission','subscription','refund')),
  amount_cents integer not null,
  currency text not null default 'EUR',
  status text not null check (status in ('pending','succeeded','failed','refunded','disputed')),
  raw jsonb,
  created_at timestamptz not null default now()
);
create unique index payments_provider_ref_uq on payments(provider, provider_ref) where provider_ref is not null;

create table reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references bookings(id) on delete cascade,
  author_user_id uuid not null references users(id) on delete cascade,
  profile_id uuid not null references professional_profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text,
  status text not null default 'pending' check (status in ('pending','published','rejected')),
  moderated_by uuid references users(id) on delete set null,
  moderated_at timestamptz,
  moderation_note text,
  reply text,
  created_at timestamptz not null default now()
);
create index reviews_profile_idx on reviews(profile_id, status);

-- ---------- planes y suscripciones ----------
create table plans (
  id serial primary key,
  code text not null unique,
  audience text not null check (audience in ('professional','organizer')),
  name text not null,
  price_cents integer not null check (price_cents >= 0),
  interval text not null default 'month' check (interval in ('month','year')),
  features jsonb not null default '[]',
  active boolean not null default true,
  sort smallint not null default 0,
  updated_at timestamptz not null default now()
);

create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  plan_id integer not null references plans(id),
  status text not null check (status in ('active','founder_free','pending_payment_setup','cancelled','expired')),
  source text not null default 'self' check (source in ('self','founder','admin','promotion')),
  started_at timestamptz not null default now(),
  ends_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);
create index subscriptions_user_idx on subscriptions(user_id);

create table promotions (
  id serial primary key,
  code text not null unique,
  name text not null,
  description text,
  kind text not null check (kind in ('founder','free_months','discount_pct')),
  config jsonb not null default '{}',
  active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  updated_at timestamptz not null default now()
);

-- ---------- avisos, incidencias, soporte ----------
create table notifications (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications(user_id, created_at desc);

create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_user_id uuid references users(id) on delete set null,
  target_type text not null check (target_type in ('user','profile','review','message','event','proposal','booking','other')),
  target_id text,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  handled_by uuid references users(id) on delete set null,
  resolution text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reports_status_idx on reports(status);

create table support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  subject text not null,
  status text not null default 'open' check (status in ('open','pending','resolved','closed')),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  assigned_to uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tickets_user_idx on support_tickets(user_id);

create table support_messages (
  id bigserial primary key,
  ticket_id uuid not null references support_tickets(id) on delete cascade,
  author_user_id uuid references users(id) on delete set null,
  body text not null,
  internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index support_messages_ticket_idx on support_messages(ticket_id);

-- ---------- administración ----------
create table admin_audit_logs (
  id bigserial primary key,
  actor_user_id uuid references users(id) on delete set null,
  actor_roles text[],
  action text not null,
  target_type text,
  target_id text,
  details jsonb,
  ip text,
  created_at timestamptz not null default now()
);
create index audit_created_idx on admin_audit_logs(created_at desc);
create index audit_action_idx on admin_audit_logs(action);

create table platform_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table content_pages (
  slug text primary key,
  title text not null,
  body text not null,
  status text not null default 'draft' check (status in ('draft','published')),
  needs_legal_review boolean not null default true,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table mail_outbox (
  id bigserial primary key,
  to_email text not null,
  subject text not null,
  body text not null,
  status text not null default 'queued' check (status in ('queued','sent','failed','logged')),
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
