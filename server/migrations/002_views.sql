-- Visitas a perfiles por día (estadísticas del profesional). Sin datos personales del visitante.
create table profile_views_daily (
  profile_id uuid not null references professional_profiles(id) on delete cascade,
  day date not null default current_date,
  views integer not null default 0,
  primary key (profile_id, day)
);
