-- =====================================================================
-- Estadisticas de uso
--
-- Hasta ahora la aplicacion no guardaba ni un rastro de lo que la gente
-- hace: se sabia cuantas carreras hay, no cuales mira nadie. Esta tabla
-- es el minimo para responder las dos preguntas del panel: que carreras
-- se abren y que se busca.
--
-- Se guarda el NOMBRE de la carrera ademas de su id. Parece repetido,
-- pero si una carrera se borra del catalogo la estadistica tiene que
-- seguir diciendo que esa fue la mas vista el mes pasado; con solo el id
-- quedaria una fila huerfana sin nombre.
--
-- No se guarda direccion IP ni nada parecido: solo quien, que y cuando,
-- y el "quien" se pierde si la cuenta se borra.
-- =====================================================================

create table if not exists public.eventos_uso (
  id          bigserial primary key,

  -- 'vista' = abrio el detalle de una carrera. 'busqueda' = escribio en
  -- el buscador del catalogo.
  tipo        text not null check (tipo in ('vista', 'busqueda')),

  carrera_id  bigint references public.carreras(id) on delete set null,
  carrera     text,
  institucion text,

  -- Lo escrito, ya en minusculas y sin espacios de sobra.
  termino     text,

  usuario_id  uuid references auth.users(id) on delete set null,
  creado_en   timestamptz not null default now()
);

-- Las consultas del panel siempre son "de tal tipo, desde tal fecha".
create index if not exists eventos_uso_tipo_fecha_idx
  on public.eventos_uso (tipo, creado_en desc);

alter table public.eventos_uso enable row level security;

-- Cualquiera con sesion puede dejar su rastro, pero solo el suyo.
drop policy if exists eventos_uso_registrar on public.eventos_uso;
create policy eventos_uso_registrar on public.eventos_uso
  for insert to authenticated
  with check (usuario_id = auth.uid());

-- Leerlos, solo el administrador. Un alumno no tiene por que saber que
-- busca el resto.
drop policy if exists eventos_uso_leer on public.eventos_uso;
create policy eventos_uso_leer on public.eventos_uso
  for select using (public.es_admin());


-- =====================================================================
-- El resumen, calculado en la base
--
-- Agrupar tres mil filas en el navegador significaria traerlas todas, y
-- PostgREST corta en mil. Esto devuelve ya masticado lo que la pantalla
-- dibuja: seis numeros y tres listas de diez.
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
  -- La funcion es SECURITY DEFINER: salta las politicas, asi que la
  -- puerta hay que ponerla aqui a mano.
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
    )
  );
end;
$$;

grant execute on function public.estadisticas_uso(int) to authenticated;
