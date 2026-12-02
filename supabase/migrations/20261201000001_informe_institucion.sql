-- =====================================================================
-- Informe de orientación para la institución
--
-- Un colegio que paga un plan quiere saber si a sus estudiantes les
-- sirve: que carreras miran, que buscan, hacia donde se inclinan. Hasta
-- ahora no habia forma de responderlo, y esa es justamente la pregunta
-- que decide si renueva.
--
-- SOLO CIFRAS AGREGADAS. La funcion no devuelve ningun nombre, RUT ni
-- correo de estudiante, y no hay manera de pedirselo: lo que sale son
-- conteos. Un colegio no tiene por que saber que carrera mira cada
-- alumno, y el alumno no dio permiso para eso.
--
-- Quien llama tiene que ser una cuenta de institucion CON PLAN ACTIVO.
-- La funcion es SECURITY DEFINER, asi que salta las politicas: la
-- puerta va escrita aqui adentro, a mano.
-- =====================================================================

create or replace function public.informe_institucion(
  p_desde timestamptz default null,
  p_hasta timestamptz default null
)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_institucion uuid;
  v_nombre      text;
  v_estado      text;
  v_termino     timestamptz;
  v_desde       timestamptz;
  v_hasta       timestamptz;
  v_alumnos     uuid[];
begin
  -- 1. Quien llama: su propia institucion, nunca una que le pasen.
  select p.institucion_id into v_institucion
  from perfiles p
  where p.id = auth.uid() and p.rol = 'institucion';

  -- Una cuenta institucional es dueña de su ficha: id compartido con
  -- auth.users. El institucion_id del perfil puede venir en blanco.
  if v_institucion is null then
    select i.id into v_institucion from instituciones i where i.id = auth.uid();
  end if;

  if v_institucion is null then
    raise exception 'Solo una cuenta de institución puede pedir este informe.';
  end if;

  -- 2. El plan tiene que estar vigente.
  select i.nombre_institucion, i.estado_plan, i.fecha_termino
    into v_nombre, v_estado, v_termino
  from instituciones i
  where i.id = v_institucion;

  if v_estado is distinct from 'activo' then
    raise exception 'El plan de la institución no está activo.';
  end if;

  -- 3. El período. Por omisión, los últimos 30 días.
  v_desde := coalesce(p_desde, now() - interval '30 days');
  v_hasta := coalesce(p_hasta, now());

  -- 4. Los estudiantes del colegio, como lista de ids. Se usan para
  --    filtrar; nunca salen de aquí.
  select coalesce(array_agg(p.id), '{}')
    into v_alumnos
  from perfiles p
  where p.institucion_id = v_institucion and p.rol = 'user';

  return json_build_object(
    'institucion', v_nombre,
    'estado_plan', v_estado,
    'vigente_hasta', v_termino,
    'desde', v_desde,
    'hasta', v_hasta,

    'estudiantes', coalesce(array_length(v_alumnos, 1), 0),

    -- Cuántos de ellos hicieron algo en el período. Es la cifra que
    -- dice si el plan se está usando o solo se pagó.
    'estudiantes_activos', (
      select count(distinct e.usuario_id)
      from eventos_uso e
      where e.usuario_id = any(v_alumnos)
        and e.creado_en >= v_desde and e.creado_en <= v_hasta
    ),

    'vistas', (
      select count(*) from eventos_uso e
      where e.tipo = 'vista' and e.usuario_id = any(v_alumnos)
        and e.creado_en >= v_desde and e.creado_en <= v_hasta
    ),
    'busquedas', (
      select count(*) from eventos_uso e
      where e.tipo = 'busqueda' and e.usuario_id = any(v_alumnos)
        and e.creado_en >= v_desde and e.creado_en <= v_hasta
    ),
    'clics_admision', (
      select count(*) from eventos_uso e
      where e.tipo = 'clic_admision' and e.usuario_id = any(v_alumnos)
        and e.creado_en >= v_desde and e.creado_en <= v_hasta
    ),
    'favoritos', (
      select count(*) from favoritos f
      where f.usuario_id = any(v_alumnos)
        and f.creado_en >= v_desde and f.creado_en <= v_hasta
    ),

    'mas_vistas', (
      select coalesce(json_agg(x), '[]'::json) from (
        select e.carrera as nombre, e.institucion, count(*) as veces
        from eventos_uso e
        where e.tipo = 'vista' and e.usuario_id = any(v_alumnos)
          and e.creado_en >= v_desde and e.creado_en <= v_hasta
          and e.carrera is not null
        group by e.carrera, e.institucion
        order by veces desc, e.carrera asc
        limit 15
      ) x
    ),

    'mas_buscado', (
      select coalesce(json_agg(x), '[]'::json) from (
        select e.termino as nombre, count(*) as veces
        from eventos_uso e
        where e.tipo = 'busqueda' and e.usuario_id = any(v_alumnos)
          and e.creado_en >= v_desde and e.creado_en <= v_hasta
          and e.termino is not null and e.termino <> ''
        group by e.termino
        order by veces desc, e.termino asc
        limit 15
      ) x
    ),

    -- Guardar una carrera pesa más que mirarla: es la señal más cercana
    -- a "esto quiero estudiar".
    'mas_guardadas', (
      select coalesce(json_agg(x), '[]'::json) from (
        select c.carrera as nombre, c.nombre_institucion as institucion,
               count(*) as veces
        from favoritos f
        join carreras c on c.id = f.carrera_id
        where f.usuario_id = any(v_alumnos)
          and f.creado_en >= v_desde and f.creado_en <= v_hasta
        group by c.carrera, c.nombre_institucion
        order by veces desc, c.carrera asc
        limit 15
      ) x
    ),

    -- Por área: lo que el orientador mira primero para saber hacia
    -- dónde se inclina su generación.
    'areas', (
      select coalesce(json_agg(x), '[]'::json) from (
        select c.area_cineunesco as nombre, count(*) as veces
        from favoritos f
        join carreras c on c.id = f.carrera_id
        where f.usuario_id = any(v_alumnos)
          and f.creado_en >= v_desde and f.creado_en <= v_hasta
          and c.area_cineunesco is not null and c.area_cineunesco <> ''
        group by c.area_cineunesco
        order by veces desc, c.area_cineunesco asc
      ) x
    ),

    'regiones', (
      select coalesce(json_agg(x), '[]'::json) from (
        select e.region as nombre, count(*) as veces
        from eventos_uso e
        where e.usuario_id = any(v_alumnos) and e.tipo <> 'busqueda'
          and e.creado_en >= v_desde and e.creado_en <= v_hasta
          and e.region is not null and e.region <> ''
        group by e.region
        order by veces desc, e.region asc
        limit 15
      ) x
    ),

    'instituciones', (
      select coalesce(json_agg(x), '[]'::json) from (
        select c.nombre_institucion as nombre, count(*) as veces
        from favoritos f
        join carreras c on c.id = f.carrera_id
        where f.usuario_id = any(v_alumnos)
          and f.creado_en >= v_desde and f.creado_en <= v_hasta
          and c.nombre_institucion is not null
        group by c.nombre_institucion
        order by veces desc, c.nombre_institucion asc
        limit 15
      ) x
    )
  );
end;
$$;

grant execute on function public.informe_institucion(timestamptz, timestamptz) to authenticated;

comment on function public.informe_institucion(timestamptz, timestamptz) is
  'Cifras agregadas del uso que hacen los estudiantes de una institución con plan activo. Nunca datos personales.';
