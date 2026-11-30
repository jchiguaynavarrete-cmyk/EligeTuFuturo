-- =====================================================================
-- Interes de los estudiantes: la visita a admision y la region
--
-- El registro de uso ya anotaba busquedas y carreras abiertas. Faltaba
-- lo que de verdad vale al ofrecerle el servicio a una institucion:
-- cuanta gente llego hasta su sitio de admision desde la aplicacion.
--
-- Tambien faltaba la region. Sin ella no se puede responder "desde
-- donde miran", que es la pregunta de cualquier municipio o colegio que
-- quiera saber si la app le sirve a su comuna.
--
-- Sigue sin guardarse ningun dato personal: solo que paso, sobre que
-- carrera o institucion, y cuando.
-- =====================================================================

alter table public.eventos_uso
  drop constraint if exists eventos_uso_tipo_check;

alter table public.eventos_uso
  add constraint eventos_uso_tipo_check
  check (tipo in ('vista', 'busqueda', 'clic_admision'));

alter table public.eventos_uso
  add column if not exists region text;

comment on column public.eventos_uso.region is
  'Region de la sede de la carrera. En blanco en los eventos anteriores a 2026-11-30.';


-- =====================================================================
-- El resumen, ampliado
--
-- Se agregan las dos listas nuevas —visitas a admision por institucion
-- y regiones— y su cifra. Lo anterior no cambia de forma, asi que la
-- pantalla que ya existe sigue funcionando mientras se actualiza.
-- =====================================================================

create or replace function public.estadisticas_uso(p_dias int default 30)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  desde timestamptz;
begin
  -- SECURITY DEFINER salta las politicas: la puerta va aqui a mano.
  if not public.es_admin() then
    raise exception 'Solo el administrador puede ver las estadisticas.';
  end if;

  desde := case
    when p_dias is null or p_dias <= 0 then '-infinity'::timestamptz
    else now() - make_interval(days => p_dias)
  end;

  return json_build_object(
    'vistas', (
      select count(*) from eventos_uso
      where tipo = 'vista' and creado_en >= desde
    ),
    'busquedas', (
      select count(*) from eventos_uso
      where tipo = 'busqueda' and creado_en >= desde
    ),
    'clics_admision', (
      select count(*) from eventos_uso
      where tipo = 'clic_admision' and creado_en >= desde
    ),
    'personas', (
      select count(distinct usuario_id) from eventos_uso
      where creado_en >= desde and usuario_id is not null
    ),
    'favoritos', (
      select count(*) from favoritos where creado_en >= desde
    ),
    'mas_vistas', (
      select coalesce(json_agg(f), '[]'::json) from (
        select carrera as nombre, institucion, count(*) as veces
        from eventos_uso
        where tipo = 'vista' and creado_en >= desde and carrera is not null
        group by carrera, institucion
        order by veces desc, carrera asc
        limit 10
      ) f
    ),
    'mas_buscado', (
      select coalesce(json_agg(f), '[]'::json) from (
        select termino as nombre, count(*) as veces
        from eventos_uso
        where tipo = 'busqueda' and creado_en >= desde
          and termino is not null and termino <> ''
        group by termino
        order by veces desc, termino asc
        limit 10
      ) f
    ),
    'mas_guardadas', (
      select coalesce(json_agg(f), '[]'::json) from (
        select c.carrera as nombre, c.nombre_institucion as institucion,
               count(*) as veces
        from favoritos v
        join carreras c on c.id = v.carrera_id
        where v.creado_en >= desde
        group by c.carrera, c.nombre_institucion
        order by veces desc, c.carrera asc
        limit 10
      ) f
    ),
    'mas_admision', (
      select coalesce(json_agg(f), '[]'::json) from (
        select institucion as nombre, count(*) as veces
        from eventos_uso
        where tipo = 'clic_admision' and creado_en >= desde
          and institucion is not null and institucion <> ''
        group by institucion
        order by veces desc, institucion asc
        limit 10
      ) f
    ),
    -- Las busquedas no traen region: contarlas aqui daria una lista con
    -- un hueco silencioso.
    'mas_regiones', (
      select coalesce(json_agg(f), '[]'::json) from (
        select region as nombre, count(*) as veces
        from eventos_uso
        where creado_en >= desde and tipo <> 'busqueda'
          and region is not null and region <> ''
        group by region
        order by veces desc, region asc
        limit 10
      ) f
    )
  );
end;
$$;

grant execute on function public.estadisticas_uso(int) to authenticated;
