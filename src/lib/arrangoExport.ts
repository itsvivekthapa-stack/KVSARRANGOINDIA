import html2canvas from "html2canvas-pro";
import jsPDF from "jspdf";

// Tunable: lower scale = much faster + smaller output. 1.5 prints crisp on A4.
const EXPORT_SCALE = 1.5;
const JPEG_QUALITY = 0.92;

async function renderToCanvas(node: HTMLElement): Promise<HTMLCanvasElement> {
  // Render the live node directly (no clone). Faster + avoids reflow.
  return html2canvas(node, {
    scale: EXPORT_SCALE,
    backgroundColor: "#ffffff",
    useCORS: true,
    logging: false,
    removeContainer: true,
    imageTimeout: 0,
  });
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function exportAsPNG(node: HTMLElement, dateIso: string) {
  const canvas = await renderToCanvas(node);
  downloadDataUrl(canvas.toDataURL("image/png"), `Arrangement_${dateIso}.png`);
}

export async function exportAsPDF(node: HTMLElement, dateIso: string) {
  const canvas = await renderToCanvas(node);
  // JPEG is 5–10× faster than PNG to encode and embed in jsPDF
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const imgW = pageW;
  const imgH = (canvas.height * imgW) / canvas.width;

  if (imgH <= pageH) {
    pdf.addImage(canvas.toDataURL("image/jpeg", JPEG_QUALITY), "JPEG", 0, 0, imgW, imgH, undefined, "FAST");
  } else {
    const pxPerPage = (canvas.width * pageH) / pageW;
    let y = 0;
    let page = 0;
    const sub = document.createElement("canvas");
    const ctx = sub.getContext("2d")!;
    while (y < canvas.height) {
      const sliceH = Math.min(pxPerPage, canvas.height - y);
      sub.width = canvas.width;
      sub.height = sliceH;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, sub.width, sub.height);
      ctx.drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
      const dataUrl = sub.toDataURL("image/jpeg", JPEG_QUALITY);
      const h = (sliceH * imgW) / canvas.width;
      if (page > 0) pdf.addPage("a4", "landscape");
      pdf.addImage(dataUrl, "JPEG", 0, 0, imgW, h, undefined, "FAST");
      y += sliceH;
      page++;
    }
  }
  pdf.save(`Arrangement_${dateIso}.pdf`);
}

export function printNode(node: HTMLElement) {
  const w = window.open("", "_blank", "width=1200,height=800");
  if (!w) return;
  w.document.write(`<!doctype html><html><head><title>Arrangement</title>
    <style>@page{size:A4 landscape;margin:8mm;} body{margin:0;background:#fff;} @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}</style>
    </head><body>${node.outerHTML}</body></html>`);
  w.document.close();
  w.focus();
  // Wait for images to load before printing
  const doPrint = () => { w.print(); };
  if (w.document.readyState === "complete") setTimeout(doPrint, 150);
  else w.addEventListener("load", () => setTimeout(doPrint, 150));
}
