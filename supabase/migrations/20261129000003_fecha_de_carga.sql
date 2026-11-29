-- =====================================================================
-- Fecha de carga de cada carrera
--
-- La tabla se creo sin ninguna marca de tiempo, asi que la base no sabia
-- cuando entro cada fila: la unica pista era el id, que da el orden pero
-- no la fecha.
--
-- La columna se agrega SIN valor por defecto y recien despues se le pone
-- el default. El orden importa: al reves, Postgres rellenaria las 3.000
-- filas viejas con la fecha de hoy, y quedaria peor que no tener nada
-- —todo el catalogo diria haberse cargado el mismo dia—. Asi, lo viejo
-- queda en blanco, que es la verdad: no se sabe.
-- =====================================================================

alter table public.carreras
  add column if not exists creado_en timestamptz;

alter table public.carreras
  alter column creado_en set default now();

comment on column public.carreras.creado_en is
  'Cuando se agrego la fila. En blanco en las cargadas antes de 2026-11-29.';

-- Para ordenar por lo mas reciente sin recorrer la tabla entera.
create index if not exists carreras_creado_en_idx
  on public.carreras (creado_en desc)
  where creado_en is not null;
