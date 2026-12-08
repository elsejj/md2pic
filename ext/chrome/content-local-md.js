(() => {
  const HOST_ID = "md2pic-ext-launcher";
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.position = "fixed";
  host.style.top = "16px";
  host.style.right = "16px";
  host.style.zIndex = "2147483647";

  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    .wrap {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #1e293b;
      color: #f8fafc;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 9999px;
      padding: 6px 8px 6px 12px;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.25);
      font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 13px;
      line-height: 1;
    }
    .launch {
      appearance: none;
      border: none;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
      padding: 2px 4px;
      border-radius: 9999px;
    }
    .launch:hover {
      color: #a5b4fc;
    }
    .launch:disabled {
      opacity: 0.65;
      cursor: wait;
    }
    .close {
      appearance: none;
      border: none;
      background: rgba(255, 255, 255, 0.12);
      color: #cbd5e1;
      width: 20px;
      height: 20px;
      border-radius: 9999px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      line-height: 1;
      padding: 0;
    }
    .close:hover {
      background: rgba(255, 255, 255, 0.24);
      color: #ffffff;
    }
  `;

  const wrap = document.createElement("div");
  wrap.className = "wrap";

  const launchBtn = document.createElement("button");
  launchBtn.type = "button";
  launchBtn.className = "launch";
  launchBtn.textContent = "用 md2pic 排版转图";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "close";
  closeBtn.title = "关闭浮窗";
  closeBtn.textContent = "×";

  launchBtn.addEventListener("click", async () => {
    launchBtn.disabled = true;
    launchBtn.textContent = "正在打开...";
    try {
      const response = await chrome.runtime.sendMessage({
        type: "OPEN_LOCAL_FILE",
        fileUrl: window.location.href,
      });
      if (!response?.ok) {
        launchBtn.textContent = "打开失败，请重试";
        launchBtn.disabled = false;
        return;
      }
      launchBtn.textContent = "用 md2pic 排版转图";
      launchBtn.disabled = false;
    } catch {
      launchBtn.textContent = "打开失败，请重试";
      launchBtn.disabled = false;
    }
  });

  closeBtn.addEventListener("click", () => {
    host.remove();
  });

  wrap.append(launchBtn, closeBtn);
  shadow.append(style, wrap);

  const target = document.body || document.documentElement;
  if (target) {
    target.appendChild(host);
  }
})();
