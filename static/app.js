const chatMessages = document.getElementById("chatMessages");
const suggestionsBar = document.getElementById("suggestionsBar");
const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("userInput");
const sidebar = document.getElementById("sidebar");
const menuToggleBtn = document.getElementById("menuToggleBtn");
const themeToggleBtn = document.getElementById("themeToggleBtn");
const clearChatBtn = document.getElementById("clearChatBtn");
const voiceBtn = document.getElementById("voiceBtn");

const enquiryModal = document.getElementById("enquiryModal");
const openEnquiryBtn = document.getElementById("openEnquiryBtn");
const closeEnquiryBtn = document.getElementById("closeEnquiryBtn");
const cancelEnquiryBtn = document.getElementById("cancelEnquiryBtn");
const enquiryForm = document.getElementById("enquiryForm");
const enquiryFormStatus = document.getElementById("enquiryFormStatus");

const sessionId =
  localStorage.getItem("college_chat_session") ||
  `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
localStorage.setItem("college_chat_session", sessionId);

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatBotText(text) {
  let html = escapeHtml(text);
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
  html = html.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  return html;
}

function currentTime() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function scrollToBottom() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function renderSuggestions(items) {
  suggestionsBar.innerHTML = "";
  (items || []).forEach((label) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.textContent = label;
    btn.addEventListener("click", () => {
      if (label.toLowerCase().includes("enquiry form") || label === "Submit Enquiry" || label === "Apply Now") {
        openEnquiryModal();
        return;
      }
      sendMessage(label);
    });
    suggestionsBar.appendChild(btn);
  });
}

const BOT_AVATAR_SVG = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M22 10v5M2 10l10-5 10 5-10 5z" />
    <path d="M6 12v4.5c0 1.6 2.7 2.8 6 2.8s6-1.2 6-2.8V12" />
  </svg>
`;

function appendMessage({ sender, text, intent, confidence, chatId }) {
  const row = document.createElement("div");
  row.className = `msg-row ${sender}`;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  if (sender === "bot") {
    avatar.innerHTML = BOT_AVATAR_SVG;
  } else {
    avatar.textContent = "You";
  }

  const wrap = document.createElement("div");
  wrap.className = "bubble-wrap";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  if (sender === "bot") {
    bubble.innerHTML = formatBotText(text);
  } else {
    bubble.textContent = text;
  }

  const meta = document.createElement("div");
  meta.className = "msg-meta";
  meta.innerHTML = `<span>${currentTime()}</span>`;

  if (sender === "bot" && intent) {
    const badge = document.createElement("span");
    badge.className = "intent-badge";
    const pct = typeof confidence === "number" ? ` · ${Math.round(confidence * 100)}%` : "";
    badge.textContent = `${intent}${pct}`;
    meta.appendChild(badge);
  }

  if (sender === "bot" && chatId) {
    const upBtn = document.createElement("button");
    upBtn.className = "feedback-btn";
    upBtn.type = "button";
    upBtn.title = "Helpful";
    upBtn.textContent = "👍";

    const downBtn = document.createElement("button");
    downBtn.className = "feedback-btn";
    downBtn.type = "button";
    downBtn.title = "Needs improvement";
    downBtn.textContent = "👎";

    upBtn.addEventListener("click", () => sendFeedback(chatId, 1, upBtn, downBtn));
    downBtn.addEventListener("click", () => sendFeedback(chatId, -1, upBtn, downBtn));
    meta.appendChild(upBtn);
    meta.appendChild(downBtn);
  }

  wrap.appendChild(bubble);
  wrap.appendChild(meta);
  row.appendChild(avatar);
  row.appendChild(wrap);
  chatMessages.appendChild(row);
  scrollToBottom();
}

function showTypingIndicator() {
  const row = document.createElement("div");
  row.className = "msg-row bot";
  row.id = "typingIndicator";
  row.innerHTML = `
    <div class="avatar">${BOT_AVATAR_SVG}</div>
    <div class="bubble-wrap">
      <div class="bubble">
        <div class="typing-dots"><span></span><span></span><span></span></div>
      </div>
    </div>
  `;
  chatMessages.appendChild(row);
  scrollToBottom();
}

function removeTypingIndicator() {
  const el = document.getElementById("typingIndicator");
  if (el) el.remove();
}

async function sendFeedback(chatId, rating, upBtn, downBtn) {
  try {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, rating }),
    });
    if (res.ok) {
      upBtn.classList.toggle("active-up", rating === 1);
      downBtn.classList.toggle("active-down", rating === -1);
    }
  } catch (err) {
    console.error("Feedback error:", err);
  }
}

async function sendMessage(text) {
  const trimmed = text.trim();
  if (!trimmed) return;

  appendMessage({ sender: "user", text: trimmed });
  userInput.value = "";
  sidebar.classList.remove("open");
  showTypingIndicator();

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: trimmed, session_id: sessionId }),
    });
    const data = await res.json();
    removeTypingIndicator();

    if (!res.ok) {
      appendMessage({ sender: "bot", text: data.error || "Something went wrong." });
      return;
    }

    appendMessage({
      sender: "bot",
      text: data.response,
      intent: data.intent,
      confidence: data.confidence,
      chatId: data.chat_id,
    });
    renderSuggestions(data.suggestions);
  } catch (err) {
    removeTypingIndicator();
    appendMessage({
      sender: "bot",
      text: "Unable to reach the chatbot server. Please verify the Python server is running.",
    });
  }
}

let cachedCollegeInfo = null;

function showWelcomeMessage(collegeInfo) {
  const info = collegeInfo || cachedCollegeInfo;
  chatMessages.innerHTML = "";
  const name = info?.college_name || "Excel Engineering College";
  const shortName = info?.short_name || "EEC";
  appendMessage({
    sender: "bot",
    text: `Welcome to **${name} (${shortName})**!\nI'm your AI College Enquiry Chatbot. Ask me anything about **courses, fees, eligibility, admissions, placements, hostels, or scholarships**.`,
    intent: "welcome",
  });
  renderSuggestions(["Courses Offered", "Fee Structure", "Admission Process", "Placements", "Hostel Facilities", "Submit Enquiry"]);
}

async function loadCollegeInfo() {
  try {
    const res = await fetch("/api/college-info");
    if (!res.ok) return showWelcomeMessage(null);
    const data = await res.json();
    const info = data.college_info || {};
    cachedCollegeInfo = info;
    const metrics = data.model_metrics || {};

    document.getElementById("collegeShortName").textContent = info.short_name || "EEC";
    document.getElementById("collegeFullName").textContent = info.college_name || "Excel Engineering College";
    document.getElementById("collegeTagline").textContent = info.tagline || "";
    document.getElementById("infoHelpline").textContent = info.helpline || "";
    document.getElementById("infoEmail").textContent = info.admissions_email || "";
    document.getElementById("infoHours").textContent = info.office_hours || "";
    const websiteLink = document.getElementById("infoWebsite");
    if (websiteLink && info.website) {
      websiteLink.href = info.website;
      websiteLink.textContent = info.website.replace(/^https?:\/\//, "").replace(/\/$/, "");
    }
    const polyLink = document.getElementById("infoPolytechnicWebsite");
    if (polyLink && (info.polytechnic_website || info.group_website)) {
      const polyUrl = info.polytechnic_website || info.group_website;
      polyLink.href = polyUrl;
      polyLink.textContent = polyUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
    }
    if (metrics.cv_accuracy) {
      document.getElementById("modelStatusPill").textContent =
        `ML Active · ${metrics.cv_accuracy}% CV Acc (${metrics.total_intents} Intents)`;
    }
    showWelcomeMessage(info);
  } catch {
    showWelcomeMessage(null);
  }
}

function openEnquiryModal() {
  enquiryFormStatus.textContent = "";
  enquiryFormStatus.className = "form-status";
  enquiryModal.classList.remove("hidden");
}

function closeEnquiryModal() {
  enquiryModal.classList.add("hidden");
}

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  sendMessage(userInput.value);
});

document.querySelectorAll(".topic-btn").forEach((btn) => {
  btn.addEventListener("click", () => sendMessage(btn.dataset.query));
});

menuToggleBtn.addEventListener("click", () => sidebar.classList.toggle("open"));
clearChatBtn.addEventListener("click", () => showWelcomeMessage(null));

themeToggleBtn.addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem("college_chat_theme", document.body.classList.contains("dark") ? "dark" : "light");
});

if (localStorage.getItem("college_chat_theme") === "dark") {
  document.body.classList.add("dark");
}

openEnquiryBtn.addEventListener("click", openEnquiryModal);
closeEnquiryBtn.addEventListener("click", closeEnquiryModal);
cancelEnquiryBtn.addEventListener("click", closeEnquiryModal);
enquiryModal.addEventListener("click", (e) => {
  if (e.target === enquiryModal) closeEnquiryModal();
});

enquiryForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(enquiryForm).entries());
  enquiryFormStatus.textContent = "Submitting...";
  enquiryFormStatus.className = "form-status";

  try {
    const res = await fetch("/api/enquiry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      enquiryFormStatus.textContent = data.error || "Failed to submit.";
      enquiryFormStatus.className = "form-status error";
      return;
    }
    enquiryFormStatus.textContent = data.message;
    enquiryFormStatus.className = "form-status success";
    enquiryForm.reset();
    setTimeout(() => {
      closeEnquiryModal();
      appendMessage({ sender: "bot", text: `✅ ${data.message}`, intent: "enquiry_saved" });
    }, 900);
  } catch {
    enquiryFormStatus.textContent = "Network error while saving enquiry.";
    enquiryFormStatus.className = "form-status error";
  }
});

// Optional Web Speech API voice input
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
  const recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.interimResults = false;

  voiceBtn.addEventListener("click", () => {
    voiceBtn.classList.add("listening");
    recognition.start();
  });

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    userInput.value = transcript;
    voiceBtn.classList.remove("listening");
    sendMessage(transcript);
  };

  recognition.onerror = () => voiceBtn.classList.remove("listening");
  recognition.onend = () => voiceBtn.classList.remove("listening");
} else {
  voiceBtn.style.display = "none";
}

loadCollegeInfo();
