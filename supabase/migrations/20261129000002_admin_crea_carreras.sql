-- El administrador puede agregar carreras al catálogo.
--
-- `carreras` tiene RLS desde la migración de seguridad, pero solo con
-- políticas de lectura y de actualización. Sin una política de inserción
-- la base rechaza cualquier `insert`, venga de quien venga: por eso el
-- catálogo solo se podía cargar con la clave de servicio, desde un script
-- en el computador de alguien.
--
-- Con esto, la pantalla "Cargar carreras desde archivo" del panel puede
-- hacerlo desde la aplicación. La comprobación sigue siendo del lado del
-- servidor: `es_admin()` lee el rol en `perfiles`, así que no basta con
-- modificar el navegador.

drop policy if exists carreras_crear on public.carreras;
create policy carreras_crear on public.carreras
  for insert with check (public.es_admin());

-- Un mismo código no puede entrar dos veces.
--
-- Sin esto, subir el mismo archivo dos veces duplicaba el catálogo
-- entero y la única forma de notarlo era ver las carreras repetidas en
-- la búsqueda. La restricción deja que la base rechace el duplicado
-- aunque dos cargas ocurran a la vez.
--
-- Se crea solo si hoy no hay códigos repetidos; si los hubiera, el
-- índice fallaría y con él toda la migración.
do $$
begin
  if exists (
    select 1 from public.carreras
    where codigo_carrera is not null
    group by codigo_carrera having count(*) > 1
  ) then
    raise notice 'Hay códigos de carrera repetidos: no se crea el índice único.';
  else
    create unique index if not exists carreras_codigo_unico
      on public.carreras (codigo_carrera)
      where codigo_carrera is not null;
  end if;
end $$;
