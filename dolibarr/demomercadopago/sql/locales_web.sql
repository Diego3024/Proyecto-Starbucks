-- Locales de atención de la tienda web (uno por departamento del Perú; códigos ISO 3166-2:PE).
-- La tienda los muestra al comprar; el pedido guarda el local elegido en llx_demomp_web_cart.local_code.
-- sede_id = sede simulada que atiende ese local en los reportes (sbpe_sede); NULL si aún no se asigna.
-- Idempotente. No cambia stock, precios, pagos ni pedidos existentes.
CREATE TABLE IF NOT EXISTS llx_demomp_local (
  rowid INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  entity INT NOT NULL DEFAULT 1,
  code VARCHAR(32) NOT NULL,
  label VARCHAR(80) NOT NULL,
  departamento VARCHAR(60) NOT NULL,
  sede_id INT NULL,
  active TINYINT NOT NULL DEFAULT 1,
  position INT NOT NULL DEFAULT 0,
  datec DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  tms TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_demomp_local (entity, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO llx_demomp_local (entity, code, label, departamento, sede_id, position) VALUES
(1,'PE-AMA','Amazonas','Amazonas',5,10),(1,'PE-ANC','Áncash','Áncash',4,20),(1,'PE-APU','Apurímac','Apurímac',3,30),
(1,'PE-ARE','Arequipa','Arequipa',2,40),(1,'PE-AYA','Ayacucho','Ayacucho',1,50),(1,'PE-CAJ','Cajamarca','Cajamarca',4,60),
(1,'PE-CAL','Callao','Callao',1,70),(1,'PE-CUS','Cusco','Cusco',3,80),(1,'PE-HUV','Huancavelica','Huancavelica',1,90),
(1,'PE-HUC','Huánuco','Huánuco',1,100),(1,'PE-ICA','Ica','Ica',1,110),(1,'PE-JUN','Junín','Junín',1,120),
(1,'PE-LAL','La Libertad','La Libertad',4,130),(1,'PE-LAM','Lambayeque','Lambayeque',5,140),(1,'PE-LIM','Lima','Lima',1,150),
(1,'PE-LOR','Loreto','Loreto',1,160),(1,'PE-MDD','Madre de Dios','Madre de Dios',3,170),(1,'PE-MOQ','Moquegua','Moquegua',2,180),
(1,'PE-PAS','Pasco','Pasco',1,190),(1,'PE-PIU','Piura','Piura',6,200),(1,'PE-PUN','Puno','Puno',2,210),
(1,'PE-SAM','San Martín','San Martín',5,220),(1,'PE-TAC','Tacna','Tacna',2,230),(1,'PE-TUM','Tumbes','Tumbes',6,240),(1,'PE-UCA','Ucayali','Ucayali',1,250);

-- Columna opcional en el carrito web: los pedidos anteriores quedan con NULL («sin local»).
SET @existe := (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='llx_demomp_web_cart' AND column_name='local_code');
SET @sql := IF(@existe=0, 'ALTER TABLE llx_demomp_web_cart ADD COLUMN local_code VARCHAR(32) NULL', 'SELECT ''local_code ya existe''');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;
