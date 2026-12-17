const chatMessages = document.getElementById("chatMessages");
const suggestionsBar = document.getElementById("suggestionsBar");
const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("userInput");
const sidebar = document.getElementById("sidebar");
const menuToggleBtn = document.getElementById("menuToggleBtn");
const themeToggleBtn = document.getElementById("themeToggleBtn");
const clearChatBtn = document.getElementById("clearChatBtn");
const exportChatBtn = document.getElementById("exportChatBtn");
const voiceBtn = document.getElementById("voiceBtn");
const latestPills = document.getElementById("latestPills");

const coursesModal = document.getElementById("coursesModal");
const openCoursesBtn = document.getElementById("openCoursesBtn");
const closeCoursesBtn = document.getElementById("closeCoursesBtn");
const courseSearchInput = document.getElementById("courseSearchInput");
const coursesGrid = document.getElementById("coursesGrid");

const placementsModal = document.getElementById("placementsModal");
const openPlacementsBtn = document.getElementById("openPlacementsBtn");
const closePlacementsBtn = document.getElementById("closePlacementsBtn");
const placementStatsGrid = document.getElementById("placementStatsGrid");
const recruiterSectors = document.getElementById("recruiterSectors");
const askPlacementsBtn = document.getElementById("askPlacementsBtn");
const applyPlacementsBtn = document.getElementById("applyPlacementsBtn");

const toolsModal = document.getElementById("toolsModal");
const openToolsBtn = document.getElementById("openToolsBtn");
const closeToolsBtn = document.getElementById("closeToolsBtn");
const eligQualification = document.getElementById("eligQualification");
const eligMarks = document.getElementById("eligMarks");
const checkEligBtn = document.getElementById("checkEligBtn");
const eligResults = document.getElementById("eligResults");
const compareCourseA = document.getElementById("compareCourseA");
const compareCourseB = document.getElementById("compareCourseB");
const compareTableWrap = document.getElementById("compareTableWrap");
const estProgram = document.getElementById("estProgram");
const estHostel = document.getElementById("estHostel");
const estTransport = document.getElementById("estTransport");
const estScholarship = document.getElementById("estScholarship");
const estimatorSummary = document.getElementById("estimatorSummary");
const bookVisitBtn = document.getElementById("bookVisitBtn");

const enquiryModal = document.getElementById("enquiryModal");
const openEnquiryBtn = document.getElementById("openEnquiryBtn");
const closeEnquiryBtn = document.getElementById("closeEnquiryBtn");
const cancelEnquiryBtn = document.getElementById("cancelEnquiryBtn");
const enquiryForm = document.getElementById("enquiryForm");
const enquiryFormStatus = document.getElementById("enquiryFormStatus");
const chatTranscript = [];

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

  if (sender === "bot" && text) {
    const copyBtn = document.createElement("button");
    copyBtn.className = "copy-btn";
    copyBtn.type = "button";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = "Copied!";
        setTimeout(() => { copyBtn.textContent = "Copy"; }, 1400);
      } catch {
        copyBtn.textContent = "Copy";
      }
    });
    meta.appendChild(copyBtn);
  }

  chatTranscript.push({ time: currentTime(), sender, text, intent });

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

function renderWelcomeHero() {
  const hero = document.createElement("div");
  hero.className = "welcome-hero";
  hero.innerHTML = `
    <div class="hero-banner-wrap">
      <img class="hero-banner-img" src="/static/campus-banner.jpg" alt="Excel Engineering College Campus" onerror="this.style.display='none'" />
      <div class="hero-banner-overlay">
        <h3>Excel Engineering College &amp; Excel Polytechnic College</h3>
        <p>NH-544, Komarapalayam &bull; Autonomous &bull; NAAC 'A+' &bull; NBA Accredited &bull; TNEA Code: 2634</p>
      </div>
    </div>
    <div class="hero-cards-grid">
      <button type="button" class="hero-card" data-hero-action="courses">
        <div class="hero-card-title">Courses &amp; TNEA 2634</div>
        <div class="hero-card-desc">Explore 8 B.E., B.Tech, MBA, MCA &amp; Polytechnic Diploma programs.</div>
      </button>
      <button type="button" class="hero-card" data-hero-action="placements">
        <div class="hero-card-title">31+ Hiring Companies</div>
        <div class="hero-card-desc">TCS, Cognizant, Wipro, TVS Motor, L&amp;T &amp; up to ₹12.5 LPA packages.</div>
      </button>
      <button type="button" class="hero-card" data-hero-action="tools">
        <div class="hero-card-title">Eligibility &amp; Fee Tools</div>
        <div class="hero-card-desc">Check cutoff eligibility, compare 2 courses &amp; estimate fees.</div>
      </button>
      <button type="button" class="hero-card" data-hero-action="hostel">
        <div class="hero-card-title">Hostel &amp; Campus Life</div>
        <div class="hero-card-desc">Separate hostels, NH-544 bus fleet, Excel TBI &amp; IIC labs.</div>
      </button>
    </div>
  `;

  hero.querySelector('[data-hero-action="courses"]').addEventListener("click", () => {
    renderCoursesExplorer(courseSearchInput ? courseSearchInput.value : "");
    coursesModal.classList.remove("hidden");
  });
  hero.querySelector('[data-hero-action="placements"]').addEventListener("click", () => {
    renderPlacementsModal();
    placementsModal.classList.remove("hidden");
  });
  hero.querySelector('[data-hero-action="tools"]').addEventListener("click", () => {
    initStudentTools();
    toolsModal.classList.remove("hidden");
  });
  hero.querySelector('[data-hero-action="hostel"]').addEventListener("click", () => {
    sendMessage("Is hostel facility available?");
  });

  chatMessages.appendChild(hero);
  scrollToBottom();
}

function showWelcomeMessage(collegeInfo) {
  const info = collegeInfo || cachedCollegeInfo;
  chatMessages.innerHTML = "";
  chatTranscript.length = 0;
  const name = info?.college_name || "Excel Engineering College";
  const shortName = info?.short_name || "EEC";
  appendMessage({
    sender: "bot",
    text: `Welcome to **${name} (${shortName})**!\nI'm your AI College Enquiry Chatbot. Ask me anything about **courses, TNEA 2634 admissions, Polytechnic diploma programs, fees, placements, hostels, or scholarships**.`,
    intent: "welcome",
  });
  renderWelcomeHero();
  renderSuggestions(["Courses Offered", "Polytechnic / Diploma", "Admission Process", "Placements", "Hostel Facilities", "Submit Enquiry"]);
}

function renderLatestUpdates(updates) {
  if (!latestPills) return;
  const items = updates && updates.length ? updates : [
    { badge: "NEW", title: "Admissions Open 2026–27 (TNEA Code: 2634)", query: "What is the admission process?" },
    { badge: "ACCREDITED", title: "Autonomous • NAAC 'A+' • NBA Programs", query: "Tell me about Excel Engineering College" },
    { badge: "DIPLOMA", title: "Excel Polytechnic Admissions", query: "Tell me about Excel Polytechnic College" },
  ];
  latestPills.innerHTML = "";
  items.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "update-pill";
    btn.innerHTML = `<span class="update-tag">${escapeHtml(item.badge || "NEW")}</span><span>${escapeHtml(item.title)}</span>`;
    btn.addEventListener("click", () => sendMessage(item.query || item.title));
    latestPills.appendChild(btn);
  });
}

function renderCoursesExplorer(filter = "") {
  if (!coursesGrid) return;
  const courses = Object.entries(cachedCollegeInfo?.courses || {});
  const q = filter.trim().toLowerCase();
  const filtered = courses.filter(([, c]) =>
    !q ||
    c.name.toLowerCase().includes(q) ||
    c.highlights.toLowerCase().includes(q) ||
    (c.aliases || []).some((a) => a.toLowerCase().includes(q))
  );

  if (!filtered.length) {
    coursesGrid.innerHTML = "<p class='course-meta'>No matching programs found.</p>";
    return;
  }

  const mapToSelect = {
    btech_cse: "B.E. CSE",
    btech_aiml: "B.Tech AI & ML",
    btech_aids: "B.Tech AI & DS",
    btech_ece: "B.E. ECE",
    be_aero: "B.E. Aeronautical",
    mca: "MCA",
    mba: "MBA",
    diploma_polytechnic: "Diploma / Polytechnic",
  };

  coursesGrid.innerHTML = "";
  filtered.forEach(([key, c]) => {
    const card = document.createElement("div");
    card.className = "course-card";
    card.innerHTML = `
      <h4>${escapeHtml(c.name)}</h4>
      <div class="course-meta"><strong>Duration:</strong> ${escapeHtml(c.duration)} &bull; <strong>Intake:</strong> ${escapeHtml(String(c.intake))}</div>
      <div class="course-meta"><strong>Eligibility:</strong> ${escapeHtml(c.eligibility)}</div>
      <div class="course-meta">${escapeHtml(c.highlights)}</div>
      <div class="course-actions">
        <button type="button" class="btn-secondary ask-course-btn">Ask AI</button>
        <button type="button" class="send-btn apply-course-btn">Apply</button>
      </div>
    `;
    card.querySelector(".ask-course-btn").addEventListener("click", () => {
      coursesModal.classList.add("hidden");
      sendMessage(`Tell me about ${c.name}`);
    });
    card.querySelector(".apply-course-btn").addEventListener("click", () => {
      coursesModal.classList.add("hidden");
      openEnquiryModal(mapToSelect[key] || "");
    });
    coursesGrid.appendChild(card);
  });
}

function renderPlacementsModal() {
  if (!placementStatsGrid || !recruiterSectors) return;
  const pl = cachedCollegeInfo?.placements;
  if (!pl) {
    placementStatsGrid.innerHTML = "";
    recruiterSectors.innerHTML = "<p class='course-meta'>Placement details unavailable.</p>";
    return;
  }

  placementStatsGrid.innerHTML = `
    <div class="placement-stat-card">
      <div class="stat-label">Batch Placement Record</div>
      <div class="stat-val">${escapeHtml(pl.placement_rate)}</div>
    </div>
    <div class="placement-stat-card">
      <div class="stat-label">Salary Package Range</div>
      <div class="stat-val">${escapeHtml(pl.package_range)}</div>
    </div>
    <div class="placement-stat-card">
      <div class="stat-label">Pre-Placement Training</div>
      <div class="stat-val">${escapeHtml(pl.training_support)}</div>
    </div>
  `;

  recruiterSectors.innerHTML = "";
  (pl.sectors || []).forEach((sector) => {
    const card = document.createElement("div");
    card.className = "sector-card";
    const chips = (sector.companies || [])
      .map((co) => `<span class="company-chip">${escapeHtml(co)}</span>`)
      .join("");
    card.innerHTML = `<h4>${escapeHtml(sector.name)} (${sector.companies.length} Top Recruiters)</h4><div class="company-chips">${chips}</div>`;
    recruiterSectors.appendChild(card);
  });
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
    document.getElementById("collegeTagline").textContent = info.college_name || "Excel Engineering College";
    document.getElementById("infoHelpline").textContent = info.helpline || "";
    document.getElementById("infoEmail").textContent = info.admissions_email || "";
    document.getElementById("infoHours").textContent = info.office_hours || "";
    const websiteLink = document.getElementById("infoWebsite");
    if (websiteLink && info.website) {
      websiteLink.href = info.website;
    }
    const polyLink = document.getElementById("infoPolytechnicWebsite");
    if (polyLink && (info.polytechnic_website || info.group_website)) {
      polyLink.href = info.polytechnic_website || info.group_website;
    }
    if (metrics.cv_accuracy) {
      document.getElementById("modelStatusPill").textContent =
        `ML Active · ${metrics.cv_accuracy}% CV Acc (${metrics.total_intents} Intents)`;
    }
    renderLatestUpdates(info.latest_updates);
    renderCoursesExplorer("");
    renderPlacementsModal();
    initStudentTools();
    showWelcomeMessage(info);
  } catch {
    renderLatestUpdates(null);
    showWelcomeMessage(null);
  }
}

function openEnquiryModal(preselectCourse = "") {
  enquiryFormStatus.textContent = "";
  enquiryFormStatus.className = "form-status";
  if (typeof preselectCourse === "string" && preselectCourse) {
    document.getElementById("enquiryCourseSelect").value = preselectCourse;
  }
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

if (exportChatBtn) {
  exportChatBtn.addEventListener("click", () => {
    const lines = chatTranscript.map((m) => `[${m.time}] ${m.sender.toUpperCase()}: ${m.text}`);
    const blob = new Blob([lines.join("\n\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "college-enquiry-chat.txt";
    a.click();
    URL.revokeObjectURL(url);
  });
}

if (openCoursesBtn && coursesModal) {
  openCoursesBtn.addEventListener("click", () => {
    renderCoursesExplorer(courseSearchInput ? courseSearchInput.value : "");
    coursesModal.classList.remove("hidden");
  });
  closeCoursesBtn.addEventListener("click", () => coursesModal.classList.add("hidden"));
  coursesModal.addEventListener("click", (e) => {
    if (e.target === coursesModal) coursesModal.classList.add("hidden");
  });
  courseSearchInput.addEventListener("input", (e) => renderCoursesExplorer(e.target.value));
}

if (openPlacementsBtn && placementsModal) {
  openPlacementsBtn.addEventListener("click", () => {
    renderPlacementsModal();
    placementsModal.classList.remove("hidden");
  });
  closePlacementsBtn.addEventListener("click", () => placementsModal.classList.add("hidden"));
  placementsModal.addEventListener("click", (e) => {
    if (e.target === placementsModal) placementsModal.classList.add("hidden");
  });
  askPlacementsBtn.addEventListener("click", () => {
    placementsModal.classList.add("hidden");
    sendMessage("How are the placements and which companies hire students?");
  });
  applyPlacementsBtn.addEventListener("click", () => {
    placementsModal.classList.add("hidden");
    openEnquiryModal();
  });
}

function runEligibilityCheck() {
  if (!eligResults) return;
  const qual = eligQualification.value;
  const score = Number(eligMarks.value) || 0;
  const courses = cachedCollegeInfo?.courses || {};

  const matches = [];
  if (qual === "12th_pcm") {
    ["btech_cse", "btech_aiml", "btech_aids", "btech_ece", "be_aero"].forEach((k) => {
      if (courses[k]) matches.push({ key: k, course: courses[k], note: score > 100 ? `TNEA Cutoff ${score}/200 (Code: 2634)` : `HSC PCM ${score}% — TNEA Counseling (2634)` });
    });
  } else if (qual === "10th_sslc" || qual === "12th_iti") {
    if (courses.diploma_polytechnic) {
      matches.push({
        key: "diploma_polytechnic",
        course: courses.diploma_polytechnic,
        note: qual === "12th_iti" ? "Eligible for Direct 2nd Year Lateral Entry Diploma" : "Eligible for 3-Year Full-Time Polytechnic Diploma",
      });
    }
  } else if (qual === "ug_grad") {
    ["mca", "mba"].forEach((k) => {
      if (courses[k]) matches.push({ key: k, course: courses[k], note: `UG ${score}% — TANCET / CET Counseling` });
    });
  }

  if (!matches.length) {
    eligResults.innerHTML = "<p class='course-meta'>No matching programs found for this selection.</p>";
    return;
  }

  const mapToSelect = {
    btech_cse: "B.E. CSE", btech_aiml: "B.Tech AI & ML", btech_aids: "B.Tech AI & DS",
    btech_ece: "B.E. ECE", be_aero: "B.E. Aeronautical", mca: "MCA", mba: "MBA", diploma_polytechnic: "Diploma / Polytechnic",
  };

  eligResults.innerHTML = "";
  matches.forEach(({ key, course, note }) => {
    const card = document.createElement("div");
    card.className = "elig-card";
    card.innerHTML = `
      <span class="elig-badge">ELIGIBLE</span>
      <h4 style="font-size:13.5px;">${escapeHtml(course.name)}</h4>
      <div class="course-meta">${escapeHtml(note)}</div>
      <div class="course-meta"><strong>Duration:</strong> ${escapeHtml(course.duration)} &bull; <strong>Intake:</strong> ${escapeHtml(String(course.intake))}</div>
      <div class="course-actions">
        <button type="button" class="btn-secondary elig-ask">Ask AI</button>
        <button type="button" class="send-btn elig-apply">Apply</button>
      </div>
    `;
    card.querySelector(".elig-ask").addEventListener("click", () => {
      toolsModal.classList.add("hidden");
      sendMessage(`Tell me about ${course.name}`);
    });
    card.querySelector(".elig-apply").addEventListener("click", () => {
      toolsModal.classList.add("hidden");
      openEnquiryModal(mapToSelect[key] || "");
    });
    eligResults.appendChild(card);
  });
}

function renderCourseComparison() {
  if (!compareTableWrap || !compareCourseA || !compareCourseB) return;
  const courses = cachedCollegeInfo?.courses || {};
  const a = courses[compareCourseA.value];
  const b = courses[compareCourseB.value];
  if (!a || !b) return;

  compareTableWrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Criteria</th>
          <th>${escapeHtml(a.name)}</th>
          <th>${escapeHtml(b.name)}</th>
        </tr>
      </thead>
      <tbody>
        <tr><td><strong>Duration</strong></td><td>${escapeHtml(a.duration)}</td><td>${escapeHtml(b.duration)}</td></tr>
        <tr><td><strong>Intake</strong></td><td>${escapeHtml(String(a.intake))} seats</td><td>${escapeHtml(String(b.intake))} seats</td></tr>
        <tr><td><strong>Eligibility</strong></td><td>${escapeHtml(a.eligibility)}</td><td>${escapeHtml(b.eligibility)}</td></tr>
        <tr><td><strong>Fee Norms</strong></td><td>${escapeHtml(a.annual_fee)}</td><td>${escapeHtml(b.annual_fee)}</td></tr>
        <tr><td><strong>Highlights</strong></td><td>${escapeHtml(a.highlights)}</td><td>${escapeHtml(b.highlights)}</td></tr>
      </tbody>
    </table>
  `;
}

function updateFeeEstimator() {
  if (!estimatorSummary) return;
  const baseTuition = Number(estProgram.value) || 0;
  const waiverRate = Number(estScholarship.value) || 0;
  const hostelFee = Number(estHostel.value) || 0;
  const busFee = Number(estTransport.value) || 0;
  const discountedTuition = Math.round(baseTuition * (1 - waiverRate));
  const totalEst = discountedTuition + hostelFee + busFee;

  estimatorSummary.innerHTML = `
    <div><strong>Estimated Annual Tuition (after ${Math.round(waiverRate * 100)}% scholarship):</strong> ₹${discountedTuition.toLocaleString("en-IN")}</div>
    <div><strong>Accommodation + Bus Transport:</strong> ₹${(hostelFee + busFee).toLocaleString("en-IN")}</div>
    <div style="margin-top:6px;font-size:15px;"><strong>Indicative Annual Total:</strong> ₹${totalEst.toLocaleString("en-IN")} / year</div>
    <div class="course-meta" style="margin-top:6px;">*Indicative estimate only. Official fees follow Anna University / TNEA (Code: 2634) / DOTE norms at <a href="https://excelinstitutions.com/excel_engg/" target="_blank" rel="noopener">excelinstitutions.com/excel_engg</a>.</div>
  `;
}

function initStudentTools() {
  const courses = Object.entries(cachedCollegeInfo?.courses || {});
  if (compareCourseA && compareCourseB && courses.length >= 2) {
    const opts = courses.map(([k, c]) => `<option value="${escapeHtml(k)}">${escapeHtml(c.name)}</option>`).join("");
    compareCourseA.innerHTML = opts;
    compareCourseB.innerHTML = opts;
    compareCourseA.value = courses[0][0];
    compareCourseB.value = courses[1][0];
    renderCourseComparison();
  }
  runEligibilityCheck();
  updateFeeEstimator();
}

if (openToolsBtn && toolsModal) {
  openToolsBtn.addEventListener("click", () => {
    initStudentTools();
    toolsModal.classList.remove("hidden");
  });
  closeToolsBtn.addEventListener("click", () => toolsModal.classList.add("hidden"));
  toolsModal.addEventListener("click", (e) => {
    if (e.target === toolsModal) toolsModal.classList.add("hidden");
  });
  document.querySelectorAll(".tool-tab").forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => {
      document.querySelectorAll(".tool-tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tool-panel").forEach((p) => p.classList.add("hidden"));
      tabBtn.classList.add("active");
      document.getElementById(tabBtn.dataset.tab).classList.remove("hidden");
    });
  });
  checkEligBtn.addEventListener("click", runEligibilityCheck);
  compareCourseA.addEventListener("change", renderCourseComparison);
  compareCourseB.addEventListener("change", renderCourseComparison);
  [estProgram, estHostel, estTransport, estScholarship].forEach((el) =>
    el.addEventListener("change", updateFeeEstimator)
  );
  bookVisitBtn.addEventListener("click", () => {
    toolsModal.classList.add("hidden");
    openEnquiryModal();
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeEnquiryModal();
    if (coursesModal) coursesModal.classList.add("hidden");
    if (placementsModal) placementsModal.classList.add("hidden");
    if (toolsModal) toolsModal.classList.add("hidden");
  }
});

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
