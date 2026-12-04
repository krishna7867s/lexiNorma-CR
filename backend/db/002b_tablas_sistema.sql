-- Tablas operativas, RAG, facturación, integraciones, bitácoras y gobernanza (PostgreSQL)
CREATE TABLE IF NOT EXISTS public.documentos (
  id_documento bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_expediente bigint NOT NULL REFERENCES public.expedientes(id_expediente),
  titulo varchar(200) NOT NULL,
  categoria varchar(40) NOT NULL,
  version integer NOT NULL DEFAULT 1,
  fecha_vigencia_inicio date NOT NULL,
  fecha_vigencia_fin date NULL,
  estado_vigencia varchar(20) NOT NULL CHECK (estado_vigencia IN ('vigente', 'historico', 'borrador')),
  estado_indexacion varchar(20) NOT NULL DEFAULT 'pendiente' CHECK (estado_indexacion IN ('pendiente', 'indexado', 'error')),
  nivel_acceso varchar(20) NOT NULL DEFAULT 'cliente' CHECK (nivel_acceso IN ('cliente', 'interno')),
  ruta_archivo varchar(255) NOT NULL,
  subido_por bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fragmentos_rag (
  id_fragmento bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_documento bigint NOT NULL REFERENCES public.documentos(id_documento) ON DELETE CASCADE,
  numero_seccion varchar(30) NOT NULL,
  contenido_texto text NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.proveedores_clientes_hacienda (
  id_entidad bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  identificacion varchar(12) NOT NULL UNIQUE,
  tipo_identificacion varchar(20) NOT NULL CHECK (tipo_identificacion IN ('fisica', 'juridica', 'dimex')),
  nombre_razon_social varchar(160) NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tipos_cambio_bccr (
  id_tipo_cambio bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fecha date NOT NULL UNIQUE,
  compra numeric(10,4) NOT NULL,
  venta numeric(10,4) NOT NULL,
  fuente varchar(30) NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.facturas (
  id_factura bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  numero_factura varchar(64) NOT NULL,
  id_entidad bigint NOT NULL REFERENCES public.proveedores_clientes_hacienda(id_entidad),
  id_expediente bigint NOT NULL REFERENCES public.expedientes(id_expediente),
  fecha_emision date NOT NULL,
  moneda char(3) NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  subtotal numeric(14,2) NOT NULL,
  impuestos numeric(14,2) NOT NULL,
  total numeric(14,2) NOT NULL,
  tipo_cambio_aplicado numeric(10,4) NULL,
  total_crc_equivalente numeric(16,2) NULL,
  origen varchar(20) NOT NULL DEFAULT 'lector',
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id_entidad, numero_factura)
);

CREATE TABLE IF NOT EXISTS public.tickets_consultas (
  id_ticket bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_usuario_cliente bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  id_expediente bigint NOT NULL REFERENCES public.expedientes(id_expediente),
  asunto varchar(160) NOT NULL,
  mensaje text NOT NULL,
  prioridad varchar(20) NOT NULL DEFAULT 'normal',
  categoria varchar(30) NOT NULL DEFAULT 'general',
  respuesta_sugerida_ia text NULL,
  estado varchar(20) NOT NULL DEFAULT 'en_revision',
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bitacoras_agentes (
  id_bitacora bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre_agente varchar(50) NOT NULL,
  id_usuario bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  rol_ejecutor varchar(40) NOT NULL,
  entrada_resumida varchar(255) NOT NULL,
  estado_ejecucion varchar(20) NOT NULL CHECK (estado_ejecucion IN ('completada', 'pendiente', 'error')),
  contexto_rag_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  version_plantilla varchar(30) NOT NULL,
  semaforo_coherencia varchar(16) NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bitacoras_integraciones (
  id_bitacora_integracion bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  servicio varchar(40) NOT NULL,
  endpoint_accion varchar(120) NOT NULL,
  estado_http integer NULL,
  exito boolean NOT NULL,
  detalle_respuesta varchar(255) NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.solicitudes_eliminacion_datos (
  id_solicitud bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_usuario bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  identidad_confirmada boolean NOT NULL DEFAULT false,
  estado varchar(20) NOT NULL CHECK (estado IN ('pendiente', 'confirmada', 'resuelta')),
  detalle_retencion_legal text NULL,
  fecha_solicitud timestamptz NOT NULL DEFAULT now(),
  fecha_resolucion timestamptz NULL
);
