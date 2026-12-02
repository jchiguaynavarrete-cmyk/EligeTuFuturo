-- =====================================================================
-- El candado del institucion_id, esta vez de verdad
--
-- La migracion anterior dejo un trigger que no frenaba nada. El error:
-- estaba declarado SECURITY DEFINER, y dentro de una funcion asi
-- `current_user` es siempre el dueño de la base, nunca 'authenticated'.
-- La condicion no se cumplia jamas, y un estudiante seguia pudiendo
-- escribir su propio institucion_id con un PATCH directo.
--
-- Se probo contra la base y paso: por eso esta migracion existe.
--
-- La solucion no mira quien es, sino POR DONDE VIENE. Las funciones que
-- tienen derecho a mover el vinculo dejan una marca en la transaccion
-- antes de escribir, y el trigger solo acepta el cambio si la marca
-- esta puesta. Una sesion normal del navegador no puede ponerla: no
-- existe forma de llamar a set_config desde PostgREST.
--
-- La marca es local a la transaccion (tercer parametro en true), asi
-- que no sobrevive ni a la siguiente consulta de la misma conexion.
-- =====================================================================

create or replace function public.proteger_institucion_id()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.institucion_id is distinct from old.institucion_id then
    -- 1. Viene de vincular_colegio o desvincular_colegio.
    if coalesce(current_setting('app.vinculo_colegio', true), '') = 'si' then
      return new;
    end if;

    -- 2. Es el servidor con la llave de servicio (crea cuentas
    --    institucionales al aprobar una solicitud).
    if coalesce(auth.role(), '') = 'service_role' then
      return new;
    end if;

    -- 3. Es el administrador, desde el panel.
    if public.es_admin() then
      return new;
    end if;

    raise exception 'El colegio se cambia con su código, desde Mi cuenta.';
  end if;

  return new;
end;
$$;


-- =====================================================================
-- Las dos funciones que si pueden moverlo: ahora dejan la marca.
-- =====================================================================
create or replace function public.vincular_colegio(p_codigo text)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limpio      text;
  v_institucion uuid;
  v_nombre      text;
  v_rol         text;
begin
  select p.rol into v_rol from perfiles p where p.id = auth.uid();

  if v_rol is distinct from 'user' then
    raise exception 'Solo una cuenta de estudiante puede vincularse a un colegio.';
  end if;

  -- Se acepta como venga: minúsculas, con guion o sin él, con espacios.
  v_limpio := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));

  if length(v_limpio) <> 6 then
    raise exception 'El código tiene 6 caracteres, por ejemplo K7M-Q2P.';
  end if;

  v_limpio := substr(v_limpio, 1, 3) || '-' || substr(v_limpio, 4, 3);

  select i.id, i.nombre_institucion into v_institucion, v_nombre
  from instituciones i
  where i.codigo_vinculo = v_limpio and i.estado_plan = 'activo';

  if v_institucion is null then
    raise exception 'Código no válido, o el plan del colegio no está activo.';
  end if;

  -- La marca que el trigger exige. Local a esta transacción.
  perform set_config('app.vinculo_colegio', 'si', true);
  update perfiles set institucion_id = v_institucion where id = auth.uid();
  perform set_config('app.vinculo_colegio', '', true);

  return json_build_object('institucion', v_nombre, 'vinculado', true);
end;
$$;


create or replace function public.desvincular_colegio()
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from perfiles where id = auth.uid() and rol = 'user') then
    raise exception 'Solo una cuenta de estudiante puede desvincularse.';
  end if;

  perform set_config('app.vinculo_colegio', 'si', true);
  update perfiles set institucion_id = null where id = auth.uid();
  perform set_config('app.vinculo_colegio', '', true);

  return json_build_object('vinculado', false);
end;
$$;

grant execute on function public.vincular_colegio(text) to authenticated;
grant execute on function public.desvincular_colegio() to authenticated;
