-- Dos preguntas que el formulario de registro necesita poder responder
-- antes de enviar nada: ¿este RUT ya tiene cuenta? ¿este correo ya tiene
-- cuenta?
--
-- Ninguna se podía responder leyendo `perfiles` desde el navegador. La
-- política `perfiles_leer` deja ver solo la fila propia, así que a quien
-- aún no tiene cuenta la consulta le devolvía siempre "no existe": el
-- aviso de RUT duplicado no aparecía nunca. El registro reventaba después
-- contra la restricción `unique` de `rut_limpio`, y lo único que veía la
-- persona era "Ocurrió un error. Intenta nuevamente."
--
-- Estas dos funciones son `security definer`: consultan por dentro, con
-- los permisos del dueño, y devuelven solo verdadero o falso. No sale de
-- aquí ni un nombre, ni un correo, ni un identificador.
--
-- Contrapartida asumida: con ellas se puede averiguar si un correo
-- concreto tiene cuenta en la app. Es el precio de avisarlo a tiempo, y
-- es el mismo que paga cualquier formulario que valide el correo
-- mientras se escribe. Lo que no se puede es listar ni recorrer: hay que
-- saber de antemano el correo exacto por el que se pregunta.

create or replace function public.rut_tiene_cuenta(p_rut text)
returns boolean
language sql
security definer
set search_path = pg_catalog, public, pg_temp
stable
as $$
  -- Se normaliza igual que en el registro: sin puntos, sin guion y en
  -- mayúscula, para que "16.845.203-9" y "168452039" sean el mismo RUT.
  with entrada as (
    select upper(regexp_replace(coalesce(p_rut, ''), '[^0-9kK]', '', 'g')) as rut
  )
  select exists (
    select 1
    from public.perfiles p, entrada e
    where e.rut <> '' and p.rut_limpio = e.rut
  );
$$;

create or replace function public.correo_tiene_cuenta(p_email text)
returns boolean
language sql
security definer
set search_path = pg_catalog, public, pg_temp
stable
as $$
  -- Se consulta `auth.users` y no `perfiles`: una cuenta recién creada que
  -- todavía no confirmó el correo ya ocupa la dirección, aunque su perfil
  -- aún no exista.
  with entrada as (
    select lower(btrim(coalesce(p_email, ''))) as correo
  )
  select exists (
    select 1
    from auth.users u, entrada e
    where e.correo <> '' and lower(u.email) = e.correo
  );
$$;

-- Solo ejecutar, y solo estas dos funciones.
revoke all on function public.rut_tiene_cuenta(text) from public;
revoke all on function public.correo_tiene_cuenta(text) from public;

grant execute on function public.rut_tiene_cuenta(text) to anon, authenticated;
grant execute on function public.correo_tiene_cuenta(text) to anon, authenticated;
