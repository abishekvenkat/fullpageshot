const captureBtn = document.getElementById("capture");
const statusEl = document.getElementById("status");
const progressEl = document.getElementById("progress");
const progressFill = document.getElementById("progress-fill");
const progressCount = document.getElementById("progress-count");
const progressLabel = document.getElementById("progress-label");

function setStatus(text) {
  statusEl.textContent = text || "";
}

function showProgress() {
  progressEl.hidden = false;
}

function setProgress(current, total) {
  const pct =
    total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
  progressFill.style.width = pct + "%";
  progressCount.textContent = current + "/" + total;
}

captureBtn.addEventListener("click", async () => {
  captureBtn.disabled = true;
  setStatus("");
  showProgress();
  progressLabel.textContent = "preparing";
  setProgress(0, 0);

  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });

  if (!tab || !tab.id) {
    setStatus("no active tab");
    captureBtn.disabled = false;
    return;
  }

  if (
    tab.url &&
    (tab.url.startsWith("chrome://") ||
      tab.url.startsWith("chrome-extension://") ||
      tab.url.startsWith("edge://") ||
      tab.url.startsWith("about:"))
  ) {
    setStatus("cannot capture this page");
    captureBtn.disabled = false;
    return;
  }

  try {
    const res = await chrome.runtime.sendMessage({
      type: "START_CAPTURE",
      tabId: tab.id,
      windowId: tab.windowId,
      sourceUrl: tab.url || "",
      sourceTitle: tab.title || "",
    });

    if (res && res.ok) {
      progressLabel.textContent = "done";
      window.close();
    } else {
      setStatus((res && res.error) || "capture failed");
      captureBtn.disabled = false;
    }
  } catch (e) {
    setStatus(String(e && e.message ? e.message : e));
    captureBtn.disabled = false;
  }
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === "CAPTURE_PROGRESS") {
    progressLabel.textContent = "capturing";
    setProgress(msg.current, msg.total);
  }
});
