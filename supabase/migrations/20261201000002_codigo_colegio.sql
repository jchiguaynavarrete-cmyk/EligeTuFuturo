-- =====================================================================
-- Código de colegio: cómo un estudiante queda vinculado a su institución
--
-- El informe de la institución solo sirve si sus estudiantes están
-- vinculados a ella, y hasta ahora no habia forma de lograrlo: el
-- `institucion_id` del perfil lo ponia el administrador a mano, uno por
-- uno. Con un colegio de ochocientos alumnos eso no ocurre nunca.
--
-- La solución es un código corto que el colegio ve en su panel y les
-- dicta a sus estudiantes: K7M-Q2P. El alumno lo escribe una vez y
-- queda vinculado.
--
-- Y SE CIERRA UNA PUERTA QUE ESTABA ABIERTA. Hasta hoy la política
-- `perfiles_actualizar` dejaba que cualquier estudiante se cambiara su
-- propio `institucion_id`: bastaba con eso para colarse en un colegio
-- con plan pagado y usar el simulador gratis. El trigger de abajo lo
-- impide. Se agrega, no se reemplaza ninguna política existente.
-- =====================================================================

-- ------------------------- La columna -------------------------
alter table public.instituciones
  add column if not exists codigo_vinculo text;

create unique index if not exists instituciones_codigo_vinculo_idx
  on public.instituciones (codigo_vinculo)
  where codigo_vinculo is not null;

comment on column public.instituciones.codigo_vinculo is
  'Código corto que el colegio entrega a sus estudiantes para vincularse.';


-- =====================================================================
-- Generar un código legible
--
-- Sin I, O, 0 ni 1: se dictan en voz alta y por teléfono, y esas cuatro
-- se confunden entre sí. Con 32 símbolos y 6 posiciones hay mil
-- millones de combinaciones, de sobra para que adivinar uno no sea una
-- estrategia.
-- =====================================================================
create or replace function public.generar_codigo_colegio()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_abc    text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_codigo text;
  v_i      int;
begin
  -- Se reintenta si el azar repite uno que ya existe.
  for v_intento in 1..20 loop
    v_codigo := '';
    for v_i in 1..6 loop
      v_codigo := v_codigo || substr(v_abc, 1 + floor(random() * length(v_abc))::int, 1);
    end loop;

    v_codigo := substr(v_codigo, 1, 3) || '-' || substr(v_codigo, 4, 3);

    if not exists (select 1 from instituciones where codigo_vinculo = v_codigo) then
      return v_codigo;
    end if;
  end loop;

  raise exception 'No se pudo generar un código único.';
end;
$$;


-- =====================================================================
-- El código de mi colegio, y cuántos lo están usando
--
-- Se crea solo la primera vez que se pide: así ninguna institución
-- queda sin código, y no hace falta llenar la columna de antemano.
-- =====================================================================
create or replace function public.mi_codigo_colegio()
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_institucion uuid;
  v_codigo      text;
  v_nombre      text;
  v_estado      text;
begin
  select i.id, i.codigo_vinculo, i.nombre_institucion, i.estado_plan
    into v_institucion, v_codigo, v_nombre, v_estado
  from instituciones i
  where i.id = auth.uid();

  if v_institucion is null then
    raise exception 'Solo una cuenta de institución tiene código.';
  end if;

  if v_codigo is null then
    v_codigo := public.generar_codigo_colegio();
    update instituciones set codigo_vinculo = v_codigo where id = v_institucion;
  end if;

  return json_build_object(
    'codigo', v_codigo,
    'institucion', v_nombre,
    'estado_plan', v_estado,
    'vinculados', (
      select count(*) from perfiles p
      where p.institucion_id = v_institucion and p.rol = 'user'
    )
  );
end;
$$;


-- =====================================================================
-- Cambiar el código
--
-- Hace falta cuando el de antes se filtró —quedó en una foto, en un
-- grupo de WhatsApp que siguió circulando—. Los ya vinculados no se
-- sueltan: lo que cambia es quién puede entrar de ahora en adelante.
-- =====================================================================
create or replace function public.renovar_codigo_colegio()
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_codigo text;
begin
  if not exists (select 1 from instituciones where id = auth.uid()) then
    raise exception 'Solo una cuenta de institución puede cambiar su código.';
  end if;

  v_codigo := public.generar_codigo_colegio();
  update instituciones set codigo_vinculo = v_codigo where id = auth.uid();

  return public.mi_codigo_colegio();
end;
$$;


-- =====================================================================
-- Vincularse con un código
--
-- Solo cuentas de estudiante, y solo si el plan del colegio está
-- activo: si no, bastaría un código viejo para entrar a un plan que ya
-- venció.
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

  update perfiles set institucion_id = v_institucion where id = auth.uid();

  return json_build_object('institucion', v_nombre, 'vinculado', true);
end;
$$;


-- =====================================================================
-- Soltarse del colegio
--
-- Si alguien se equivocó de código, o cambió de establecimiento, tiene
-- que poder deshacerlo sin pedirle permiso a nadie.
-- =====================================================================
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

  update perfiles set institucion_id = null where id = auth.uid();

  return json_build_object('vinculado', false);
end;
$$;


-- =====================================================================
-- A qué colegio estoy vinculado
--
-- El estudiante ve el nombre de su colegio. No ve nada más de él.
-- =====================================================================
create or replace function public.mi_colegio()
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_institucion uuid;
  v_nombre      text;
  v_estado      text;
begin
  select p.institucion_id into v_institucion
  from perfiles p where p.id = auth.uid();

  if v_institucion is null then
    return json_build_object('vinculado', false);
  end if;

  select i.nombre_institucion, i.estado_plan into v_nombre, v_estado
  from instituciones i where i.id = v_institucion;

  return json_build_object(
    'vinculado', true,
    'institucion', v_nombre,
    'estado_plan', v_estado
  );
end;
$$;


-- =====================================================================
-- El candado
--
-- `perfiles_actualizar` deja que cada persona actualice su propia fila,
-- y eso incluía el `institucion_id`. Cualquiera podía asociarse a un
-- colegio con plan pagado escribiendo un id.
--
-- El trigger deja pasar el cambio solo cuando viene de las funciones de
-- arriba (SECURITY DEFINER, que corren como el dueño de la base), del
-- administrador, o del servidor con la llave de servicio. Un estudiante
-- con su sesión normal no puede.
-- =====================================================================
create or replace function public.proteger_institucion_id()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.institucion_id is distinct from old.institucion_id then
    -- current_user es el dueño dentro de una función SECURITY DEFINER,
    -- y 'authenticated' en una sesión normal del navegador.
    if current_user in ('authenticated', 'anon') and not public.es_admin() then
      raise exception 'El colegio se cambia con su código, desde Mi cuenta.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists perfiles_proteger_institucion on public.perfiles;
create trigger perfiles_proteger_institucion
  before update on public.perfiles
  for each row
  execute function public.proteger_institucion_id();


grant execute on function public.mi_codigo_colegio() to authenticated;
grant execute on function public.renovar_codigo_colegio() to authenticated;
grant execute on function public.vincular_colegio(text) to authenticated;
grant execute on function public.desvincular_colegio() to authenticated;
grant execute on function public.mi_colegio() to authenticated;
