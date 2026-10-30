(function () {
  "use strict";
  function clean(value) {
    return String(value == null ? "" : value).replace(/[\u00a0\u202f]/g, " ");
  }
  function cell(value) {
    var s = clean(value);
    if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function csvString(report) {
    var lines = [
      [report.title],
      ["Periodo", report.period],
      ["Categoria", report.category],
      ["Origen", "Dolibarr · Datos académicos"],
      ["Criterios", SB.reportCriteria || "Consulta de solo lectura"],
      [],
    ];
    (report.kpis || []).forEach(function (k) {
      lines.push([k[0], k[1]]);
    });
    lines.push([], report.headers || []);
    (report.rows || []).forEach(function (r) {
      lines.push(r);
    });
    return (
      "\ufeff" +
      lines
        .map(function (r) {
          return r.map(cell).join(";");
        })
        .join("\r\n")
    );
  }
  function download(content, name, type) {
    var blob = new Blob([content], { type: type }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 15000);
  }
  function pdf(report) {
    if (!window.jspdf || !window.jspdf.jsPDF)
      throw new Error(
        "No se cargó la biblioteca PDF. Puedes usar Imprimir reporte.",
      );
    var doc = new window.jspdf.jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });
    var width = doc.internal.pageSize.getWidth(),
      height = doc.internal.pageSize.getHeight();
    doc.setProperties({
      title: report.title,
      subject: "Alta dirección · Datos de Dolibarr",
      author: "Starbucks · Proyecto académico",
    });
    doc.setFillColor(0, 98, 65);
    doc.rect(0, 0, width, 5, "F");
    doc.setTextColor(25, 52, 36);
    doc.setFontSize(19);
    doc.setFont("helvetica", "bold");
    doc.text(clean(report.title), 15, 20);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(115, 132, 114);
    doc.text(
      clean(
        report.period + " | " + report.category + " | Datos de Dolibarr",
      ),
      15,
      28,
    );
    var gap = 4,
      count = Math.max(1, report.kpis.length),
      boxWidth = (width - 30 - (count - 1) * gap) / count;
    report.kpis.forEach(function (k, i) {
      var x = 15 + i * (boxWidth + gap);
      doc.setFillColor(240, 246, 237);
      doc.roundedRect(x, 36, boxWidth, 23, 2, 2, "F");
      doc.setTextColor(115, 132, 110);
      doc.setFontSize(8);
      doc.text(clean(k[0]), x + 4, 43);
      doc.setTextColor(0, 98, 65);
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text(clean(k[1]), x + 4, 53);
      doc.setFont("helvetica", "normal");
    });
    var y = 67;
    var criteria = doc.splitTextToSize(clean(SB.reportCriteria || "Consulta de Dolibarr"), width - 30);
    doc.setFontSize(7); doc.text(criteria, 15, y); y += criteria.length * 4 + 6;
    var
      charts = SB.charts.all().filter(function (c) {
        return c.canvas && c.canvas.width;
      });
    if (charts.length) {
      var c = charts[0],
        imgWidth = 165,
        imgHeight = Math.min(59, (imgWidth * c.canvas.height) / c.canvas.width);
      doc.addImage(c.toBase64Image(), "PNG", 15, y, imgWidth, imgHeight);
      y += imgHeight + 7;
    }
    var table = {
      startY: y,
      head: [report.headers || []],
      body: (report.rows || []).map(function (r) {
        return r.map(clean);
      }),
      margin: { left: 15, right: 15, bottom: 17 },
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 3.2,
        textColor: [65, 85, 59],
        lineColor: [229, 236, 222],
        lineWidth: 0.1,
      },
      headStyles: { fillColor: [0, 98, 65], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [248, 250, 245] },
      didDrawPage: function () {
        var page = doc.internal.getCurrentPageInfo().pageNumber;
        doc.setFontSize(7);
        doc.setTextColor(145, 155, 137);
        doc.text(
          "STARBUCKS | Alta direccion | Dolibarr - Datos academicos",
          15,
          height - 8,
        );
        doc.text("Pagina " + page, width - 29, height - 8);
      },
    };
    if (window.jspdfAutoTable && window.jspdfAutoTable.autoTable)
      window.jspdfAutoTable.autoTable(doc, table);
    else if (typeof doc.autoTable === "function") doc.autoTable(table);
    else throw new Error("No se cargó la biblioteca de tablas PDF.");
    doc.save(report.filename + ".pdf");
  }
  function run(format, report) {
    try {
      if (format === "csv")
        download(
          csvString(report),
          report.filename + ".csv",
          "text/csv;charset=utf-8",
        );
      if (format === "pdf") pdf(report);
      if (format === "print") {
        window.print();
        return;
      }
      SB.ui.toast(
        format === "pdf"
          ? "PDF generado con los filtros actuales."
          : "CSV generado con el detalle del reporte.",
      );
    } catch (error) {
      SB.ui.toast(error.message || "No se pudo exportar el reporte.");
    }
  }
  SB.exports = { run: run, csvString: csvString };
})();
