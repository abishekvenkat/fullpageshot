const SESSIONS = new Map();

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return false;

  if (msg.type === "GET_CAPTURES") {
    const data = SESSIONS.get(msg.sessionId) || null;
    if (data) SESSIONS.delete(msg.sessionId);
    sendResponse(data);
    return false;
  }

  if (msg.type === "START_CAPTURE") {
    startCapture(msg)
      .then(sendResponse)
      .catch((e) =>
        sendResponse({
          ok: false,
          error: String((e && e.message) || e),
        }),
      );
    return true;
  }

  return false;
});

async function startCapture({ tabId, windowId, sourceUrl, sourceTitle }) {
  const prepResults = await chrome.scripting.executeScript({
    target: { tabId },
    func: preparePage,
  });
  const dims = prepResults && prepResults[0] && prepResults[0].result;
  if (!dims) throw new Error("could not measure page");

  const { totalHeight, viewportWidth, viewportHeight, dpr } = dims;
  const expectedSteps = Math.max(1, Math.ceil(totalHeight / viewportHeight));
  const maxSteps = 200;

  const captures = [];
  let requestedY = 0;
  let lastActualY = -1;
  let step = 0;

  try {
    while (step < maxSteps) {
      const scrollResults = await chrome.scripting.executeScript({
        target: { tabId },
        func: scrollAndPrep,
        args: [requestedY, step > 0],
      });
      const actualY =
        scrollResults && scrollResults[0] ? scrollResults[0].result : requestedY;

      await sleep(300);

      let dataUrl;
      try {
        dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
          format: "png",
        });
      } catch (_) {
        await sleep(800);
        dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
          format: "png",
        });
      }

      captures.push({ y: actualY, dataUrl });

      chrome.runtime
        .sendMessage({
          type: "CAPTURE_PROGRESS",
          current: step + 1,
          total: expectedSteps,
        })
        .catch(() => {});

      step += 1;
      const reachedBottom = actualY + viewportHeight >= totalHeight - 1;
      const stuck = actualY === lastActualY && step > 1;
      if (reachedBottom || stuck) break;
      lastActualY = actualY;
      requestedY = actualY + viewportHeight;
    }
  } finally {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: restorePage,
    });
  }

  const sessionId = `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  SESSIONS.set(sessionId, {
    captures,
    totalHeight,
    viewportWidth,
    viewportHeight,
    dpr,
    sourceUrl: sourceUrl || "",
    sourceTitle: sourceTitle || "page",
  });

  await chrome.tabs.create({
    url: chrome.runtime.getURL(`viewer.html?id=${sessionId}`),
  });

  return { ok: true, count: captures.length };
}

function preparePage() {
  const html = document.documentElement;
  const body = document.body;
  if (!body) return null;
  const state = {
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    htmlScrollBehavior: html.style.scrollBehavior,
  };
  window.__fullpageShotState = state;
  html.style.scrollBehavior = "auto";

  const style = document.createElement("style");
  style.id = "__fullpageShotStyle";
  style.textContent =
    "html, body { scrollbar-width: none !important; }" +
    "::-webkit-scrollbar { width: 0 !important; height: 0 !important; display: none !important; }";
  (document.head || html).appendChild(style);

  const totalHeight = Math.max(
    body.scrollHeight,
    body.offsetHeight,
    html.scrollHeight,
    html.offsetHeight,
    html.clientHeight,
  );

  return {
    totalHeight,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    dpr: window.devicePixelRatio || 1,
  };
}

function scrollAndPrep(y, hideFixed) {
  if (hideFixed && !window.__fullpageShotHidden) {
    const hidden = [];
    const all = document.querySelectorAll("body *");
    for (const el of all) {
      const cs = getComputedStyle(el);
      if (
        (cs.position === "fixed" || cs.position === "sticky") &&
        cs.visibility !== "hidden"
      ) {
        hidden.push({ el, prev: el.style.visibility });
        el.style.visibility = "hidden";
      }
    }
    window.__fullpageShotHidden = hidden;
  }
  window.scrollTo(0, y);
  return window.scrollY;
}

function restorePage() {
  const state = window.__fullpageShotState;
  if (state) {
    document.documentElement.style.scrollBehavior = state.htmlScrollBehavior;
    window.scrollTo(state.scrollX, state.scrollY);
    delete window.__fullpageShotState;
  }
  const injected = document.getElementById("__fullpageShotStyle");
  if (injected) injected.remove();
  const hidden = window.__fullpageShotHidden;
  if (hidden) {
    for (const item of hidden) {
      item.el.style.visibility = item.prev || "";
    }
    delete window.__fullpageShotHidden;
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
