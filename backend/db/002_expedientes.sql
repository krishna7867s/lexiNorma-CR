CREATE TABLE IF NOT EXISTS expedientes (
  id_expediente BIGINT AUTO_INCREMENT PRIMARY KEY,
  codigo_caso VARCHAR(30) NOT NULL UNIQUE,
  titulo VARCHAR(160) NOT NULL,
  descripcion TEXT,
  id_cliente BIGINT NOT NULL,
  id_abogado_responsable BIGINT NULL,
  estado VARCHAR(20) NOT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_cliente) REFERENCES usuarios (id_usuario),
  FOREIGN KEY (id_abogado_responsable) REFERENCES usuarios (id_usuario)
) ENGINE=InnoDB;
