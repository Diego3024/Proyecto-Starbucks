<?php
/** Dashboard structure and academic recommendations; numeric values come from lib/live.php. */
return array (
  1 =>
  array (
    'title' => 'Inventario y abastecimiento',
    'subtitle' => 'Disponibilidad, merma, quiebres, demanda y compras',
    'reports' =>
    array (
      0 =>
      array (
        'id' => '3.7.1.1',
        'title' => 'Productos con menor stock',
        'priority' => 'Crítica',
        'decision' => 'Confirmar el conteo y solicitar reposición o un traslado autorizado.',
        'outcome' => 'Mantener disponibles las bebidas sin sobrecomprar.',
        'link' => '/product/reassort.php?type=0',
      ),
      1 =>
      array (
        'id' => '3.7.1.2',
        'title' => 'Productos próximos a vencer y merma',
        'priority' => 'Crítica',
        'decision' => 'Aplicar primero el lote apto más antiguo y retirar el vencido.',
        'outcome' => 'Reducir merma y evitar el uso de productos no seguros.',
        'link' => '/product/stock/productlot_list.php',
      ),
      2 =>
      array (
        'id' => '3.7.1.3',
        'title' => 'Quiebres de stock',
        'priority' => 'Crítica',
        'decision' => 'Priorizar el insumo afectado y actualizar la oferta del canal.',
        'outcome' => 'Reducir ventas perdidas y medir la mejora del abastecimiento.',
        'link' => '/product/stock/movement_list.php',
      ),
      3 =>
      array (
        'id' => '3.7.1.4',
        'title' => 'Predicción de demanda',
        'priority' => 'En desarrollo',
        'decision' => 'Comparar el modelo con una previsión sencilla antes de modificar pedidos.',
        'outcome' => 'Prepararse para picos sin automatizar decisiones no validadas.',
        'link' => '/commande/list.php',
      ),
      4 =>
      array (
        'id' => '3.7.1.5',
        'title' => 'Desempeño y riesgo de proveedores',
        'priority' => 'Alta',
        'decision' => 'Revisar incumplimientos repetidos y preparar alternativas aprobadas.',
        'outcome' => 'Proteger la continuidad y la consistencia de las recetas.',
        'link' => '/fourn/commande/list.php',
      ),
      5 =>
      array (
        'id' => '3.7.1.6',
        'title' => 'Órdenes de compra pendientes',
        'priority' => 'Alta',
        'decision' => 'Reclamar entregas atrasadas antes de emitir un pedido duplicado.',
        'outcome' => 'Acortar la respuesta ante faltantes.',
        'link' => '/fourn/commande/list.php',
      ),
    ),
  ),
  2 =>
  array (
    'title' => 'Ventas y rentabilidad',
    'subtitle' => 'Jornada, categoría, canal y ticket promedio',
    'reports' =>
    array (
      0 =>
      array (
        'id' => '3.7.2.1',
        'title' => 'Ventas durante la jornada',
        'priority' => 'Alta',
        'decision' => 'Comparar transacciones y capacidad antes de activar una promoción.',
        'outcome' => 'Cumplir la meta sin perjudicar el servicio.',
        'link' => '/compta/facture/list.php',
      ),
      1 =>
      array (
        'id' => '3.7.2.2',
        'title' => 'Margen de contribución por categoría',
        'priority' => 'Alta',
        'decision' => 'Revisar promociones de alta venta y bajo margen.',
        'outcome' => 'Favorecer productos rentables que puedan prepararse con calidad.',
        'link' => '/compta/facture/list.php',
      ),
      2 =>
      array (
        'id' => '3.7.2.3',
        'title' => 'Rentabilidad por canal',
        'priority' => 'Alta',
        'decision' => 'Ajustar promociones o condiciones del canal con bajo margen.',
        'outcome' => 'Evitar que más pedidos oculten menor contribución.',
        'link' => '/compta/facture/list.php',
      ),
      3 =>
      array (
        'id' => '3.7.2.4',
        'title' => 'Ticket promedio',
        'priority' => 'Alta',
        'decision' => 'Contrastar ticket, frecuencia y margen antes de ofrecer complementos.',
        'outcome' => 'Aumentar el valor de compra de forma sostenible.',
        'link' => '/compta/facture/list.php',
      ),
    ),
  ),
  3 =>
  array (
    'title' => 'Servicio y capacidad',
    'subtitle' => 'Puntualidad de entregas y eficiencia de la tienda',
    'reports' =>
    array (
      0 =>
      array (
        'id' => '3.7.3.1',
        'title' => 'Pedidos entregados a tiempo',
        'priority' => 'Crítica',
        'decision' => 'Ajustar secuencia de pedidos y revisar tramos de retraso.',
        'outcome' => 'Mejorar puntualidad sin atribuir a tienda demoras externas.',
        'link' => '/commande/list.php',
      ),
      1 =>
      array (
        'id' => '3.7.3.2',
        'title' => 'Eficiencia operativa de la tienda',
        'priority' => 'Crítica',
        'decision' => 'Redistribuir apoyo entre estaciones o ajustar la promesa de entrega.',
        'outcome' => 'Evitar saturación y conservar la experiencia.',
        'link' => '/commande/list.php',
      ),
    ),
  ),
  4 =>
  array (
    'title' => 'Clientes y experiencia',
    'subtitle' => 'Recurrencia, abandono, satisfacción y reclamos',
    'reports' =>
    array (
      0 =>
      array (
        'id' => '3.7.4.1',
        'title' => 'Frecuencia y recurrencia de compra',
        'priority' => 'Alta',
        'decision' => 'Comparar visitas antes y después de campañas.',
        'outcome' => 'Medir si la experiencia impulsa visitas repetidas.',
        'link' => '/societe/list.php',
      ),
      1 =>
      array (
        'id' => '3.7.4.2',
        'title' => 'Riesgo de abandono',
        'priority' => 'En desarrollo',
        'decision' => 'Probar una acción acotada y comprobar su efecto.',
        'outcome' => 'Validar el indicador antes de automatizar campañas.',
        'link' => '/societe/list.php',
      ),
      2 =>
      array (
        'id' => '3.7.4.3',
        'title' => 'Satisfacción del cliente',
        'priority' => 'Alta',
        'decision' => 'Examinar canales con menor valoración junto a tiempos y reclamos.',
        'outcome' => 'Priorizar mejoras basadas en evidencia.',
        'link' => '/ticket/list.php',
      ),
      3 =>
      array (
        'id' => '3.7.4.4',
        'title' => 'Reclamos y tiempo de resolución',
        'priority' => 'Crítica',
        'decision' => 'Asignar casos abiertos y escalar causas repetidas.',
        'outcome' => 'Resolver más rápido y evitar recurrencia.',
        'link' => '/ticket/list.php',
      ),
    ),
  ),
  5 =>
  array (
    'title' => 'Personal y tecnología',
    'subtitle' => 'Carga de trabajo y disponibilidad de sistemas',
    'reports' =>
    array (
      0 =>
      array (
        'id' => '3.7.5.1',
        'title' => 'Dotación y carga de trabajo',
        'priority' => 'Alta',
        'decision' => 'Ajustar descansos o apoyo durante la hora más demandada.',
        'outcome' => 'Reducir sobrecarga y sostener tiempos realistas.',
        'link' => '/user/list.php',
      ),
      1 =>
      array (
        'id' => '3.7.5.2',
        'title' => 'Disponibilidad de sistemas críticos',
        'priority' => 'Crítica',
        'decision' => 'Activar contingencia y comunicar los canales afectados.',
        'outcome' => 'Recuperar la venta y seguir incidencias verificables.',
        'link' => '/ticket/list.php',
      ),
    ),
  ),
  6 =>
  array (
    'title' => 'Gerencia',
    'subtitle' => 'Resumen, alertas y escenarios estratégicos',
    'reports' =>
    array (
      0 =>
      array (
        'id' => '3.7.6.1',
        'title' => 'Resumen de KPI',
        'priority' => 'Alta',
        'decision' => 'Comparar tendencias antes de asignar una revisión.',
        'outcome' => 'Identificar desviaciones fundamentadas.',
        'link' => '/index.php',
      ),
      1 =>
      array (
        'id' => '3.7.6.2',
        'title' => 'Alertas ejecutivas',
        'priority' => 'Crítica',
        'decision' => 'Priorizar quiebres, incidentes digitales y reclamos acumulados.',
        'outcome' => 'Reducir tiempo de respuesta sin duplicar reportes operativos.',
        'link' => '/index.php',
      ),
      2 =>
      array (
        'id' => '3.7.6.3',
        'title' => 'Simulación de escenarios',
        'priority' => 'En desarrollo',
        'decision' => 'Validar supuestos antes de decidir cambios comerciales.',
        'outcome' => 'Anticipar efectos sin tratar la estimación como pronóstico seguro.',
        'link' => '/index.php',
      ),
    ),
  ),
);
