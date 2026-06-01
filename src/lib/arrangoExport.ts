import html2canvas from "html2canvas-pro";
import jsPDF from "jspdf";

// Higher scale = crisper export. 2.5 gives print-grade quality without being too slow.
const EXPORT_SCALE = 2.5;
const JPEG_QUALITY = 0.95;

async function renderToCanvas(node: HTMLElement): Promise<HTMLCanvasElement> {
  // Clone offscreen at natural size — avoids parent transforms (the preview is scaled 0.72).
  const clone = node.cloneNode(true) as HTMLElement;
  const wrap = document.createElement("div");
  wrap.style.position = "fixed";
  wrap.style.left = "-10000px";
  wrap.style.top = "0";
  wrap.style.background = "#ffffff";
  wrap.style.zIndex = "-1";
  wrap.appendChild(clone);
  document.body.appendChild(wrap);
  try {
    // Wait one frame so fonts/layout settle
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    if ((document as any).fonts?.ready) {
      try { await (document as any).fonts.ready; } catch {}
    }
    return await html2canvas(clone, {
      scale: EXPORT_SCALE,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
      removeContainer: true,
      imageTimeout: 0,
      letterRendering: true,
    } as any);
  } finally {
    document.body.removeChild(wrap);
  }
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
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 18;
  const imgW = pageW - margin * 2;
  const imgH = (canvas.height * imgW) / canvas.width;

  if (imgH <= pageH - margin * 2) {
    pdf.addImage(canvas.toDataURL("image/jpeg", JPEG_QUALITY), "JPEG", margin, margin, imgW, imgH, undefined, "FAST");
  } else {
    const usableH = pageH - margin * 2;
    const pxPerPage = (canvas.width * usableH) / imgW;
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
      const h = (sliceH * imgW) / canvas.width;
      if (page > 0) pdf.addPage("a4", "landscape");
      pdf.addImage(sub.toDataURL("image/jpeg", JPEG_QUALITY), "JPEG", margin, margin, imgW, h, undefined, "FAST");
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
  const doPrint = () => { w.print(); };
  if (w.document.readyState === "complete") setTimeout(doPrint, 200);
  else w.addEventListener("load", () => setTimeout(doPrint, 200));
}
