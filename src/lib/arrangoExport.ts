import html2canvas from "html2canvas-pro";
import jsPDF from "jspdf";

async function renderToCanvas(node: HTMLElement): Promise<HTMLCanvasElement> {
  const wrapper = document.createElement("div");
  wrapper.style.cssText =
    "position:fixed;left:-20000px;top:0;background:#ffffff;z-index:-1;";
  const clone = node.cloneNode(true) as HTMLElement;
  // Safety net: strip stylesheet links/style tags from the clone (avoid oklch)
  clone.querySelectorAll("style,link[rel=stylesheet]").forEach((el) => el.remove());
  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);
  try {
    return await html2canvas(clone, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
    });
  } finally {
    document.body.removeChild(wrapper);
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
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const imgW = pageW;
  const imgH = (canvas.height * imgW) / canvas.width;

  if (imgH <= pageH) {
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, imgW, imgH);
  } else {
    // Slice into pages
    const pxPerPage = (canvas.width * pageH) / pageW;
    let y = 0;
    let page = 0;
    while (y < canvas.height) {
      const sliceH = Math.min(pxPerPage, canvas.height - y);
      const sub = document.createElement("canvas");
      sub.width = canvas.width;
      sub.height = sliceH;
      const ctx = sub.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, sub.width, sub.height);
      ctx.drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
      const dataUrl = sub.toDataURL("image/png");
      const h = (sliceH * imgW) / canvas.width;
      if (page > 0) pdf.addPage("a4", "landscape");
      pdf.addImage(dataUrl, "PNG", 0, 0, imgW, h);
      y += sliceH;
      page++;
    }
  }
  pdf.save(`Arrangement_${dateIso}.pdf`);
}

export function printNode(node: HTMLElement) {
  const w = window.open("", "_blank", "width=1200,height=800");
  if (!w) return;
  w.document.write(`<!doctype html><html><head><title>Arrangement</title></head>
    <body style="margin:0;background:#fff;">${node.outerHTML}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); }, 300);
}
