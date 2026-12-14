const chatViewport = document.querySelector(".chat-viewport");
const chat = document.getElementById("chat");
const emptyState = document.getElementById("empty-state");
const chatForm = document.getElementById("chat-form");
const input = document.getElementById("input");
const sendButton = document.getElementById("send");
const newChatButton = document.getElementById("new-chat");
const themeToggleButton = document.getElementById("theme-toggle");
const promptChips = document.querySelectorAll(".prompt-chip");

function createSessionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "session-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

// One id per conversation. Refreshing or clicking "New Chat" starts a new chat.
let sessionId = createSessionId();
let isSending = false;

function initTheme() {
  const savedTheme = localStorage.getItem("rag-chat-theme");
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = savedTheme || (prefersDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme");
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("rag-chat-theme", next);
}

function autoResizeInput() {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 140) + "px";
}

function scrollToBottom() {
  chatViewport.scrollTop = chatViewport.scrollHeight;
}

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function createBotAvatar() {
  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.setAttribute("aria-hidden", "true");

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.9");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");

  const path = document.createElementNS(svgNS, "path");
  path.setAttribute("d", "M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z");
  svg.appendChild(path);
  avatar.appendChild(svg);

  return avatar;
}

function appendInlineFormattedText(parent, text) {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }

    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      const strong = document.createElement("strong");
      strong.textContent = token.slice(2, -2);
      parent.appendChild(strong);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      const code = document.createElement("code");
      code.textContent = token.slice(1, -1);
      parent.appendChild(code);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

function renderFormattedReply(container, text) {
  container.textContent = "";
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let listEl = null;
  let listType = null;

  const flushList = () => {
    if (listEl) {
      container.appendChild(listEl);
      listEl = null;
      listType = null;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushList();
      continue;
    }

    const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);

    if (ulMatch) {
      if (listType !== "ul") {
        flushList();
        listEl = document.createElement("ul");
        listType = "ul";
      }
      const li = document.createElement("li");
      appendInlineFormattedText(li, ulMatch[1]);
      listEl.appendChild(li);
    } else if (olMatch) {
      if (listType !== "ol") {
        flushList();
        listEl = document.createElement("ol");
        listType = "ol";
      }
      const li = document.createElement("li");
      appendInlineFormattedText(li, olMatch[1]);
      listEl.appendChild(li);
    } else {
      flushList();
      const p = document.createElement("p");
      appendInlineFormattedText(p, rawLine);
      container.appendChild(p);
    }
  }

  flushList();

  if (!container.hasChildNodes()) {
    container.textContent = text;
  }
}

function createThinkingIndicator() {
  const wrapper = document.createElement("div");
  wrapper.className = "typing-indicator";

  const dots = document.createElement("span");
  dots.className = "typing-dots";
  dots.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 3; i += 1) {
    dots.appendChild(document.createElement("span"));
  }

  const label = document.createElement("span");
  label.textContent = "Thinking...";

  wrapper.appendChild(dots);
  wrapper.appendChild(label);
  return wrapper;
}

function addMessage(text, who, options = {}) {
  emptyState.classList.add("hidden");

  const row = document.createElement("div");
  row.className = "message-row " + who;

  if (who === "bot") {
    row.appendChild(createBotAvatar());
  }

  const wrap = document.createElement("div");
  wrap.className = "bubble-wrap";

  const meta = document.createElement("div");
  meta.className = "bubble-meta";

  const senderLabel = document.createElement("span");
  senderLabel.textContent = who === "user" ? "You" : "Assistant";

  const timeLabel = document.createElement("span");
  timeLabel.textContent = formatTime(new Date());

  meta.appendChild(senderLabel);
  meta.appendChild(timeLabel);

  const bubble = document.createElement("div");
  bubble.className = "bubble";

  const content = document.createElement("div");
  content.className = "bubble-content";

  if (options.thinking) {
    content.appendChild(createThinkingIndicator());
  } else if (who === "bot") {
    renderFormattedReply(content, text);
  } else {
    content.textContent = text;
  }

  bubble.appendChild(content);
  wrap.appendChild(meta);
  wrap.appendChild(bubble);

  let copyBtn = null;
  if (who === "bot") {
    copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "copy-btn";
    copyBtn.textContent = "Copy";
    copyBtn.hidden = Boolean(options.thinking);

    copyBtn.addEventListener("click", async () => {
      const textToCopy = row.dataset.rawText || content.textContent || "";
      if (!textToCopy) return;
      try {
        await navigator.clipboard.writeText(textToCopy);
        copyBtn.textContent = "Copied";
        copyBtn.classList.add("copied");
        setTimeout(() => {
          copyBtn.textContent = "Copy";
          copyBtn.classList.remove("copied");
        }, 1500);
      } catch {
        copyBtn.textContent = "Unavailable";
        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1500);
      }
    });

    meta.appendChild(copyBtn);
  }

  row.appendChild(wrap);
  chat.appendChild(row);
  scrollToBottom();

  return { row, content, copyBtn };
}

async function sendMessage(overrideText) {
  if (isSending) return;

  const message = (typeof overrideText === "string" ? overrideText : input.value).trim();
  if (!message) return;

  isSending = true;
  sendButton.disabled = true;

  addMessage(message, "user");

  if (typeof overrideText !== "string") {
    input.value = "";
    autoResizeInput();
  }

  const reply = addMessage("", "bot", { thinking: true });

  try {
    const response = await fetch("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: message, session_id: sessionId })
    });

    if (!response.ok) {
      throw new Error("Server error " + response.status);
    }

    const data = await response.json();
    const answerText = typeof data.answer === "string" ? data.answer : "";
    reply.row.dataset.rawText = answerText;
    renderFormattedReply(reply.content, answerText);
    if (reply.copyBtn) {
      reply.copyBtn.hidden = false;
    }
  } catch (error) {
    reply.row.classList.add("is-error");
    const errText = "Error: " + error.message;
    reply.row.dataset.rawText = errText;
    reply.content.textContent = errText;
    if (reply.copyBtn) {
      reply.copyBtn.hidden = false;
    }
  } finally {
    isSending = false;
    sendButton.disabled = false;
    scrollToBottom();
    input.focus();
  }
}

function resetChat() {
  if (isSending) return;
  sessionId = createSessionId();
  chat.textContent = "";
  emptyState.classList.remove("hidden");
  input.value = "";
  autoResizeInput();
  input.focus();
}

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage();
});

input.addEventListener("input", autoResizeInput);

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

newChatButton.addEventListener("click", resetChat);
themeToggleButton.addEventListener("click", toggleTheme);

promptChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const prompt = chip.getAttribute("data-prompt");
    if (prompt) {
      sendMessage(prompt);
    }
  });
});

initTheme();
input.focus();
