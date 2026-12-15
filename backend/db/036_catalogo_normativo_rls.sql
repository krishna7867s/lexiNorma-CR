BEGIN;

-- El catálogo se consulta y modifica solo desde Express, con credenciales de servidor.
-- Evita acceso directo desde PostgREST con las claves anon/authenticated.
ALTER TABLE public.catalogo_leyes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_articulos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.catalogo_leyes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.catalogo_articulos FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.catalogo_leyes TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.catalogo_articulos TO service_role;

COMMIT;
