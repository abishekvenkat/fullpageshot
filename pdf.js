// Minimal PDF builder. Embeds a single JPEG image as one tall page.
// No external dependency, so the extension can pass Chrome Web Store
// "no remote code" review.

(function (root) {
  const enc = new TextEncoder();

  function pad10(n) {
    let s = String(n);
    while (s.length < 10) s = "0" + s;
    return s;
  }

  function concat(parts) {
    let total = 0;
    for (const p of parts) total += p.length;
    const out = new Uint8Array(total);
    let off = 0;
    for (const p of parts) {
      out.set(p, off);
      off += p.length;
    }
    return out;
  }

  // jpegBytes: Uint8Array of a JPEG file
  // widthPx, heightPx: pixel dimensions of the JPEG
  function buildPdfFromJpeg(jpegBytes, widthPx, heightPx) {
    // PDF user space is points; 1 pt = 1/72 inch. Map CSS pixels at 96 DPI.
    const widthPt = (widthPx * 72) / 96;
    const heightPt = (heightPx * 72) / 96;

    const parts = [];
    const offsets = [0, 0, 0, 0, 0, 0];
    let cursor = 0;

    function push(buf) {
      const bytes = typeof buf === "string" ? enc.encode(buf) : buf;
      parts.push(bytes);
      cursor += bytes.length;
    }

    // Header — binary marker hints to readers that this is binary
    push("%PDF-1.4\n%\xC3\xA1\xC3\xA9\xC3\xAF\xC3\xB3\n");

    offsets[1] = cursor;
    push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    offsets[2] = cursor;
    push("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

    offsets[3] = cursor;
    push(
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
        widthPt +
        " " +
        heightPt +
        "] /Resources << /XObject << /Im0 4 0 R >> /ProcSet [/PDF /ImageC] >> /Contents 5 0 R >>\nendobj\n",
    );

    offsets[4] = cursor;
    push(
      "4 0 obj\n<< /Type /XObject /Subtype /Image /Width " +
        widthPx +
        " /Height " +
        heightPx +
        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
        jpegBytes.length +
        " >>\nstream\n",
    );
    push(jpegBytes);
    push("\nendstream\nendobj\n");

    const content =
      "q\n" + widthPt + " 0 0 " + heightPt + " 0 0 cm\n/Im0 Do\nQ\n";
    const contentBytes = enc.encode(content);
    offsets[5] = cursor;
    push(
      "5 0 obj\n<< /Length " + contentBytes.length + " >>\nstream\n",
    );
    push(contentBytes);
    push("endstream\nendobj\n");

    const xrefOffset = cursor;
    let xref = "xref\n0 6\n0000000000 65535 f \n";
    for (let i = 1; i <= 5; i++) {
      xref += pad10(offsets[i]) + " 00000 n \n";
    }
    push(xref);
    push(
      "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
        xrefOffset +
        "\n%%EOF\n",
    );

    return concat(parts);
  }

  root.FullpagePdf = { buildPdfFromJpeg };
})(self);
