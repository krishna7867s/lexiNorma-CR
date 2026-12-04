-- Esquema PostgreSQL de seguridad y cuentas (LexiNorma CR)
CREATE TABLE IF NOT EXISTS public.roles (
  id_rol bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre varchar(40) NOT NULL UNIQUE,
  descripcion varchar(255) NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.usuarios (
  id_usuario bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre_completo varchar(160) NOT NULL,
  cedula_identificacion varchar(30) NULL UNIQUE,
  correo varchar(254) NULL UNIQUE,
  password_hash varchar(255) NOT NULL,
  telefono varchar(30) NULL,
  estado varchar(20) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo', 'suspendido')),
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.usuario_roles (
  id_usuario_rol bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_usuario bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  id_rol bigint NOT NULL REFERENCES public.roles(id_rol),
  asignado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id_usuario, id_rol)
);

CREATE TABLE IF NOT EXISTS public.tokens_cuenta (
  id_token bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_usuario bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  hash_token varchar(255) NOT NULL UNIQUE,
  tipo varchar(20) NOT NULL CHECK (tipo IN ('sesion', 'recuperacion')),
  expira_en timestamptz NOT NULL,
  usado_en timestamptz NULL
);
