-- =====================================================================
-- Interes general de los estudiantes, para la administracion
--
-- Ya existian dos informes y ninguno respondia esta pregunta:
--
--   * informe_institucion: lo que ve UN colegio, solo de SUS alumnos.
--   * estadisticas_uso: cifras de la plataforma, pero de un dia o de
--     un mes, y pensadas para la pantalla, no para un archivo.
--
-- Esta devuelve el interes de TODAS las cuentas registradas, de todo
-- el tiempo si se quiere, y agrega lo unico que un colegio no puede
-- ver: la comparacion entre colegios y la evolucion mes a mes. Es la
-- vista del dueno de la plataforma, no la del orientador.
--
-- SOLO CIFRAS AGREGADAS, igual que el informe del colegio. No sale
-- ningun nombre de estudiante, ni RUT, ni correo, ni que miro cada
-- uno. Los colegios aparecen por su nombre con sus conteos, que es
-- dato de la institucion y no de una persona.
--
-- Es SECURITY DEFINER, asi que salta las politicas: la puerta va
-- escrita aqui adentro, a mano.
-- =====================================================================

create or replace function public.interes_general(p_dias int default 0)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_desde timestamptz;
  v_hasta timestamptz;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede pedir este informe.';
  end if;

  -- 0 o negativo significa "todo el tiempo". Es el valor por omision
  -- a proposito: la pregunta de este informe es el acumulado.
  v_desde := case
    when p_dias is null or p_dias <= 0 then '-infinity'::timestamptz
    else now() - make_interval(days => p_dias)
  end;
  v_hasta := now();

  return json_build_object(
    'desde', case when v_desde = '-infinity'::timestamptz then null else v_desde end,
    'hasta', v_hasta,
    'dias', greatest(coalesce(p_dias, 0), 0),

    -- ---------------- Las cuentas ----------------
    'estudiantes', (
      select count(*) from perfiles where rol = 'user'
    ),
    'estudiantes_vinculados', (
      select count(*) from perfiles where rol = 'user' and institucion_id is not null
    ),
    'estudiantes_activos', (
      select count(distinct e.usuario_id) from eventos_uso e
      where e.creado_en >= v_desde and e.creado_en <= v_hasta
    ),
    'colegios_con_plan', (
      select count(*) from instituciones where estado_plan = 'activo'
    ),

    -- ---------------- Lo que hicieron ----------------
    'vistas', (
      select count(*) from eventos_uso
      where tipo = 'vista' and creado_en >= v_desde and creado_en <= v_hasta
    ),
    'busquedas', (
      select count(*) from eventos_uso
      where tipo = 'busqueda' and creado_en >= v_desde and creado_en <= v_hasta
    ),
    'clics_admision', (
      select count(*) from eventos_uso
      where tipo = 'clic_admision' and creado_en >= v_desde and creado_en <= v_hasta
    ),
    'favoritos', (
      select count(*) from favoritos
      where creado_en >= v_desde and creado_en <= v_hasta
    ),

    -- ---------------- Que les interesa ----------------
    -- Guardar pesa mas que mirar: es lo mas cercano a "esto quiero
    -- estudiar". Por eso encabeza el informe.
    'mas_guardadas', (
      select coalesce(json_agg(x), '[]'::json) from (
        select c.carrera as nombre, c.nombre_institucion as institucion,
               count(*) as veces
        from favoritos f
        join carreras c on c.id = f.carrera_id
        where f.creado_en >= v_desde and f.creado_en <= v_hasta
        group by c.carrera, c.nombre_institucion
        order by veces desc, c.carrera asc
        limit 50
      ) x
    ),

    'areas', (
      select coalesce(json_agg(x), '[]'::json) from (
        select c.area_cineunesco as nombre, count(*) as veces
        from favoritos f
        join carreras c on c.id = f.carrera_id
        where f.creado_en >= v_desde and f.creado_en <= v_hasta
          and c.area_cineunesco is not null and c.area_cineunesco <> ''
        group by c.area_cineunesco
        order by veces desc, c.area_cineunesco asc
      ) x
    ),

    'mas_vistas', (
      select coalesce(json_agg(x), '[]'::json) from (
        select e.carrera as nombre, e.institucion, count(*) as veces
        from eventos_uso e
        where e.tipo = 'vista' and e.carrera is not null
          and e.creado_en >= v_desde and e.creado_en <= v_hasta
        group by e.carrera, e.institucion
        order by veces desc, e.carrera asc
        limit 50
      ) x
    ),

    'mas_buscado', (
      select coalesce(json_agg(x), '[]'::json) from (
        select e.termino as nombre, count(*) as veces
        from eventos_uso e
        where e.tipo = 'busqueda' and e.termino is not null and e.termino <> ''
          and e.creado_en >= v_desde and e.creado_en <= v_hasta
        group by e.termino
        order by veces desc, e.termino asc
        limit 50
      ) x
    ),

    -- Que institucion de educacion superior se llevan los favoritos.
    -- Es la cifra que vale para hablar con ellas.
    'instituciones', (
      select coalesce(json_agg(x), '[]'::json) from (
        select c.nombre_institucion as nombre, count(*) as veces
        from favoritos f
        join carreras c on c.id = f.carrera_id
        where f.creado_en >= v_desde and f.creado_en <= v_hasta
          and c.nombre_institucion is not null
        group by c.nombre_institucion
        order by veces desc, c.nombre_institucion asc
        limit 50
      ) x
    ),

    'regiones', (
      select coalesce(json_agg(x), '[]'::json) from (
        select e.region as nombre, count(*) as veces
        from eventos_uso e
        where e.tipo <> 'busqueda' and e.region is not null and e.region <> ''
          and e.creado_en >= v_desde and e.creado_en <= v_hasta
        group by e.region
        order by veces desc, e.region asc
      ) x
    ),

    -- ---------------- Lo que solo ve la administracion ----------------
    -- Un colegio no puede compararse con los demas: su informe solo
    -- habla de el. Aqui si, porque es la pregunta del dueno de la
    -- plataforma: quien usa lo que paga.
    'colegios', (
      select coalesce(json_agg(x), '[]'::json) from (
        select
          i.nombre_institucion as nombre,
          i.plan_nombre        as plan,
          i.estado_plan        as estado,
          i.fecha_termino      as vence,
          (select count(*) from perfiles p
            where p.institucion_id = i.id and p.rol = 'user') as estudiantes,
          (select count(distinct e.usuario_id)
             from eventos_uso e
             join perfiles p on p.id = e.usuario_id
            where p.institucion_id = i.id and p.rol = 'user'
              and e.creado_en >= v_desde and e.creado_en <= v_hasta) as activos,
          (select count(*)
             from favoritos f
             join perfiles p on p.id = f.usuario_id
            where p.institucion_id = i.id and p.rol = 'user'
              and f.creado_en >= v_desde and f.creado_en <= v_hasta) as guardadas
        from instituciones i
        order by estudiantes desc, i.nombre_institucion asc
      ) x
    ),

    -- Mes a mes: si la cosa sube o baja. Un colegio no lo necesita;
    -- quien presenta el proyecto, si.
    'por_mes', (
      select coalesce(json_agg(x order by x.mes), '[]'::json) from (
        select
          to_char(date_trunc('month', m.creado_en), 'YYYY-MM') as mes,
          count(*) filter (where m.clase = 'vista')          as vistas,
          count(*) filter (where m.clase = 'busqueda')       as busquedas,
          count(*) filter (where m.clase = 'clic_admision')  as clics,
          count(*) filter (where m.clase = 'favorito')       as favoritos
        from (
          select e.creado_en, e.tipo::text as clase
            from eventos_uso e
           where e.creado_en >= v_desde and e.creado_en <= v_hasta
          union all
          select f.creado_en, 'favorito'
            from favoritos f
           where f.creado_en >= v_desde and f.creado_en <= v_hasta
        ) m
        group by date_trunc('month', m.creado_en)
      ) x
    )
  );
end;
$$;

grant execute on function public.interes_general(int) to authenticated;
