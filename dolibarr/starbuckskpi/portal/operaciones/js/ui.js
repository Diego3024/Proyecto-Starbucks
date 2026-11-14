(function () {
  "use strict";
  var h = SB.h,
    state,
    currentPage,
    drawPage,
    afterRender,
    tables = [],
    exportSource = null,
    context;
  var root = document.body.dataset.page === "sales" ? "" : "../";
  function asset(path) {
    return SB_BOOTSTRAP.assets + path.replace(/^assets\//, "");
  }
  function link(id) { return SB.portalLink(id, state); }
  function icons() {
    if (window.lucide) lucide.createIcons({ attrs: { "stroke-width": 1.7 } });
  }
  function choice(id, label, iconName, options, value) {
    return (
      '<label class="filter-control">' +
      h.icon(iconName) +
      '<span class="sr-only">' +
      label +
      '</span><select id="' +
      id +
      '">' +
      options
        .map(function (o) {
          return (
            '<option value="' +
            h.escape(o.id) +
            '"' +
            (value === o.id ? " selected" : "") +
            ">" +
            h.escape(o.name) +
            "</option>"
          );
        })
        .join("") +
      "</select></label>"
    );
  }
  function calendar(value, page, today) {
    var fixed = ["stock", "expiry"].includes(page);
    return '<label class="filter-control date-control">' + h.icon("calendar-days") +
      '<span class="sr-only">Fecha de corte</span><input id="date-filter" type="date" aria-label="Fecha de corte" value="' + h.escape(value) +
      '" max="' + h.escape(today) + '"' + (fixed ? ' disabled title="Esta vista muestra el saldo actual"' : '') + ' required></label>';
  }
  function shell() {
    var nav = SB.config.pages
      .map(function (p) {
        return (
          '<a class="nav-item' +
          (p.id === currentPage.id ? " active" : "") +
          '" href="' +
          link(p.id) +
          '"' +
          (p.id === currentPage.id ? ' aria-current="page"' : "") +
          ">" +
          h.icon(p.icon) +
          "<span>" +
          p.shortTitle +
          "</span>" +
          (p.id === currentPage.id
            ? h.icon("chevron-right", "nav-arrow")
            : "") +
          "</a>"
        );
      })
      .join("");
    var filters =
      calendar(state.date, currentPage.id, SB_BOOTSTRAP.meta.today) +
      choice(
        "warehouse-filter",
        "Almacén",
        "warehouse",
        currentPage.id === "ledger" ? SB.config.warehouses.filter(w => !["all", "0"].includes(w.id)) : SB.config.warehouses,
        state.warehouse,
      );
    if (currentPage.academic)
      filters += '<span class="badge provider-badge">' + h.icon("calendar-range") + "Mes hasta la fecha elegida</span>";
    else if (currentPage.id === "ledger")
      filters +=
        choice(
          "product-filter",
          "Producto",
          "package",
          SB.data.products.map(function (p) {
            return { id: p.id, name: p.name };
          }),
          state.product,
        ) +
        '<span class="badge provider-badge">' +
        h.icon("calendar-range") +
        "Mes hasta el corte</span>" + choice("ledger-format", "Formato de kárdex", "columns-3", [{id:"physical",name:"12.1 · Unidades físicas"},{id:"valued",name:"13.1 · Valorizado"}], state.ledgerFormat);
    else if (currentPage.statuses.length)
      filters += choice(
        "status-filter",
        currentPage.statusLabel,
        "list-filter",
        [
          {
            id: "all",
            name:
              currentPage.id === "sales"
                ? "Todas las situaciones"
                : "Todas las situaciones",
          },
        ].concat(currentPage.statuses),
        state.status,
      );
    if (currentPage.id === "orders")
      filters += choice(
        "kind-filter",
        "Tipo de pedido",
        "truck",
        [
          { id: "all", name: "Clientes y compras" },
          { id: "client", name: "Pedidos de clientes" },
          { id: "supplier", name: "Compras a proveedores" },
        ],
        state.kind,
      );
    document.getElementById("app").innerHTML =
      '<a class="skip-link" href="#main-content">Ir al contenido</a><div class="app-shell"><div id="mobile-backdrop" class="mobile-backdrop"></div><aside class="sidebar" id="sidebar" aria-label="Navegación principal"><a href="' +
      link("sales") +
      '" class="brand" aria-label="Starbucks, área operativa">' +
      emblem() +
      '<div><div class="brand-name">STARBUCKS</div><div class="brand-subtitle">OPERATIONS CENTER</div></div></a><div class="nav-section">ÁREA OPERATIVA</div><nav>' +
      nav +
      '</nav><div class="sidebar-note">' +
      h.icon("coffee") +
      '<strong>Cada jornada cuenta.<br>Cada detalle también.</strong><p>Ventas, caja e inventario<br>en una sola mirada.</p></div><div class="sidebar-profile"><div class="avatar">OP</div><div><strong>Equipo operativo</strong><small>Reportes de la jornada</small></div><span class="profile-dot" aria-hidden="true"></span></div></aside><div class="main-shell"><header class="topbar"><button class="icon-button mobile-menu" id="menu-toggle" aria-label="Abrir navegación" aria-expanded="false" aria-controls="sidebar">' +
      h.icon("menu") +
      '</button><span class="mobile-logo">STARBUCKS</span><div class="breadcrumbs">' +
      h.icon("house") +
      '<span>/</span><span>Reportes</span><span>/</span><span>Área operativa</span></div><div class="topbar-right"><span class="topbar-date">' +
      h.icon("calendar-days") +
      'Lectura de Dolibarr</span><button class="icon-button" id="help-button" aria-label="Información sobre estos reportes">' +
      h.icon("circle-help") +
      '</button><span class="topbar-divider"></span><div class="top-profile"><div class="avatar">OP</div><div><strong>Operaciones</strong><small>Área operativa</small></div></div></div></header><main class="content" id="main-content"><section class="page-heading"><div><div class="eyebrow">CONTROL DE LA OPERACIÓN <span>' +
      String(SB.config.pages.indexOf(currentPage) + 1).padStart(2, "0") +
      " / " + String(SB.config.pages.length).padStart(2, "0") + '</span></div><div class="heading-title"><h1>' +
      currentPage.title +
      '</h1><span class="badge badge-demo">Datos de Dolibarr</span></div><p>' +
      currentPage.description +
      '</p></div><div class="page-actions"><button class="btn" id="refresh-button">' +
      h.icon("refresh-cw") +
      'Actualizar</button><div class="export-control"><button class="btn btn-primary" id="export-toggle" aria-expanded="false" aria-controls="export-menu">' +
      h.icon("download") +
      "Exportar reporte" +
      h.icon("chevron-down") +
      '</button><div id="export-menu" class="export-menu" hidden><button data-export="pdf">' +
      h.icon("file-text") +
      'Descargar PDF</button><button data-export="csv">' +
      h.icon("sheet") +
      'Descargar CSV</button><button data-export="print">' +
      h.icon("printer") +
      'Imprimir reporte</button></div></div></div></section><section class="filters operations-filters" aria-label="Filtros del reporte"><span class="filter-label">' +
      h.icon("sliders-horizontal") +
      "Filtrar</span>" +
      filters +
      '<button class="btn btn-quiet" id="reset-filters" aria-label="Restablecer filtros">' +
      h.icon("rotate-ccw") +
      'Restablecer</button></section><div id="report-content"></div><footer class="page-footer"><span>STARBUCKS · Área operativa / Control diario</span><span>Prototipo académico · Datos académicos del ERP</span></footer></main></div></div><div class="toast-stack" id="toast-stack" aria-live="polite" aria-atomic="true"></div><dialog class="app-dialog" id="detail-dialog" aria-labelledby="dialog-title"><div class="dialog-header"><h2 id="dialog-title"></h2><button class="icon-button" id="dialog-close" aria-label="Cerrar detalle">' +
      h.icon("x") +
      '</button></div><div class="dialog-content" id="dialog-content"></div></dialog>';
    [
      ["date", "date-filter"],
      ["warehouse", "warehouse-filter"],
      ["status", "status-filter"],
      ["product", "product-filter"],
      ["kind", "kind-filter"],
      ["ledgerFormat", "ledger-format"],
    ].forEach(function (pair) {
      var el = document.getElementById(pair[1]);
      if (el)
        el.addEventListener("change", function () {
          if (pair[0] === "date" && (!SB.store.validDate(this.value, SB_BOOTSTRAP.meta.today) || !this.checkValidity())) {
            this.value = state.date;
            this.reportValidity();
            return;
          }
          state[pair[0]] = this.value;
          updateState();
          // Ventas y caja se leen del servidor por fecha; el kárdex, por producto y almacén.
          if (((currentPage.id === "sales" || currentPage.id === "cash") && pair[0] === "date") || (currentPage.id === "ledger" && (pair[0] === "product" || pair[0] === "warehouse"))) location.reload();
          else render();
        });
    });
    var dateInput = document.getElementById("date-filter");
    dateInput.addEventListener("click", function () { if (!this.disabled && this.showPicker) { try { this.showPicker(); } catch (e) {} } });
    document
      .getElementById("reset-filters")
      .addEventListener("click", function () {
        state = defaults();
        updateState();
        location.reload();
      });
    document
      .getElementById("refresh-button")
      .addEventListener("click", function () {
        render();
        location.reload();
      });
    document.getElementById("help-button").addEventListener("click", showHelp);
    document
      .getElementById("dialog-close")
      .addEventListener("click", function () {
        document.getElementById("detail-dialog").close();
      });
    document
      .getElementById("detail-dialog")
      .addEventListener("click", function (e) {
        if (e.target === this) {
          var b = this.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            this.close();
        }
      });
    document
      .getElementById("export-toggle")
      .addEventListener("click", function () {
        var m = document.getElementById("export-menu");
        m.hidden = !m.hidden;
        this.setAttribute("aria-expanded", String(!m.hidden));
        if (!m.hidden) m.querySelector("button").focus();
      });
    document
      .getElementById("export-menu")
      .addEventListener("click", function (e) {
        var b = e.target.closest("[data-export]");
        if (b) {
          closeExport();
          SB.exports.run(b.dataset.export, getExport());
        }
      });
    document
      .getElementById("menu-toggle")
      .addEventListener("click", function () {
        toggleNavigation();
      });
    document
      .getElementById("mobile-backdrop")
      .addEventListener("click", function () {
        toggleNavigation(false);
      });
    updateMobileNavigation();
    render();
  }
  function defaults() {
    return {
      date: SB.config.defaultDate,
      warehouse: SB.config.defaultWarehouse,
      status: "all",
      product: SB.data.ledger.length ? SB.data.ledger[0].product : (SB.data.products.length ? SB.data.products[0].id : ""),
      kind: "all",
      ledgerFormat: "valued",
    };
  }
  function closeExport() {
    var e = document.getElementById("export-menu");
    if (e) e.hidden = true;
    var b = document.getElementById("export-toggle");
    if (b) b.setAttribute("aria-expanded", "false");
  }
  function updateMobileNavigation() {
    var a = document.getElementById("sidebar");
    if (!a) return;
    var hidden =
      window.matchMedia("(max-width:700px)").matches &&
      !a.classList.contains("open");
    a.inert = hidden;
    a.setAttribute("aria-hidden", String(hidden));
  }
  function toggleNavigation(force) {
    var a = document.getElementById("sidebar"),
      open = typeof force === "boolean" ? force : !a.classList.contains("open");
    a.classList.toggle("open", open);
    document.getElementById("mobile-backdrop").classList.toggle("open", open);
    document
      .getElementById("menu-toggle")
      .setAttribute("aria-expanded", String(open));
    updateMobileNavigation();
    if (open) a.querySelector("a").focus();
  }
  function updateState() {
    try {
      localStorage.setItem(
        "dolibarr-operations-filters-v2",
        JSON.stringify({ date: state.date, warehouse: state.warehouse }),
      );
    } catch (e) {}
    try {
      var u = new URL(location.href);
      u.searchParams.set("fecha", state.date);
      u.searchParams.set("almacen", state.warehouse);
      u.searchParams.set("estado", state.status);
      if (currentPage.id === "ledger")
        u.searchParams.set("producto", state.product);
      if (currentPage.id === "ledger") u.searchParams.set("formato", state.ledgerFormat);
      if (currentPage.id === "orders") u.searchParams.set("tipo", state.kind);
      history.replaceState(null, "", u);
      SB.refreshLinks(state);
    } catch (e) {}
    document.querySelectorAll(".sidebar a").forEach(function (a) {
      var p = SB.config.pages.find(function (p) {
        return a.getAttribute("href").split("?")[0] === asset(p.file);
      });
      if (p) a.href = link(p.id);
    });
  }
  function render() {
    SB.charts.destroy();
    tables = [];
    exportSource = null;
    var rows = currentPage.academic ? [] : SB.store.query(currentPage.id, state);
    context = {
      state: state,
      rows: rows,
      summary: currentPage.academic ? {} : SB.store.summary(currentPage.id, rows),
      page: currentPage,
    };
    document.getElementById("report-content").innerHTML = drawPage(context);
    tables.forEach(bindTable);
    if (SB.onPortalRender) SB.onPortalRender(context);
    if (afterRender) afterRender(context);
    icons();
  }
  function mount(id, renderPage, after) {
    currentPage = SB.config.pages.find(function (p) {
      return p.id === id;
    });
    drawPage = renderPage;
    afterRender = after;
    var q = new URLSearchParams(location.search),
      saved = {};
    try {
      saved = JSON.parse(
        localStorage.getItem("dolibarr-operations-filters-v2") || "{}",
      );
    } catch (e) {}
    state = defaults();
    var d = q.get("fecha") || saved.date,
      w = q.get("almacen") || saved.warehouse,
      s = q.get("estado"),
      p = q.get("producto"),
      k = q.get("tipo");
    if (!["stock", "expiry"].includes(id) && SB.store.validDate(d, SB_BOOTSTRAP.meta.today)) state.date = d;
    if (
      SB.config.warehouses.some(function (x) {
        return x.id === w;
      })
    )
      state.warehouse = w;
    if (
      currentPage.statuses.some(function (x) {
        return x.id === s;
      })
    )
      state.status = s;
    if (
      SB.data.products.some(function (x) {
        return x.id === p;
      })
    )
      state.product = p;
    if (["all", "client", "supplier"].includes(k)) state.kind = k;
    if (["physical", "valued"].includes(q.get("formato"))) state.ledgerFormat = q.get("formato");
    // Fecha (ventas) y producto/almacén (kárdex) que envió el servidor; si el estado guardado pide otros, se recargan una vez.
    var f = SB_BOOTSTRAP.meta.filter || {};
    if (id === "ledger") {
      if (!p || !SB.data.products.some(x => x.id === p)) state.product = f.producto || state.product;
      if (!w || ["all", "0"].includes(state.warehouse)) state.warehouse = f.almacen || state.warehouse;
    }
    var mismatch = (id === "sales" && f.fecha && f.fecha !== state.date) || (id === "ledger" && (f.producto !== state.product || f.almacen !== state.warehouse));
    if (mismatch && !q.get("sbr")) {
      updateState();
      var u = new URL(location.href); u.searchParams.set("sbr", "1"); location.replace(u); return;
    }
    if (id === "sales" && f.fecha) state.date = f.fecha;
    if (id === "cash" && f.fecha) state.date = f.fecha;
    SB.charts.init();
    document.addEventListener("click", function (e) {
      if (!e.target.closest(".export-control")) closeExport();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        closeExport();
        toggleNavigation(false);
      }
    });
    window
      .matchMedia("(max-width:700px)")
      .addEventListener("change", updateMobileNavigation);
    shell();
  }
  function showHelp() {
    dialog(
      "Acerca del módulo operativo",
      "<p>Esta instalación contiene <strong>datos académicos</strong> consultados desde Dolibarr. Consulta los registros actuales de Dolibarr sin modificarlos.</p><p>La fecha y el almacén se comparten entre páginas. Los filtros recalculan indicadores y gráficos; la búsqueda y el orden de la tabla también se aplican al detalle exportado.</p><p>Ventas muestra importes sin IGV y con IGV por separado. Caja compara los cobros con IGV y agrega la apertura solo al efectivo. Kárdex abarca el mes hasta el corte. Inventario muestra el último conteo disponible, según la fecha registrada en el ERP.</p><p>Stock y lotes muestran saldos actuales; no se reconstruyen saldos históricos con el filtro de fecha. Las unidades se conservan por producto; no se suman kilos, litros y unidades. El almacén no se interpreta automáticamente como una sucursal.</p>",
    );
  }
  function setExport(source) {
    exportSource = source;
  }
  function getExport() {
    var source =
        typeof exportSource === "function" ? exportSource() : exportSource,
      w = SB.config.warehouses.find(function (x) {
        return x.id === state.warehouse;
      }).name,
      status =
        state.status === "all"
          ? "Todas las situaciones"
          : currentPage.statuses.find(function (s) {
              return s.id === state.status;
            }).name;
    return Object.assign(
      {
        title: currentPage.title,
        period: h.dateLabel(state.date),
        category:
          w +
          " | " +
          status +
          (currentPage.id === "ledger"
            ? " | " +
              SB.data.products.find(function (p) {
                return p.id === state.product;
              }).name +
              " | Mes hasta el corte"
            : "") +
          (currentPage.id === "orders"
            ? " | " +
              {
                all: "Clientes y compras",
                client: "Clientes",
                supplier: "Compras",
              }[state.kind]
            : ""),
        filename: currentPage.id + "-" + state.date + "-" + state.warehouse,
        kpis: [],
      },
      source || {},
    );
  }
  function legend(entries, total) {
    return (
      '<div class="breakdown-list">' +
      entries
        .map(function (e) {
          return (
            '<div class="breakdown-row"><span class="legend-dot" style="background:' +
            e.color +
            '"></span><span class="breakdown-name">' +
            h.escape(e.name) +
            '</span><span class="breakdown-meta"><span>' +
            h.pct(h.rate(e.value, total)) +
            "</span><strong>" +
            h.number(e.value) +
            "</strong></span></div>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  function recordDetail(title, record, fields, note) {
    var product = SB.data.products.find(p => p.id === record.product);
    dialog(
      title,
      (product && product.image ? '<div class="portal-record-photo">' + h.photo(product, "portal-detail-photo") + "</div>" : "") +
      '<div class="record-head"><strong class="reference">' +
        h.escape(record.id) +
        "</strong>" +
        h.status(record.status, record.statusLabel) +
        '</div><dl class="record-grid">' +
        fields
          .map(function (f) {
            return (
              "<div><dt>" +
              h.escape(f[0]) +
              "</dt><dd" +
              (f[2] ? ' class="reference long-reference"' : "") +
              ">" +
              h.escape(f[1] == null ? "—" : f[1]) +
              "</dd></div>"
            );
          })
          .join("") +
        "</dl>" +
        (record.error
          ? '<div class="technical-alert error">' +
            h.icon("circle-alert") +
            "<span>" +
            h.escape(record.error) +
            "</span></div>"
          : "") +
        (note
          ? '<p class="help-line" style="margin-top:18px">' +
            h.escape(note) +
            "</p>"
          : ""),
    );
  }
  /* Componentes compartidos: tarjetas, tablas, diálogos y avisos. */
  function emblem() {
    return '<img class="brand-mark portal-brand-logo" src="' + h.escape(SB_BOOTSTRAP.logo) + '" alt="Logo Starbucks" width="44" height="44">';
  }
  function kpi(label, value, iconName, trend, caption, featured) {
    var changeHtml =
      trend == null
        ? ""
        : '<span class="kpi-trend' +
          (trend < 0 ? " negative" : "") +
          '">' +
          h.icon(trend < 0 ? "trending-down" : "trending-up") +
          (trend > 0 ? "+" : "") +
          h.pct(trend) +
          "</span>";
    return (
      '<article class="kpi' +
      (featured ? " featured" : "") +
      (value !== "0" && ["circle-alert", "triangle-alert"].includes(iconName)
        ? " critical"
        : value !== "0" &&
            ["clock-3", "refresh-cw", "clipboard-list"].includes(iconName)
          ? " warning"
          : "") +
      '"><div class="kpi-top"><span class="kpi-label">' +
      label +
      '</span><span class="kpi-icon">' +
      h.icon(iconName) +
      '</span></div><div class="kpi-value num">' +
      value +
      '</div><div class="kpi-bottom">' +
      changeHtml +
      '<span class="kpi-caption">' +
      (caption || "") +
      "</span></div></article>"
    );
  }
  function cardHeader(title, subtitle, action) {
    return (
      '<div class="card-header"><div><h2>' +
      title +
      "</h2>" +
      (subtitle ? '<p class="section-subtitle">' + subtitle + "</p>" : "") +
      "</div>" +
      (action || "") +
      "</div>"
    );
  }
  function table(options) {
    var t = Object.assign(
      {
        pageSize: 8,
        search: "",
        page: 1,
        sortDir: "desc",
        sortKey: "",
        searchFields: [],
        searchable: true,
      },
      options,
    );
    tables.push(t);
    return (
      '<section class="card full-row" id="table-' +
      t.id +
      '"><div class="card-header table-top"><div><h2>' +
      t.title +
      '<span class="table-count" id="count-' +
      t.id +
      '"></span></h2>' +
      (t.subtitle ? '<p class="section-subtitle">' + t.subtitle + "</p>" : "") +
      "</div>" +
      (t.searchable
        ? '<label class="search-field">' +
          h.icon("search") +
          '<span class="sr-only">' +
          h.escape(t.searchPlaceholder || "Buscar en la tabla") +
          '</span><input type="search" data-table-search="' +
          t.id +
          '" placeholder="' +
          h.escape(t.searchPlaceholder || "Buscar…") +
          '" autocomplete="off"></label>'
        : "") +
      '</div><div class="table-wrap"><table class="data-table"><caption class="sr-only">' +
      t.title +
      '</caption><thead></thead><tbody></tbody></table></div><div class="table-footer"><span data-table-caption></span><div class="pagination" aria-label="Paginación"></div></div></section>'
    );
  }
  function filtered(t) {
    var q = t.search
      .toLocaleLowerCase("es")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    var rows = t.rows.filter(function (r) {
      return (
        !q ||
        t.searchFields.some(function (f) {
          return String(r[f] || "")
            .toLocaleLowerCase("es")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .includes(q);
        })
      );
    });
    if (t.sortKey)
      rows.sort(function (a, b) {
        var av = a[t.sortKey],
          bv = b[t.sortKey];
        var cmp =
          typeof av === "number"
            ? av - bv
            : String(av).localeCompare(String(bv), "es", { numeric: true });
        return t.sortDir === "asc" ? cmp : -cmp;
      });
    return rows;
  }
  function bindTable(t) {
    t.element = document.getElementById("table-" + t.id);
    var input = t.element.querySelector("input");
    if (input)
      input.addEventListener("input", function () {
        t.search = this.value;
        t.page = 1;
        drawTable(t);
      });
    t.element.addEventListener("click", function (e) {
      var sort = e.target.closest("[data-sort]"),
        page = e.target.closest("button[data-page]"),
        detail = e.target.closest("[data-detail]");
      if (sort) {
        t.sortDir =
          t.sortKey === sort.dataset.sort && t.sortDir === "desc"
            ? "asc"
            : "desc";
        t.sortKey = sort.dataset.sort;
        drawTable(t);
      }
      if (page && !page.disabled && Number.isInteger(+page.dataset.page)) {
        t.page = +page.dataset.page;
        drawTable(t);
      }
      if (detail && t.onDetail)
        t.onDetail(
          t.rows.find(function (r) {
            return String(r.id) === detail.dataset.detail;
          }),
        );
    });
    drawTable(t);
  }
  function drawTable(t) {
    var rows = filtered(t),
      pages = Math.max(1, Math.ceil(rows.length / t.pageSize));
    t.page = Math.min(t.page, pages);
    var start = (t.page - 1) * t.pageSize;
    t.element.querySelector("thead").innerHTML =
      ((t.headerGroups || []).length ? '<tr class="ledger-groups">' + t.headerGroups.map(g => '<th scope="colgroup" colspan="' + g.span + '">' + h.escape(g.label) + '</th>').join("") + '</tr>' : "") + "<tr>" +
      t.columns
        .map(function (c) {
          return (
            '<th scope="col"' +
            (c.align === "right" ? ' class="right"' : "") +
            (t.sortKey === c.key
              ? ' aria-sort="' +
                (t.sortDir === "asc" ? "ascending" : "descending") +
                '"'
              : "") +
            ">" +
            (c.sortable === false
              ? c.label
              : '<button class="sort-button" data-sort="' +
                c.key +
                '">' +
                c.label +
                h.icon(
                  t.sortKey === c.key
                    ? t.sortDir === "asc"
                      ? "arrow-up"
                      : "arrow-down"
                    : "chevrons-up-down",
                ) +
                "</button>") +
            "</th>"
          );
        })
        .join("") +
      "</tr>";
    t.element.querySelector("tbody").innerHTML = rows.length
      ? rows
          .slice(start, start + t.pageSize)
          .map(function (r, i) {
            return (
              "<tr>" +
              t.columns
                .map(function (c) {
                  return (
                    "<td" +
                    (c.align === "right" ? ' class="right num"' : "") +
                    ">" +
                    (c.render ? c.render(r, start + i) : h.escape(r[c.key])) +
                    "</td>"
                  );
                })
                .join("") +
              "</tr>"
            );
          })
          .join("")
      : '<tr><td colspan="' +
        t.columns.length +
        '" class="empty-state">' +
        h.icon("search-x") +
        "<strong>No encontramos resultados</strong>Prueba con otro nombre o código.</td></tr>";
    t.element.querySelector("[data-table-caption]").textContent = rows.length
      ? "Mostrando " +
        (start + 1) +
        "–" +
        Math.min(start + t.pageSize, rows.length) +
        " de " +
        h.number(rows.length) +
        " registros"
      : "Sin resultados";
    document.getElementById("count-" + t.id).textContent = h.number(
      rows.length,
    );
    var pagination =
      '<button aria-label="Página anterior" data-page="' +
      (t.page - 1) +
      '"' +
      (t.page <= 1 ? " disabled" : "") +
      ">" +
      h.icon("chevron-left") +
      "</button>";
    var from = Math.max(1, Math.min(t.page - 1, pages - 2)),
      to = Math.min(pages, from + 2);
    for (var n = from; n <= to; n++)
      pagination +=
        '<button data-page="' +
        n +
        '" class="' +
        (n === t.page ? "active" : "") +
        '"' +
        (n === t.page ? ' aria-current="page"' : "") +
        ">" +
        n +
        "</button>";
    pagination +=
      '<button aria-label="Página siguiente" data-page="' +
      (t.page + 1) +
      '"' +
      (t.page >= pages ? " disabled" : "") +
      ">" +
      h.icon("chevron-right") +
      "</button>";
    t.element.querySelector(".pagination").innerHTML = pagination;
    icons();
  }
  function detailButton(id, label) {
    return (
      '<button class="icon-button" data-detail="' +
      h.escape(id) +
      '" aria-label="Ver detalle de ' +
      h.escape(label || id) +
      '">' +
      h.icon("arrow-up-right") +
      "</button>"
    );
  }
  function dialog(title, content) {
    document.getElementById("dialog-title").textContent = title;
    document.getElementById("dialog-content").innerHTML = content;
    icons();
    document.getElementById("detail-dialog").showModal();
  }
  function toast(text) {
    var div = document.createElement("div");
    div.className = "toast";
    div.innerHTML =
      h.icon("circle-check") + "<span>" + h.escape(text) + "</span>";
    document.getElementById("toast-stack").appendChild(div);
    icons();
    setTimeout(function () {
      div.remove();
    }, 4000);
  }
  SB.ui = {
    mount: mount,
    icons: icons,
    calendar: calendar,
    kpi: kpi,
    cardHeader: cardHeader,
    table: table,
    tableRows: function (id) {
      var t = tables.find(function (t) {
        return t.id === id;
      });
      return t ? filtered(t) : [];
    },
    detailButton: detailButton,
    dialog: dialog,
    toast: toast,
    setExport: setExport,
    link: link,
    asset: asset,
    render: render,
    legend: legend,
    recordDetail: recordDetail,
    context: function () {
      return context;
    },
  };
})();
