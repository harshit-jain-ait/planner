import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { fmtDate, todayIso, toast } from "./utils.js";

function sanitizeCellValue(value) {
  const str = String(value == null ? "" : value);
  // Neutralize spreadsheet formula injection for untrusted leading chars
  if (/^[=+\-@\t\r]/.test(str) && !/^\+\d[\d\s()-]{6,}$/.test(str)) {
    return `'${str}`;
  }
  return str;
}

async function saveBinaryFile(filename, data, mimeType) {
  // Preserve compatibility when hosted inside environments providing window.claude.use("downloads")
  if (window.claude && typeof window.claude.use === "function") {
    try {
      const dl = await window.claude.use("downloads");
      if (dl && typeof dl.save === "function") {
        await dl.save({ filename, data });
        toast(`Saved ${filename}`, "success");
        return;
      }
    } catch (err) {
      if (err?.code === "declined") return;
      // fall through to standard browser Blob download
    }
  }

  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast(`Downloaded ${filename}`, "success");
}

export async function exportLeadsExcel(leads, filenamePrefix = "leaddesk-leads") {
  if (!leads.length) {
    toast("No leads to export.");
    return;
  }

  const rows = leads.map((l, i) => ({
    "#": i + 1,
    Name: sanitizeCellValue(l.name),
    Phone: sanitizeCellValue(l.phone),
    Email: sanitizeCellValue(l.email || ""),
    City: sanitizeCellValue(l.city || ""),
    Product: sanitizeCellValue(l.product),
    Source: sanitizeCellValue(l.source || ""),
    Stage: sanitizeCellValue(l.status),
    "Budget (Rs/yr)": Number(l.budget) || 0,
    "Next follow-up": l.followup ? fmtDate(l.followup) : "",
    Notes: sanitizeCellValue(l.notes || ""),
    "Added on": l.created ? new Date(l.created).toLocaleDateString("en-IN") : "",
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [5, 22, 16, 24, 14, 18, 14, 14, 14, 16, 40, 12].map((wch) => ({
    wch,
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Leads");
  const arrayBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });

  await saveBinaryFile(
    `${filenamePrefix}-${todayIso()}.xlsx`,
    arrayBuffer,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
}

export async function exportLeadsPdf(leads, stageLabel = "All") {
  if (!leads.length) {
    toast("No leads to export.");
    return;
  }

  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setTextColor(7, 27, 58);
  doc.setFontSize(17);
  doc.text("Lead Desk – Insurance Leads", 40, 42);

  doc.setFontSize(9.5);
  doc.setTextColor(90, 110, 122);
  const meta = `${leads.length} lead${leads.length === 1 ? "" : "s"} · ${fmtDate(todayIso())}${
    stageLabel && stageLabel !== "All" ? ` · Stage: ${stageLabel}` : ""
  }`;
  doc.text(meta, 40, 58);

  autoTable(doc, {
    startY: 74,
    margin: { left: 40, right: 40 },
    styles: { fontSize: 8.2, cellPadding: 5, textColor: [16, 36, 47] },
    headStyles: { fillColor: [7, 27, 58], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [244, 247, 251] },
    head: [
      [
        "#",
        "Name",
        "Phone",
        "City",
        "Product",
        "Stage",
        "Budget (Rs/yr)",
        "Follow-up",
        "Notes",
      ],
    ],
    body: leads.map((l, i) => [
      i + 1,
      l.name,
      l.phone,
      l.city || "",
      l.product,
      l.status,
      l.budget ? Number(l.budget).toLocaleString("en-IN") : "",
      l.followup ? fmtDate(l.followup) : "",
      l.notes || "",
    ]),
    columnStyles: {
      8: { cellWidth: 195 },
    },
  });

  await saveBinaryFile(
    `leaddesk-leads-${todayIso()}.pdf`,
    doc.output("arraybuffer"),
    "application/pdf"
  );
}
