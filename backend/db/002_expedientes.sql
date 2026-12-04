-- Esquema PostgreSQL de expedientes (LexiNorma CR)
CREATE TABLE IF NOT EXISTS public.expedientes (
  id_expediente bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo_caso varchar(30) NOT NULL UNIQUE,
  titulo varchar(160) NOT NULL,
  descripcion text,
  id_cliente bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  id_abogado_responsable bigint NULL REFERENCES public.usuarios(id_usuario),
  estado varchar(20) NOT NULL DEFAULT 'activo',
  creado_en timestamptz NOT NULL DEFAULT now()
);
