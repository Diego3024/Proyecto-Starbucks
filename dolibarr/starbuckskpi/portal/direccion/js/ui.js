(function () {
  "use strict";
  var h = SB.h,
    state,
    currentPage,
    drawPage,
    tables = [],
    exportSource = null,
    context;
  var nested = document.body.dataset.page !== "overview",
    root = nested ? "../" : "";
  function asset(path) {
    return SB_BOOTSTRAP.assets + path.replace(/^assets\//, "");
  }
  function link(id) { return SB.portalLink(id, state); }
  function icons() {
    if (window.lucide) lucide.createIcons({ attrs: { "stroke-width": 1.7 } });
  }
  function emblem() {
    return '<img class="brand-mark portal-brand-logo" src="' + h.escape(SB_BOOTSTRAP.logo) + '" alt="Logo Starbucks" width="44" height="44">';
  }
  function shell() {
    var nav = SB.config.pages
      .map(function (p) {
        var label =
          p.id === "sales"
            ? "Ventas"
            : p.id === "products"
              ? "Productos"
              : p.id === "profitability"
                ? "Rentabilidad"
                : p.id === "customers"
                  ? "Clientes"
                  : p.shortTitle || p.title;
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
          label +
          "</span>" +
          (p.id === currentPage.id
            ? h.icon("chevron-right", "nav-arrow")
            : "") +
          "</a>"
        );
      })
      .join("");
    document.getElementById("app").innerHTML =
      '<a class="skip-link" href="#main-content">Ir al contenido</a><div class="app-shell"><div id="mobile-backdrop" class="mobile-backdrop"></div><aside class="sidebar" id="sidebar" aria-label="Navegación principal"><a href="' +
      link("overview") +
      '" class="brand" aria-label="Starbucks, resumen ejecutivo">' +
      emblem() +
      '<div><div class="brand-name">STARBUCKS</div><div class="brand-subtitle">BUSINESS INTELLIGENCE</div></div></a><div class="nav-section">ALTA DIRECCIÓN</div><nav>' +
      nav +
      '</nav><div class="sidebar-note">' +
      h.icon("sprout") +
      '<strong>Una visión clara.<br>Mejores decisiones.</strong><p>El desempeño del negocio,<br>en un solo lugar.</p></div><div class="sidebar-profile"><div class="avatar">AD</div><div><strong>Alta dirección</strong><small>Espacio gerencial</small></div><span class="profile-dot" aria-hidden="true"></span></div></aside><div class="main-shell"><header class="topbar"><button class="icon-button mobile-menu" id="menu-toggle" aria-label="Abrir navegación" aria-expanded="false" aria-controls="sidebar">' +
      h.icon("menu") +
      '</button><span class="mobile-logo">STARBUCKS</span><div class="breadcrumbs">' +
      h.icon("house") +
      '<span>/</span><span>Reportes</span><span>/</span><span>Alta dirección</span></div><div class="topbar-right"><span class="topbar-date">' +
      h.icon("calendar-days") +
      'Lectura de Dolibarr</span><button class="icon-button" id="help-button" aria-label="Información sobre estos reportes">' +
      h.icon("circle-help") +
      '</button><span class="topbar-divider"></span><div class="top-profile"><div class="avatar">AD</div><div><strong>Gerencia</strong><small>Alta dirección</small></div></div></div></header><main class="content" id="main-content"><section class="page-heading"><div><div class="eyebrow">REPORTE GERENCIAL <span>' +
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
      'Imprimir reporte</button></div></div></div></section><section class="filters" aria-label="Filtros del reporte"><span class="filter-label">' +
      h.icon("sliders-horizontal") +
      'Filtrar por</span><label class="filter-control">' +
      h.icon("calendar-days") +
      '<span class="sr-only">Periodo</span><select id="period-filter">' +
      SB.store.periods
        .slice()
        .reverse()
        .map(function (p) {
          return (
            '<option value="' +
            p +
            '"' +
            (p === state.period ? " selected" : "") +
            ">" +
            h.periodLabel(p) +
            "</option>"
          );
        })
        .join("") +
      "</select></label>" +
      (currentPage.academic ? "" : '<label class="filter-control">' +
      h.icon("layers") +
      '<span class="sr-only">Categoría</span><select id="category-filter">' +
      SB.config.categories
        .map(function (c) {
          return (
            '<option value="' +
            h.escape(c.id) +
            '"' +
            (c.id === state.category ? " selected" : "") +
            ">" +
            h.escape(c.name) +
            "</option>"
          );
        })
        .join("") +
      "</select></label>") +
      '<label class="filter-control">' + h.icon("store") + '<span class="sr-only">Sede</span><select id="sede-filter">' +
      [{ id: 0, name: "Todas las sedes" }].concat(SB.academico.sedes).map(function (x) {
        return '<option value="' + x.id + '"' + (+x.id === +state.sede ? " selected" : "") + ">" + h.escape(x.name) + "</option>";
      }).join("") +
      '</select></label><label class="filter-control">' + h.icon("git-compare") + '<span class="sr-only">Comparar con</span><select id="compare-filter">' +
      '<option value="mes"' + (state.compare !== "anio" ? " selected" : "") + ">Comparar con el mes anterior</option>" +
      '<option value="anio"' + (state.compare === "anio" ? " selected" : "") + ">Comparar con el mismo mes del año anterior</option>" +
      '</select></label><button class="btn btn-quiet" id="reset-filters" aria-label="Restablecer filtros">' +
      h.icon("rotate-ccw") +
      'Restablecer</button><span class="filters-end"><span class="live-dot"></span>Vista consolidada del negocio</span></section><div id="report-content"></div><footer class="page-footer"><span>STARBUCKS <span aria-hidden="true">·</span> Alta dirección <span aria-hidden="true">/</span> Reportes empresariales</span><span>Prototipo académico · Datos académicos del ERP</span></footer></main></div></div><div class="toast-stack" id="toast-stack" aria-live="polite" aria-atomic="true"></div><dialog class="app-dialog" id="detail-dialog" aria-labelledby="dialog-title"><div class="dialog-header"><h2 id="dialog-title"></h2><button class="icon-button" id="dialog-close" aria-label="Cerrar detalle">' +
      h.icon("x") +
      '</button></div><div class="dialog-content" id="dialog-content"></div></dialog>';
    // El servidor envía solo el mes elegido y su comparación: cambiar de mes o de comparación vuelve a pedir los datos.
    function reload() { updateState(); if (currentPage.academic) render(); else location.reload(); }
    document
      .getElementById("period-filter")
      .addEventListener("change", function (e) {
        state.period = e.target.value;
        reload();
      });
    var category = document.getElementById("category-filter");
    if (category)
      category.addEventListener("change", function (e) {
        state.category = e.target.value;
        updateState();
        render();
      });
    document.getElementById("sede-filter").addEventListener("change", function (e) {
      state.sede = +e.target.value;
      updateState();
      render();
    });
    document.getElementById("compare-filter").addEventListener("change", function (e) {
      state.compare = e.target.value;
      reload();
    });
    document
      .getElementById("reset-filters")
      .addEventListener("click", function () {
        state.period = SB.config.defaultPeriod;
        state.category = "all";
        state.sede = 0;
        state.compare = "mes";
        reload();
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
        var menu = document.getElementById("export-menu");
        menu.hidden = !menu.hidden;
        this.setAttribute("aria-expanded", String(!menu.hidden));
        if (!menu.hidden) menu.querySelector("button").focus();
      });
    document
      .getElementById("export-menu")
      .addEventListener("click", function (e) {
        var button = e.target.closest("[data-export]");
        if (!button) return;
        closeExport();
        SB.exports.run(button.dataset.export, getExport());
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
    document.addEventListener("click", function (e) {
      if (!e.target.closest(".export-control")) closeExport();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        closeExport();
        toggleNavigation(false);
      }
    });
    render();
  }
  function closeExport() {
    var menu = document.getElementById("export-menu");
    if (menu) menu.hidden = true;
    var toggle = document.getElementById("export-toggle");
    if (toggle) toggle.setAttribute("aria-expanded", "false");
  }
  function toggleNavigation(force) {
    var sidebar = document.getElementById("sidebar"),
      open =
        typeof force === "boolean"
          ? force
          : !sidebar.classList.contains("open");
    sidebar.classList.toggle("open", open);
    document.getElementById("mobile-backdrop").classList.toggle("open", open);
    document
      .getElementById("menu-toggle")
      .setAttribute("aria-expanded", String(open));
    if (open) sidebar.querySelector("a").focus();
  }
  function updateState() {
    try {
      localStorage.setItem("dolibarr-direction-filters-v2", JSON.stringify({ period: state.period, category: state.category, sede: state.sede, compare: state.compare }));
    } catch (e) {
      /* El navegador puede desactivar el almacenamiento en modo archivo. */
    }
    try {
      var u = new URL(location.href);
      u.searchParams.set("periodo", state.period);
      u.searchParams.set("categoria", state.category);
      u.searchParams.set("sede", state.sede);
      u.searchParams.set("comparar", state.compare);
      history.replaceState(null, "", u);
      SB.refreshLinks(state);
    } catch (e) {
      /* Los enlaces conservan los filtros también en modo archivo. */
    }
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
    var warehouse = state.sede ? SB.academico.almacenDeSede(state.sede) : null,
      rows = SB.store.getSales(state.period, state.category, warehouse),
      priorPeriod = (SB_BOOTSTRAP.meta.filter || {}).anterior || h.previous(state.period),
      priorRows = SB.store.getSales(priorPeriod, state.category, warehouse);
    context = {
      state: state,
      rows: rows,
      priorRows: priorRows,
      summary: SB.store.summarize(rows),
      prior: SB.store.summarize(priorRows),
      products: SB.store.byProduct(rows),
      categories: SB.store.byCategory(rows),
      customers: SB.store.byCustomer(rows),
      priorPeriod: priorPeriod,
    };
    document.getElementById("report-content").innerHTML = drawPage(context);
    tables.forEach(bindTable);
    if (SB.onPortalRender) SB.onPortalRender(context);
    if (SB.page.afterRender) SB.page.afterRender(context);
    icons();
  }
  function mount(id, renderPage, afterRender) {
    currentPage = SB.config.pages.find(function (p) {
      return p.id === id;
    });
    drawPage = renderPage;
    SB.page = { afterRender: afterRender };
    var saved = {};
    try {
      saved = JSON.parse(
        localStorage.getItem("dolibarr-direction-filters-v2") || "{}",
      );
    } catch (e) {
      saved = {};
    }
    var query = new URLSearchParams(location.search);
    var period =
        query.get("periodo") || saved.period || SB.config.defaultPeriod,
      category = query.get("categoria") || saved.category || "all";
    var sede = +(query.get("sede") != null ? query.get("sede") : saved.sede) || 0,
      compare = (query.get("comparar") || saved.compare) === "anio" ? "anio" : "mes";
    state = {
      period: SB.store.periods.includes(period)
        ? period
        : SB.config.defaultPeriod,
      category: SB.config.categories.some(function (c) {
        return c.id === category;
      })
        ? category
        : "all",
      sede: SB.academico.sedes.some(function (x) { return x.id === sede; }) ? sede : 0,
      compare: compare,
    };
    // Si el mes guardado no es el que envió el servidor, se piden sus datos una vez.
    var f = SB_BOOTSTRAP.meta.filter || {};
    if (!currentPage.academic && f.periodo && (f.periodo !== state.period || f.comparar !== state.compare) && !query.get("sbr")) {
      updateState();
      var u = new URL(location.href); u.searchParams.set("sbr", "1"); location.replace(u); return;
    }
    if (!currentPage.academic && f.periodo) state.period = f.periodo;
    SB.charts.init();
    shell();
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
  function breakdown(entries, total, moneyValues) {
    return (
      '<div class="breakdown-list">' +
      entries
        .map(function (entry) {
          return (
            '<div class="breakdown-row"><span class="legend-dot" style="background:' +
            entry.color +
            '"></span><span class="breakdown-name">' +
            h.escape(entry.name) +
            '</span><span class="breakdown-meta">' +
            (moneyValues
              ? '<span class="num">' + h.money(entry.value) + "</span>"
              : "") +
            '<strong class="num">' +
            h.pct(total ? entry.value / total : 0) +
            "</strong></span></div>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  function productCell(p, rank) {
    return (
      '<div class="product-cell">' +
      (rank
        ? '<span class="rank-no">' + String(rank).padStart(2, "0") + "</span>"
        : "") +
      '<span class="product-icon">' +
      h.photo(p) +
      "</span><div><strong>" +
      h.escape(p.name) +
      "</strong><small>" +
      h.escape(p.categoryName) +
      "</small></div></div>"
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
      "<tr>" +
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
  function productDetail(p) {
    dialog(
      "Detalle del producto",
      '<div class="big-product"><span class="product-icon">' +
        h.photo(p) +
        "</span><div><h3>" +
        h.escape(p.name) +
        "</h3><p>" +
        h.escape(p.description) +
        '</p></div></div><div class="detail-grid"><div class="detail-item"><small>Ventas netas</small><strong>' +
        h.money(p.revenue) +
        '</strong></div><div class="detail-item"><small>Unidades vendidas</small><strong>' +
        h.number(p.units) +
        '</strong></div><div class="detail-item"><small>Costo registrado</small><strong>' +
        h.money(p.cost) +
        '</strong></div><div class="detail-item"><small>Margen bruto</small><strong>' +
        h.pct(p.margin) +
        "</strong></div></div><p>Periodo: <strong>" +
        h.periodLabel(state.period) +
        "</strong>. El margen bruto no equivale a utilidad neta.</p>",
    );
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
  function showHelp() {
    dialog(
      "Acerca de estos reportes",
      "<p>Este módulo es una <strong>vista conectada a Dolibarr</strong> de los reportes para alta dirección. Las cifras son sintéticas y los filtros modifican los indicadores, gráficos y tablas.</p><p>Las ventas se muestran <strong>sin impuestos</strong>. El ticket promedio corresponde a ventas netas entre comprobantes. El margen bruto utiliza el costo registrado de los productos, sin gastos administrativos ni operativos.</p><p>La recurrencia considera únicamente clientes identificados con más de un comprobante en el periodo y categoría seleccionados. Consumidor final se presenta por separado.</p><p>Las exportaciones incluyen el periodo, categoría e indicadores seleccionados. La búsqueda de la tabla también se respeta en su detalle exportado.</p>",
    );
  }
  function setExport(source) {
    exportSource = source;
  }
  function getExport() {
    var source =
      typeof exportSource === "function" ? exportSource() : exportSource;
    return Object.assign(
      {
        title: currentPage.title,
        period: h.periodLabel(state.period),
        category: SB.config.categories.find(function (c) {
          return c.id === state.category;
        }).name,
        filename: currentPage.id + "-" + state.period,
        kpis: [],
      },
      source || {},
    );
  }
  SB.ui = {
    mount: mount,
    icons: icons,
    kpi: kpi,
    cardHeader: cardHeader,
    breakdown: breakdown,
    productCell: productCell,
    table: table,
    tableRows: function (id) {
      var t = tables.find(function (t) {
        return t.id === id;
      });
      return t ? filtered(t) : [];
    },
    detailButton: detailButton,
    productDetail: productDetail,
    dialog: dialog,
    toast: toast,
    setExport: setExport,
    link: link,
    asset: asset,
    render: render,
    context: function () {
      return context;
    },
  };
})();
