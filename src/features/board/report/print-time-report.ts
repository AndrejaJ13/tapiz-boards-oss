/** Print a snapshot of the displayed report without the app shell or form controls. */
export async function printTimeReport(report: HTMLElement, title: string): Promise<void> {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;";
  document.body.appendChild(frame);

  const printDocument = frame.contentDocument;
  const printWindow = frame.contentWindow;
  if (!printDocument || !printWindow) {
    frame.remove();
    throw new Error("Print window is unavailable");
  }

  let cleanupTimer: number | undefined;
  const cleanup = () => {
    if (cleanupTimer !== undefined) window.clearTimeout(cleanupTimer);
    frame.remove();
  };

  try {
    printDocument.documentElement.lang = document.documentElement.lang;
    printDocument.title = title;
    const style = printDocument.createElement("style");
    style.textContent = `
      @page { size: A4 portrait; margin: 14mm 12mm; }
      html { color-scheme: light; }
      body { margin: 0; background: white; color: #17212b; font: 10pt/1.45 Arial, sans-serif; }
      * { box-sizing: border-box; overflow-wrap: anywhere; }
      h1 { margin: 0 0 6pt; font-size: 20pt; line-height: 1.2; }
      h2, h3, h4 { margin: 14pt 0 6pt; font-size: 12pt; break-after: avoid; }
      p { margin: 4pt 0; }
      section { margin-bottom: 12pt; }
      ul { padding: 0; list-style: none; }
      li { padding: 4pt 0; border-bottom: 1px solid #d6dce2; break-inside: avoid; }
      li strong { margin-left: 10pt; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 8pt; font-size: 9pt; }
      thead { display: table-header-group; }
      tr { break-inside: avoid; }
      th, td { padding: 6pt 4pt; vertical-align: top; text-align: left; border-bottom: 1px solid #d6dce2; }
      th { background: #edf1f4; font-weight: bold; }
      th:last-child, td:last-child { text-align: right; width: 16%; }
      td:nth-child(4) { white-space: pre-wrap; }
      caption, button, input, select, textarea, svg, [data-report-controls] { display: none !important; }
      a { color: inherit; text-decoration: none; }
    `;
    printDocument.head.appendChild(style);

    const snapshot = report.cloneNode(true) as HTMLElement;
    snapshot.querySelectorAll("[data-report-controls]").forEach((element) => element.remove());
    snapshot.removeAttribute("aria-busy");
    snapshot.querySelectorAll("[aria-busy]").forEach((element) => element.removeAttribute("aria-busy"));
    printDocument.body.appendChild(snapshot);

    await printDocument.fonts.ready;
    await new Promise<void>((resolve) => window.setTimeout(resolve, 100));
    printWindow.addEventListener("afterprint", cleanup, { once: true });
    // Fallback for browsers that do not emit afterprint for an iframe.
    cleanupTimer = window.setTimeout(cleanup, 300_000);
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}
