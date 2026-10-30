/* Composición compartida. Cada página declara sus columnas y sus indicadores. */
(function () {
  "use strict";
  var h = SB.h,
    ui = SB.ui;
  function metrics(list) {
    return (
      '<section class="kpi-grid">' +
      list
        .map(function (k, i) {
          return ui.kpi(k[0], k[1], k[2], null, k[3], i === 0);
        })
        .join("") +
      "</section>"
    );
  }
  function note(text, type) {
    return (
      '<div class="technical-alert ' +
      (type || "info") +
      '">' +
      h.icon(type === "error" ? "triangle-alert" : "info") +
      "<span>" +
      text +
      "</span></div>"
    );
  }
  function chart(title, subtitle, id, hasRows, inside) {
    return (
      '<section class="card">' +
      ui.cardHeader(title, subtitle) +
      '<div class="card-body">' +
      (hasRows
        ? '<div class="chart-frame"><canvas id="' +
          id +
          '" role="img" aria-label="' +
          h.escape(title + "; los valores se detallan en el reporte.") +
          '"></canvas></div>' +
          (inside || "")
        : h.empty()) +
      "</div></section>"
    );
  }
  function panel(title, value, text, foot, icon) {
    return (
      '<section class="metric-panel"><span class="metric-icon">' +
      h.icon(icon || "coffee") +
      "</span><h2>" +
      title +
      '</h2><strong class="big-number num">' +
      value +
      "</strong><p>" +
      text +
      '</p><div class="compact-note">' +
      foot +
      "</div></section>"
    );
  }
  function listPanel(title, items, foot) {
    return (
      '<section class="card priority-card">' +
      ui.cardHeader(title, "Prioridades de la selección") +
      '<div class="card-body">' +
      (items.length
        ? '<div class="priority-list">' +
          items
            .map(function (i) {
              return (
                '<div class="priority-item"><span class="priority-icon">' +
                h.icon(i.icon || "circle-alert") +
                "</span><div><strong>" +
                h.escape(i.title) +
                "</strong><small>" +
                h.escape(i.text) +
                '</small></div><span class="priority-value">' +
                h.escape(i.value) +
                "</span></div>"
              );
            })
            .join("") +
          "</div>"
        : '<p class="help-line">No hay pendientes para esta selección.</p>') +
      '<p class="compact-note">' +
      foot +
      "</p></div></section>"
    );
  }
  function field(f, r) {
    return f[2] ? f[2](r[f[1]], r) : r[f[1]];
  }
  function register(def) {
    ui.mount(
      def.id,
      function (c) {
        var m = def.metrics(c);
        if (["cash","inventory"].includes(def.id) && !c.rows.length) m = m.map(k => [k[0],"Sin registros",k[2],k[3]]);
        var
          cols = (typeof def.columns === "function" ? def.columns(c) : def.columns).concat([
            {
              key: "action",
              label: '<span class="sr-only">Detalle</span>',
              sortable: false,
              align: "right",
              render: function (r) {
                return ui.detailButton(r.id, r.productName || r.id);
              },
            },
          ]);
        ui.setExport(function () {
          var fields = typeof def.exportFields === "function" ? def.exportFields(c) : def.exportFields;
          return {
            title: typeof def.exportTitle === "function" ? def.exportTitle(c) : c.page.title,
            metadata: def.metadata ? def.metadata(c) : [],
            formatId: def.formatId ? def.formatId(c) : null,
            totals: def.totals ? def.totals(c) : null,
            kpis: m.map(function (k) {
              return [k[0], k[1]];
            }),
            headers: fields.map(function (f) {
              return f[0];
            }),
            rows: ui.tableRows(def.id).map(function (r) {
              return fields.map(function (f) {
                return field(f, r);
              });
            }),
          };
        });
        var table = ui.table({
          id: def.id,
          title: typeof def.tableTitle === "function" ? def.tableTitle(c) : def.tableTitle,
          subtitle:
            typeof def.subtitle === "function" ? def.subtitle(c) : def.subtitle,
          rows: def.tableRows ? def.tableRows(c) : c.rows,
          searchable: def.searchable !== false,
          headerGroups: def.headerGroups ? def.headerGroups(c) : [],
          searchFields: def.searchFields || [
            "id",
            "productName",
            "thirdParty",
            "batch",
            "reference",
            "statusLabel",
          ],
          searchPlaceholder:
            def.searchPlaceholder || "Buscar producto o referencia…",
          sortKey: def.sortKey || "id",
          sortDir: def.sortDir || "desc",
          columns: cols,
          onDetail: function (r) {
            ui.recordDetail(
              def.detailTitle || "Detalle del registro",
              r,
              def.detailFields.map(function (f) {
                return [f[0], field(f, r), !!f[3]];
              }),
              typeof def.detailNote === "function"
                ? def.detailNote(r, c)
                : def.detailNote,
            );
          },
        });
        return (
          (def.before ? def.before(c) : "") + metrics(m) +
          '<div class="report-grid">' +
          def.chart(c) +
          def.side(c) +
          "</div>" +
          table +
          (def.notes ? def.notes(c) : "")
        );
      },
      function (c) {
        if (c.rows.length && def.after) def.after(c);
      },
    );
  }
  function col(key, label, format, right) {
    return {
      key: key,
      label: label,
      align: right ? "right" : undefined,
      render: format
        ? function (r) {
            return format(r[key], r);
          }
        : key === "productName" ? function (r) {
            var p = SB.data.products.find(p => p.id === r.product);
            return '<span class="portal-product-cell">' + (p ? h.photo(p) : "") +
              '<span>' + h.escape(r.productName) + '</span></span>';
          } : undefined,
    };
  }
  function ref(v) {
    return h.reference(v);
  }
  function status(v, r) {
    return h.status(r.status, r.statusLabel);
  }
  function quantity(v, r) {
    return h.qty(v, r.unit);
  }
  function money(v) {
    return h.moneyFull(v);
  }
  SB.report = {
    register: register,
    chart: chart,
    panel: panel,
    listPanel: listPanel,
    note: note,
    col: col,
    ref: ref,
    status: status,
    quantity: quantity,
    money: money,
  };
})();
