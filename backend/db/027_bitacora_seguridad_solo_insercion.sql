BEGIN;

-- La bitácora de seguridad (cambios de rol, bloqueos y desbloqueos) es de solo inserción (RF-30).
CREATE OR REPLACE FUNCTION lexinorma_private.proteger_bitacora_seguridad()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'La bitacora de seguridad solo admite inserciones';
END;
$$;

DROP TRIGGER IF EXISTS bitacora_seguridad_solo_insercion ON lexinorma_private.bitacora_seguridad;
CREATE TRIGGER bitacora_seguridad_solo_insercion
BEFORE UPDATE OR DELETE OR TRUNCATE ON lexinorma_private.bitacora_seguridad
FOR EACH STATEMENT EXECUTE FUNCTION lexinorma_private.proteger_bitacora_seguridad();

COMMIT;
