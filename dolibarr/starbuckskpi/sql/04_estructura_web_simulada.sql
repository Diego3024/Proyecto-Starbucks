-- Estructura para los reportes 21, 22 y 23 (integración web) con datos ACADÉMICOS SIMULADOS.
-- Separada a propósito de llx_demomercadopago_sale y llx_demomp_web_cart: el conciliador y la tienda
-- operativa leen esas tablas de producción; aquí no hay cobros, reservas ni llamadas a Mercado Pago.
-- Idempotente (IF NOT EXISTS). Requiere sbpe_sede (cohorte Perú instalada).

CREATE TABLE IF NOT EXISTS sbpe_carga (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(32) NOT NULL UNIQUE,
  descripcion VARCHAR(255) NOT NULL,
  aplicada_en DATETIME NOT NULL,
  resumen LONGTEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Un pedido de la tienda web. Los instantes permiten reconstruir su estado a cualquier fecha de corte.
CREATE TABLE IF NOT EXISTS sbpe_web_pedido (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ref VARCHAR(24) NOT NULL UNIQUE,
  entity INT NOT NULL DEFAULT 1,
  sede_id INT NOT NULL,
  cliente_id INT NULL,
  creado_en DATETIME NOT NULL,
  unidades INT NOT NULL,
  monto_ttc DECIMAL(16,2) NOT NULL,
  estado VARCHAR(20) NOT NULL COMMENT 'Estado final al corte de la carga: paid, sync_failed, pending, cancelled, rejected, expired',
  intentos INT NOT NULL DEFAULT 0,
  aprobado_en DATETIME NULL COMMENT 'Pago aprobado (simulado)',
  sincronizado_en DATETIME NULL COMMENT 'Pedido y factura nativos creados en Dolibarr',
  cerrado_en DATETIME NULL COMMENT 'Cancelado, rechazado o expirado',
  fk_commande INT NULL,
  fk_facture INT NULL,
  stock_descontado TINYINT NOT NULL DEFAULT 0,
  comprobante VARCHAR(64) NULL,
  comprobante_en DATETIME NULL,
  correo_estado VARCHAR(20) NOT NULL DEFAULT 'pending',
  correo_intentos INT NOT NULL DEFAULT 0,
  correo_enviado_en DATETIME NULL,
  es_demo TINYINT NOT NULL DEFAULT 1,
  KEY idx_creado (creado_en), KEY idx_sede (sede_id), KEY idx_factura (fk_facture),
  CONSTRAINT sbpe_web_pedido_sede FOREIGN KEY (sede_id) REFERENCES sbpe_sede (id),
  CONSTRAINT sbpe_web_pedido_estado CHECK (estado IN ('paid','sync_failed','pending','cancelled','rejected','expired'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sbpe_web_intento (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  fk_pedido INT NOT NULL,
  intentado_en DATETIME NOT NULL,
  resultado VARCHAR(20) NOT NULL COMMENT 'approved, rejected, expired',
  detalle VARCHAR(120) NULL,
  KEY idx_pedido (fk_pedido),
  CONSTRAINT sbpe_web_intento_pedido FOREIGN KEY (fk_pedido) REFERENCES sbpe_web_pedido (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sbpe_web_incidencia (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  fk_pedido INT NULL,
  sede_id INT NOT NULL,
  tipo VARCHAR(30) NOT NULL COMMENT 'SYNC_FALLIDA, CORREO_FALLIDO, COMPROBANTE_FALTANTE, WEBHOOK_REINTENTO',
  abierta_en DATETIME NOT NULL,
  cerrada_en DATETIME NULL,
  detalle VARCHAR(160) NULL,
  es_demo TINYINT NOT NULL DEFAULT 1,
  KEY idx_abierta (abierta_en), KEY idx_tipo (tipo),
  CONSTRAINT sbpe_web_incidencia_pedido FOREIGN KEY (fk_pedido) REFERENCES sbpe_web_pedido (id),
  CONSTRAINT sbpe_web_incidencia_sede FOREIGN KEY (sede_id) REFERENCES sbpe_sede (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- Clientes potenciales y local de atención (EXT2526P, 29/10/2026) ----
-- Registro en la tienda web (simulado): cuándo, por qué medio llegó y qué local (departamento) eligió.
CREATE TABLE IF NOT EXISTS sbpe_web_registro (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cliente_id INT NOT NULL,
  registrado_en DATETIME NOT NULL,
  origen VARCHAR(30) NOT NULL COMMENT 'Instagram, Facebook, Google, TikTok, Referido, QR en tienda',
  local_code VARCHAR(32) NOT NULL COMMENT 'llx_demomp_local.code',
  acepta_promos TINYINT NOT NULL DEFAULT 0,
  es_demo TINYINT NOT NULL DEFAULT 1,
  UNIQUE KEY uk_registro_cliente (cliente_id), KEY idx_registro_fecha (registrado_en), KEY idx_registro_local (local_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SET @existe := (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='sbpe_web_pedido' AND column_name='local_code');
SET @sql := IF(@existe=0, 'ALTER TABLE sbpe_web_pedido ADD COLUMN local_code VARCHAR(32) NULL AFTER sede_id, ADD KEY idx_local (local_code)', 'SELECT ''local_code ya existe''');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;
