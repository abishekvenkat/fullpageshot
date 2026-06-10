const statusEl = document.getElementById("status");
const previewWrap = document.getElementById("preview-wrap");
const previewImg = document.getElementById("preview");
const metaEl = document.getElementById("meta");
const dimsEl = document.getElementById("dims");
const pngBtn = document.getElementById("download-png");
const pdfBtn = document.getElementById("download-pdf");

const STATE = {
  pngBlob: null,
  jpegBytes: null,
  finalWidth: 0,
  finalHeight: 0,
  baseName: "fullpage",
};

function setStatus(s) {
  statusEl.textContent = s || "";
}

function safeBaseName(title) {
  const cleaned = (title || "fullpage")
    .replace(/[\\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 80);
  return cleaned || "fullpage";
}

function timestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return (
    d.getFullYear() +
    p(d.getMonth() + 1) +
    p(d.getDate()) +
    "_" +
    p(d.getHours()) +
    p(d.getMinutes()) +
    p(d.getSeconds())
  );
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function blobToBytes(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(new Uint8Array(fr.result));
    fr.onerror = reject;
    fr.readAsArrayBuffer(blob);
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      type,
      quality,
    );
  });
}

async function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  try {
    await chrome.downloads.download({
      url,
      filename,
      saveAs: false,
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

async function main() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  if (!id) {
    setStatus("missing session id");
    return;
  }

  const data = await chrome.runtime.sendMessage({
    type: "GET_CAPTURES",
    sessionId: id,
  });

  if (!data || !data.captures || data.captures.length === 0) {
    setStatus("no capture data — service worker may have restarted");
    return;
  }

  const {
    captures,
    totalHeight,
    viewportWidth,
    viewportHeight,
    dpr,
    sourceUrl,
    sourceTitle,
  } = data;

  STATE.baseName = safeBaseName(sourceTitle) + "_" + timestamp();
  metaEl.textContent = sourceUrl || "";

  setStatus(`stitching ${captures.length} viewport(s)...`);

  const images = [];
  for (const c of captures) {
    images.push({ y: c.y, img: await loadImage(c.dataUrl) });
  }

  const sample = images[0].img;
  const sampleW = sample.naturalWidth;
  const sampleH = sample.naturalHeight;
  const effectiveDpr = sampleW / viewportWidth || dpr || 1;

  const finalW = Math.round(viewportWidth * effectiveDpr);
  const finalH = Math.round(totalHeight * effectiveDpr);

  STATE.finalWidth = finalW;
  STATE.finalHeight = finalH;

  const canvas = document.createElement("canvas");
  canvas.width = finalW;
  canvas.height = finalH;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, finalW, finalH);

  for (const { y, img } of images) {
    const destY = Math.round(y * effectiveDpr);
    ctx.drawImage(img, 0, destY);
  }

  dimsEl.textContent = `${viewportWidth} × ${totalHeight} px  ·  ${captures.length} captures  ·  dpr ${effectiveDpr.toFixed(2)}`;

  setStatus("encoding...");

  STATE.pngBlob = await canvasToBlob(canvas, "image/png");

  const jpegBlob = await canvasToBlob(canvas, "image/jpeg", 0.9);
  STATE.jpegBytes = await blobToBytes(jpegBlob);

  const previewUrl = URL.createObjectURL(STATE.pngBlob);
  previewImg.src = previewUrl;
  previewWrap.hidden = false;
  setStatus("");

  pngBtn.disabled = false;
  pdfBtn.disabled = false;

  pngBtn.addEventListener("click", () => savePng());
  pdfBtn.addEventListener("click", () => savePdf());
}

async function savePng() {
  if (!STATE.pngBlob) return;
  await downloadBlob(STATE.pngBlob, STATE.baseName + ".png");
}

async function savePdf() {
  if (!STATE.jpegBytes) return;
  const pdfBytes = self.FullpagePdf.buildPdfFromJpeg(
    STATE.jpegBytes,
    STATE.finalWidth,
    STATE.finalHeight,
  );
  const pdfBlob = new Blob([pdfBytes], { type: "application/pdf" });
  await downloadBlob(pdfBlob, STATE.baseName + ".pdf");
}

main().catch((e) => {
  setStatus("error: " + (e && e.message ? e.message : String(e)));
});
