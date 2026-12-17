if (localStorage.getItem("college_chat_theme") === "dark") {
  document.body.classList.add("dark");
}

let latestEnquiries = [];

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function loadAnalytics() {
  const res = await fetch("/api/analytics");
  const data = await res.json();
  const s = data.summary || {};
  const m = data.model_metrics || {};

  document.getElementById("modelMetaLine").textContent =
    `${m.algorithm || "TF-IDF + LogisticRegression"} • ${m.total_intents || 0} intents • ${m.total_patterns || 0} training patterns`;

  document.getElementById("kpiTotalChats").textContent = s.total_chats ?? 0;
  document.getElementById("kpiAccuracy").textContent =
    m.cv_accuracy != null ? `${m.cv_accuracy}% / ${m.macro_f1}%` : "--";
  document.getElementById("kpiAvgConf").textContent = `${s.avg_confidence ?? 0}%`;
  document.getElementById("kpiSatisfaction").textContent =
    s.satisfaction_rate != null ? `${s.satisfaction_rate}% (${s.likes}👍/${s.dislikes}👎)` : "No ratings";
  document.getElementById("kpiEnquiries").textContent = s.total_enquiries ?? 0;

  // Intent distribution bars
  const chart = document.getElementById("intentChart");
  const dist = data.intent_distribution || [];
  if (!dist.length) {
    chart.innerHTML = "<p style='color:var(--text-muted);font-size:13px;'>Start chatting to see intent analytics.</p>";
  } else {
    const maxCount = Math.max(...dist.map((d) => d.count), 1);
    chart.innerHTML = dist
      .map(
        (d) => `
      <div class="bar-row">
        <span title="${escapeHtml(d.predicted_intent)}">${escapeHtml(d.predicted_intent)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(d.count / maxCount) * 100}%"></div></div>
        <span>${d.count}</span>
      </div>`
      )
      .join("");
  }

  // Unanswered queries
  const unansweredBody = document.getElementById("unansweredBody");
  const unanswered = data.unanswered_queries || [];
  unansweredBody.innerHTML = unanswered.length
    ? unanswered
        .map(
          (q) => `<tr>
            <td>${escapeHtml(q.user_message)}</td>
            <td>${Math.round(q.confidence * 100)}%</td>
            <td>${escapeHtml(q.created_at)}</td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="3" style="color:var(--text-muted);">No fallback queries logged.</td></tr>`;

  // Enquiries table
  const enquiriesBody = document.getElementById("enquiriesBody");
  const enquiries = data.enquiries || [];
  latestEnquiries = enquiries;
  enquiriesBody.innerHTML = enquiries.length
    ? enquiries
        .map(
          (e) => `<tr>
            <td>${escapeHtml(e.full_name)}</td>
            <td>${escapeHtml(e.email)}</td>
            <td>${escapeHtml(e.phone)}</td>
            <td>${escapeHtml(e.course)}</td>
            <td>${escapeHtml(e.message || "-")}</td>
            <td>
              <select data-id="${e.id}" class="status-select">
                ${["New", "Contacted", "Admitted", "Closed"]
                  .map((st) => `<option value="${st}" ${e.status === st ? "selected" : ""}>${st}</option>`)
                  .join("")}
              </select>
            </td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="6" style="color:var(--text-muted);">No admission enquiries submitted yet.</td></tr>`;

  document.querySelectorAll(".status-select").forEach((sel) => {
    sel.addEventListener("change", async () => {
      await fetch("/api/enquiry/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enquiry_id: Number(sel.dataset.id), status: sel.value }),
      });
    });
  });

  // Recent chats
  const recentBody = document.getElementById("recentChatsBody");
  const chats = data.recent_chats || [];
  recentBody.innerHTML = chats.length
    ? chats
        .map((c) => {
          const fb = c.feedback === 1 ? "👍" : c.feedback === -1 ? "👎" : "—";
          return `<tr>
            <td>${escapeHtml(c.user_message)}</td>
            <td><span class="intent-badge">${escapeHtml(c.predicted_intent)}</span></td>
            <td>${Math.round(c.confidence * 100)}%</td>
            <td>${fb}</td>
            <td>${escapeHtml(c.created_at)}</td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="5" style="color:var(--text-muted);">No chat messages yet.</td></tr>`;
}

document.getElementById("refreshBtn").addEventListener("click", loadAnalytics);

document.getElementById("adminThemeBtn").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem("college_chat_theme", document.body.classList.contains("dark") ? "dark" : "light");
});

document.getElementById("exportCsvBtn").addEventListener("click", () => {
  const headers = ["ID", "Full Name", "Email", "Phone", "Course", "Message", "Status", "Created At"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [
    headers.join(","),
    ...latestEnquiries.map((e) =>
      [e.id, e.full_name, e.email, e.phone, e.course, e.message, e.status, e.created_at].map(esc).join(",")
    ),
  ];
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "admission-enquiries.csv";
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("retrainBtn").addEventListener("click", async () => {
  const btn = document.getElementById("retrainBtn");
  btn.textContent = "Retraining...";
  btn.disabled = true;
  try {
    const res = await fetch("/api/retrain", { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      alert(`Model retrained! CV Accuracy: ${data.model_metrics.cv_accuracy}%`);
      await loadAnalytics();
    }
  } finally {
    btn.textContent = "Retrain NLP Model";
    btn.disabled = false;
  }
});

loadAnalytics();
