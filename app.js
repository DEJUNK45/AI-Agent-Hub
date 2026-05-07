let metrics = [
  { title: "Kurs USD/IDR", value: "Memuat...", change: "Live API", icon: "bank", color: "blue" },
  { title: "Gempa Terbaru BMKG", value: "Memuat...", change: "Live API", icon: "truck", color: "amber" },
  { title: "Belanja Pendidikan IDN", value: "Memuat...", change: "Live API", icon: "school", color: "violet" },
  { title: "Sumber Data Online", value: "0/3", change: "Live API", icon: "chart", color: "rose" },
];

const industries = {
  banking: {
    id: "banking",
    name: "Perbankan",
    icon: "bank",
    color: "blue",
    accent: "#2563eb",
    agents: [
      { id: "cs", name: "Customer Support AI", desc: "Cek saldo, mutasi, dan info layanan", type: "Conversational AI" },
      { id: "fraud", name: "Fraud Detection", desc: "Analisis transaksi mencurigakan", type: "Analytical AI" },
      { id: "advisor", name: "Financial Advisor", desc: "Rekomendasi investasi dan kredit", type: "Decision AI" },
    ],
  },
  insurance: {
    id: "insurance",
    name: "Asuransi",
    icon: "shield",
    color: "green",
    accent: "#129064",
    agents: [
      { id: "claim", name: "Auto Claim AI", desc: "Proses dan verifikasi dokumen klaim", type: "Conversational AI" },
      { id: "risk", name: "Risk Scoring", desc: "Penilaian risiko nasabah baru", type: "Analytical AI" },
    ],
  },
  education: {
    id: "education",
    name: "Pendidikan",
    icon: "school",
    color: "violet",
    accent: "#6d5bd0",
    agents: [
      { id: "tutor", name: "AI Tutor Interaktif", desc: "Asisten belajar untuk siswa", type: "Conversational AI" },
      { id: "admin", name: "Akademik Admin", desc: "Jadwal, nilai, dan auto-grading", type: "Operational AI" },
    ],
  },
  logistics: {
    id: "logistics",
    name: "Logistik",
    icon: "truck",
    color: "amber",
    accent: "#b26b00",
    agents: [
      { id: "track", name: "Shipment Tracker", desc: "Lacak pengiriman real-time", type: "Conversational AI" },
      { id: "route", name: "Route Optimizer", desc: "Efisiensi jalur distribusi", type: "Analytical AI" },
    ],
  },
};

let usage = [
  { label: "Frankfurter Currency", value: 0, color: "#2563eb" },
  { label: "BMKG Gempabumi", value: 0, color: "#b26b00" },
  { label: "World Bank Education", value: 0, color: "#6d5bd0" },
  { label: "Local JSON Store", value: 100, color: "#129064" },
];

let systems = [
  { label: "Frankfurter API", status: "Memuat", warn: true },
  { label: "BMKG Open Data", status: "Memuat", warn: true },
  { label: "World Bank API", status: "Memuat", warn: true },
  { label: "Local JSON Store", status: "Online" },
];

let queue = [
  { module: "Backend", detail: "Mengambil data public API...", icon: "file", color: "green" },
];

const state = {
  active: "overview",
  selectedAgents: {
    banking: "cs",
    insurance: "claim",
    education: "tutor",
    logistics: "track",
  },
  messages: {},
  typingKey: "",
  query: "",
  apiStatus: "loading",
  apiError: "",
  sources: [],
  dashboardUpdatedAt: "",
  assessment: {
    text: "",
    mcq: 3,
    cloze: 2,
    essay: 1,
    error: "",
    generated: null,
  },
};

const app = document.querySelector("#app");
const sideNav = document.querySelector("#sideNav");
const mobileNav = document.querySelector("#mobileNav");
const globalSearch = document.querySelector("#globalSearch");

document.addEventListener("DOMContentLoaded", () => {
  renderNav();
  renderView();
  loadDashboardData();
});

document.addEventListener("click", (event) => {
  const routeButton = event.target.closest("[data-view]");
  if (routeButton) {
    event.preventDefault();
    setActive(routeButton.dataset.view);
    return;
  }

  const agentButton = event.target.closest("[data-agent-id]");
  if (agentButton) {
    const industryId = currentIndustryId();
    if (!industryId) return;
    state.selectedAgents[industryId] = agentButton.dataset.agentId;
    renderView();
    return;
  }

  const feedbackButton = event.target.closest("[data-feedback]");
  if (feedbackButton) {
    const key = feedbackButton.dataset.key;
    const index = Number(feedbackButton.dataset.index);
    const rating = feedbackButton.dataset.feedback;
    const message = state.messages[key]?.[index];
    if (message) {
      message.rating = message.rating === rating ? "" : rating;
      saveFeedback(key, index, message.rating);
      renderView();
    }
    return;
  }

  const generateButton = event.target.closest("[data-generate-assessment]");
  if (generateButton) {
    generateAssessment();
  }
});

document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-chat-form]");
  if (!form) return;
  event.preventDefault();
  sendChatMessage(form);
});

document.addEventListener("input", (event) => {
  const field = event.target;
  if (field === globalSearch) {
    state.query = field.value.trim().toLowerCase();
    renderView();
    return;
  }

  if (field.matches("[data-assessment-field]")) {
    const key = field.dataset.assessmentField;
    if (["mcq", "cloze", "essay"].includes(key)) {
      state.assessment[key] = Math.max(0, Number(field.value) || 0);
    } else {
      state.assessment[key] = field.value;
    }
  }
});

document.addEventListener("change", (event) => {
  const input = event.target.closest("[data-text-upload]");
  if (!input || !input.files?.[0]) return;

  const reader = new FileReader();
  reader.onload = () => {
    state.assessment.text = String(reader.result || "");
    state.assessment.error = "";
    state.assessment.generated = null;
    renderView();
  };
  reader.onerror = () => {
    state.assessment.error = "File tidak dapat dibaca.";
    renderView();
  };
  reader.readAsText(input.files[0]);
});

function setActive(route) {
  state.active = route || "overview";
  renderNav();
  renderView();
  app.focus({ preventScroll: true });
}

function renderNav() {
  const industryItems = Object.values(industries)
    .map((industry) => navButton(`industry:${industry.id}`, industry.name, industry.icon))
    .join("");

  const html = `
    <div class="nav-label">Menu</div>
    ${navButton("overview", "Dashboard", "dashboard")}
    ${navButton("kognitika", "Kognitika", "brain")}
    <div class="nav-label">Industry Modules</div>
    ${industryItems}
  `;

  sideNav.innerHTML = html;
  mobileNav.innerHTML = `
    ${navButton("overview", "Dashboard", "dashboard")}
    ${navButton("kognitika", "Kognitika", "brain")}
    ${industryItems}
  `;
}

function navButton(route, label, iconName) {
  const active = state.active === route ? " is-active" : "";
  return `
    <button class="nav-button${active}" type="button" data-view="${escapeAttr(route)}">
      ${icon(iconName)}
      <span>${escapeHTML(label)}</span>
    </button>
  `;
}

function renderView() {
  if (state.active === "kognitika") {
    app.innerHTML = renderKognitika();
    return;
  }

  if (state.active.startsWith("industry:")) {
    app.innerHTML = renderIndustry(currentIndustryId());
    scrollChatToEnd();
    return;
  }

  app.innerHTML = renderOverview();
}

function renderOverview() {
  const query = state.query;
  const filteredQueue = queue.filter((item) => matchesQuery(`${item.module} ${item.detail}`, query));
  const modules = Object.values(industries).filter((industry) => {
    const haystack = `${industry.name} ${industry.agents.map((agent) => `${agent.name} ${agent.desc}`).join(" ")}`;
    return matchesQuery(haystack, query);
  });

  return `
    <section class="view" aria-labelledby="overview-title">
      <div class="view-header">
        <div class="view-title">
          <span class="eyebrow">Enterprise AI Operations</span>
          <h1 id="overview-title">AI Agent Hub</h1>
          <p class="muted">Dashboard ini mengambil data real dari backend Node lokal dan API publik yang tidak memakai API key.</p>
        </div>
        <button class="secondary-button" type="button" data-view="kognitika">
          ${icon("brain")}
          <span>Kognitika</span>
        </button>
      </div>

      <div class="metric-grid">
        ${metrics.map(renderMetric).join("")}
      </div>

      ${renderSourcePanel()}

      <div class="module-strip">
        ${modules.map(renderModuleCard).join("") || emptyLine("Tidak ada modul yang cocok.")}
      </div>

      <div class="dashboard-grid">
        <section class="panel" aria-labelledby="usage-title">
          <div class="panel-header">
            <h2 id="usage-title">Kesehatan Sumber Data</h2>
            <span class="status-badge">${state.apiStatus === "ready" ? "Live" : "Syncing"}</span>
          </div>
          <div class="usage-list">
            ${usage.map(renderUsageRow).join("")}
          </div>
        </section>

        <section class="panel" aria-labelledby="system-title">
          <div class="panel-header">
            <h2 id="system-title">Status API & Integrasi</h2>
            <span class="status-badge">5 service</span>
          </div>
          <div class="status-list">
            ${systems.map(renderStatusItem).join("")}
          </div>
        </section>
      </div>

      <section class="panel" aria-labelledby="queue-title">
        <div class="panel-header">
          <h2 id="queue-title">Agent Live Queue</h2>
          <span class="status-badge">${filteredQueue.length} item</span>
        </div>
        <div class="queue-list">
          ${filteredQueue.map(renderQueueItem).join("") || emptyLine("Tidak ada antrean yang cocok.")}
        </div>
      </section>
    </section>
  `;
}

function renderMetric(metric) {
  return `
    <article class="metric-card ${metric.color}">
      <div class="metric-head">
        <span class="metric-icon">${icon(metric.icon)}</span>
        <span class="delta">${escapeHTML(metric.change)}</span>
      </div>
      <div>
        <div class="metric-value">${escapeHTML(metric.value)}</div>
        <p>${escapeHTML(metric.title)}</p>
      </div>
    </article>
  `;
}

function renderSourcePanel() {
  const statusText = state.apiStatus === "ready"
    ? `Terakhir sync ${formatDateTime(state.dashboardUpdatedAt)}`
    : state.apiStatus === "error"
      ? state.apiError
      : "Menghubungi backend...";

  return `
    <section class="panel" aria-labelledby="source-title">
      <div class="panel-header">
        <div>
          <h2 id="source-title">Sumber Data Real</h2>
          <p class="muted">${escapeHTML(statusText)}</p>
        </div>
        <button class="secondary-button" type="button" onclick="loadDashboardData()">
          ${icon("chart")}
          <span>Refresh</span>
        </button>
      </div>
      <div class="source-grid">
        ${state.sources.map(renderSourceItem).join("") || emptyLine("Sumber data sedang dimuat.")}
      </div>
    </section>
  `;
}

function renderSourceItem(source) {
  return `
    <a class="source-item" href="${escapeAttr(source.docs || "#")}" target="_blank" rel="noreferrer">
      <span class="status-dot${source.ok ? "" : " warn"}"></span>
      <span>
        <strong>${escapeHTML(source.name)}</strong>
        <span>${escapeHTML(source.detail || (source.ok ? "Online" : "Offline"))}</span>
      </span>
    </a>
  `;
}

function renderModuleCard(industry) {
  return `
    <button class="module-card" type="button" data-view="industry:${escapeAttr(industry.id)}">
      <span class="module-icon ${industry.color}">${icon(industry.icon)}</span>
      <span>
        <strong>${escapeHTML(industry.name)}</strong>
        <span>${industry.agents.length} agent aktif</span>
      </span>
    </button>
  `;
}

function renderUsageRow(item) {
  return `
    <div class="usage-row">
      <div class="usage-label">
        <span>${escapeHTML(item.label)}</span>
        <span>${item.value}%</span>
      </div>
      <div class="bar" aria-hidden="true">
        <span style="width:${item.value}%; background:${escapeAttr(item.color)}"></span>
      </div>
    </div>
  `;
}

function renderStatusItem(item) {
  return `
    <div class="status-item">
      <span>${escapeHTML(item.label)}</span>
      <span class="system-pill">
        <span class="status-dot${item.warn ? " warn" : ""}"></span>
        <span>${escapeHTML(item.status)}</span>
      </span>
    </div>
  `;
}

function renderQueueItem(item) {
  return `
    <div class="queue-item">
      <span style="display:flex; align-items:center; gap:.75rem; min-width:0;">
        <span class="table-icon ${item.color}">${icon(item.icon)}</span>
        <span style="min-width:0;">
          <strong>${escapeHTML(item.module)}</strong>
          <span class="muted" style="display:block; overflow-wrap:anywhere;">${escapeHTML(item.detail)}</span>
        </span>
      </span>
      <span class="status-badge">Ready</span>
    </div>
  `;
}

function renderIndustry(industryId) {
  const industry = industries[industryId] || industries.banking;
  const selectedAgentId = state.selectedAgents[industry.id] || industry.agents[0].id;
  const selectedAgent = industry.agents.find((agent) => agent.id === selectedAgentId) || industry.agents[0];
  const key = messageKey(industry.id, selectedAgent.id);
  ensureMessages(industry, selectedAgent);
  const query = state.query;
  const filteredAgents = industry.agents.filter((agent) => matchesQuery(`${agent.name} ${agent.desc} ${agent.type}`, query));

  return `
    <section class="view" aria-labelledby="industry-title">
      <div class="view-header">
        <div class="view-title">
          <span class="eyebrow">Industry Module</span>
          <h1 id="industry-title">Modul ${escapeHTML(industry.name)}</h1>
          <p class="muted">${escapeHTML(selectedAgent.name)} membaca konteks dari backend Node dan sumber data publik yang tersedia.</p>
        </div>
        <button class="secondary-button" type="button" data-view="overview">
          ${icon("dashboard")}
          <span>Dashboard</span>
        </button>
      </div>

      <div class="workspace-grid">
        <aside class="agent-rail" aria-label="Daftar agent">
          <div class="industry-head">
            <span class="module-icon ${industry.color}">${icon(industry.icon)}</span>
            <div>
              <h2>${escapeHTML(industry.name)}</h2>
              <p class="muted">${industry.agents.length} agent</p>
            </div>
          </div>

          <div class="agent-list">
            ${filteredAgents.map((agent) => renderAgentRow(agent, selectedAgent, industry)).join("") || emptyLine("Tidak ada agent yang cocok.")}
          </div>

          <div class="insight-grid">
            <div class="insight-row"><span>Akurasi Resolusi</span><strong>98.2%</strong></div>
            <div class="insight-row"><span>Rata-rata Respon</span><strong>1.2 detik</strong></div>
            <div class="insight-row"><span>Tugas Otomatis</span><strong>14,203</strong></div>
          </div>
        </aside>

        <section class="chat-panel" aria-labelledby="chat-title">
          <div class="chat-header">
            <span class="chat-avatar ${industry.color}">${icon("bot")}</span>
            <div style="min-width:0;">
              <h2 id="chat-title">${escapeHTML(selectedAgent.name)}</h2>
              <span class="status-badge">Online & terhubung API</span>
            </div>
          </div>

          <div class="message-list" id="messageList">
            ${state.messages[key].map((message, index) => renderMessage(message, index, key, industry.color)).join("")}
            ${state.typingKey === key ? renderTyping(industry.color) : ""}
          </div>

          <form class="chat-form" data-chat-form>
            <input name="message" type="text" autocomplete="off" placeholder="Beri instruksi ke ${escapeAttr(selectedAgent.name)}" />
            <button class="primary-button" type="submit" title="Kirim" aria-label="Kirim pesan">
              ${icon("send")}
              <span>Kirim</span>
            </button>
          </form>
        </section>
      </div>
    </section>
  `;
}

function renderAgentRow(agent, selectedAgent, industry) {
  const active = agent.id === selectedAgent.id ? " is-active" : "";
  return `
    <button class="agent-row${active}" style="--accent:${escapeAttr(industry.accent)}" type="button" data-agent-id="${escapeAttr(agent.id)}">
      <span>
        <strong>${escapeHTML(agent.name)}</strong>
        <span>${escapeHTML(agent.desc)}</span>
      </span>
      <span class="agent-type">${escapeHTML(agent.type)}</span>
    </button>
  `;
}

function renderMessage(message, index, key, industryColor) {
  const roleIcon = message.role === "user" ? "user" : "bot";
  const roleColor = message.role === "user" ? "" : industryColor;
  const ratingUp = message.rating === "up" ? " is-selected" : "";
  const ratingDown = message.rating === "down" ? " is-selected" : "";

  return `
    <div class="message ${escapeAttr(message.role)}">
      <span class="chat-avatar ${roleColor}">${icon(roleIcon)}</span>
      <div>
        <div class="bubble">${formatBold(message.text)}</div>
        <div class="feedback-row">
          <button class="icon-button${ratingUp}" type="button" title="Respons baik" aria-label="Respons baik" data-key="${escapeAttr(key)}" data-index="${index}" data-feedback="up">
            ${icon("thumbs-up")}
          </button>
          <button class="icon-button${ratingDown}" type="button" title="Respons kurang baik" aria-label="Respons kurang baik" data-key="${escapeAttr(key)}" data-index="${index}" data-feedback="down">
            ${icon("thumbs-down")}
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderTyping(industryColor) {
  return `
    <div class="message">
      <span class="chat-avatar ${industryColor}">${icon("bot")}</span>
      <div class="bubble muted">Memproses permintaan...</div>
    </div>
  `;
}

function renderKognitika() {
  const data = state.assessment;
  return `
    <section class="view" aria-labelledby="kognitika-title">
      <div class="view-header">
        <div class="view-title">
          <span class="eyebrow">AI Assessment Engine</span>
          <h1 id="kognitika-title">Kognitika</h1>
          <p class="muted">Draft instrumen evaluasi dibuat dari teks referensi secara lokal.</p>
        </div>
        <button class="secondary-button" type="button" data-view="overview">
          ${icon("dashboard")}
          <span>Dashboard</span>
        </button>
      </div>

      <div class="assessment-grid">
        <section class="assessment-panel" aria-labelledby="reference-title">
          <div class="panel-header">
            <h2 id="reference-title">Teks Referensi</h2>
            <label class="upload-button" title="Unggah TXT">
              ${icon("upload")}
              <span>Unggah TXT</span>
              <input type="file" accept=".txt,text/plain" data-text-upload />
            </label>
          </div>

          <div class="form-stack">
            <div class="field">
              <label for="referenceText">Materi</label>
              <textarea id="referenceText" data-assessment-field="text" placeholder="Abstrak, modul, landasan teori, atau materi pelatihan">${escapeHTML(data.text)}</textarea>
            </div>

            <div class="field-row">
              ${numberField("mcq", "Pilihan Ganda", data.mcq, 0, 10)}
              ${numberField("cloze", "Kalimat Rumpang", data.cloze, 0, 10)}
              ${numberField("essay", "Esai Analitis", data.essay, 0, 5)}
            </div>

            <div class="error-box ${data.error ? "is-visible" : ""}">${escapeHTML(data.error)}</div>

            <button class="primary-button" type="button" data-generate-assessment>
              ${icon("brain")}
              <span>Buat Draft Instrumen</span>
            </button>
          </div>
        </section>

        <section class="assessment-panel" aria-labelledby="draft-title">
          <div class="panel-header">
            <h2 id="draft-title">Draft Evaluasi</h2>
            <span class="status-badge">${data.generated ? countGenerated(data.generated) : 0} soal</span>
          </div>
          ${data.generated ? renderGeneratedQuestions(data.generated) : `<div class="empty-state">${icon("file")}<span>Draft akan tampil di sini.</span></div>`}
        </section>
      </div>
    </section>
  `;
}

function numberField(key, label, value, min, max) {
  return `
    <div class="field">
      <label for="${escapeAttr(key)}">${escapeHTML(label)}</label>
      <input id="${escapeAttr(key)}" data-assessment-field="${escapeAttr(key)}" type="number" min="${min}" max="${max}" value="${value}" />
    </div>
  `;
}

function renderGeneratedQuestions(generated) {
  return `
    <div class="question-list">
      ${generated.mcq.map((item, index) => `
        <article class="question-card">
          <h3>${icon("check")} Pilihan Ganda ${index + 1}</h3>
          <p>${escapeHTML(item.question)}</p>
          <ol>${item.options.map((option) => `<li>${escapeHTML(option)}</li>`).join("")}</ol>
          <p class="muted">Kunci: ${escapeHTML(item.answer)}</p>
        </article>
      `).join("")}

      ${generated.cloze.map((item, index) => `
        <article class="question-card">
          <h3>${icon("file")} Kalimat Rumpang ${index + 1}</h3>
          <p>${escapeHTML(item.prompt)}</p>
          <p class="muted">Kunci: ${escapeHTML(item.answer)}</p>
        </article>
      `).join("")}

      ${generated.essay.map((item, index) => `
        <article class="question-card">
          <h3>${icon("brain")} Esai ${index + 1}</h3>
          <p>${escapeHTML(item.question)}</p>
          <p class="muted">Rubrik: ${escapeHTML(item.rubric)}</p>
        </article>
      `).join("")}
    </div>
  `;
}

async function loadDashboardData(showLoading = true) {
  if (showLoading) {
    state.apiStatus = "loading";
    state.apiError = "";
    if (state.active === "overview") renderView();
  }

  try {
    const response = await fetch("/api/dashboard", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    metrics = Array.isArray(data.metrics) ? data.metrics : metrics;
    usage = Array.isArray(data.usage) ? data.usage : usage;
    systems = Array.isArray(data.systems) ? data.systems : systems;
    queue = Array.isArray(data.queue) ? data.queue : queue;
    state.sources = Array.isArray(data.sources) ? data.sources : [];
    state.dashboardUpdatedAt = data.updatedAt || new Date().toISOString();
    state.apiStatus = "ready";
    state.apiError = "";
  } catch (error) {
    state.apiStatus = "error";
    state.apiError = `Backend/API belum tersedia: ${error.message}`;
  }

  renderView();
}

async function saveFeedback(key, index, rating) {
  try {
    await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, index, rating }),
    });
  } catch {
    // Feedback tetap tersimpan di memori UI walau backend tidak aktif.
  }
}

function generateAssessment() {
  const text = state.assessment.text.trim();
  if (text.length < 80) {
    state.assessment.error = "Teks referensi minimal 80 karakter.";
    state.assessment.generated = null;
    renderView();
    return;
  }

  const sentences = getSentences(text);
  const keywords = getKeywords(text);
  if (keywords.length < 4 || sentences.length < 2) {
    state.assessment.error = "Teks belum cukup kaya untuk dibuatkan draft soal.";
    state.assessment.generated = null;
    renderView();
    return;
  }

  state.assessment.error = "";
  state.assessment.generated = {
    mcq: makeMcq(sentences, keywords, state.assessment.mcq),
    cloze: makeCloze(sentences, keywords, state.assessment.cloze),
    essay: makeEssay(keywords, state.assessment.essay),
  };
  renderView();
}

function makeMcq(sentences, keywords, count) {
  return Array.from({ length: count }, (_, index) => {
    const answer = keywords[index % keywords.length];
    const sentence = findSentence(sentences, answer) || sentences[index % sentences.length];
    const distractors = keywords.filter((keyword) => keyword !== answer).slice(index + 1, index + 4);
    const options = shuffle([answer, ...distractors, "validasi", "integrasi"]).slice(0, 4);
    return {
      question: `Konsep apa yang paling tepat untuk konteks berikut: "${trimSentence(sentence)}"?`,
      options,
      answer,
    };
  });
}

function makeCloze(sentences, keywords, count) {
  return Array.from({ length: count }, (_, index) => {
    const answer = keywords[(index + 2) % keywords.length];
    const sentence = findSentence(sentences, answer) || sentences[(index + 1) % sentences.length];
    const prompt = sentence.replace(new RegExp(`\\b${escapeRegExp(answer)}\\b`, "i"), "________");
    return { prompt: trimSentence(prompt), answer };
  });
}

function makeEssay(keywords, count) {
  return Array.from({ length: count }, (_, index) => {
    const first = keywords[index % keywords.length];
    const second = keywords[(index + 3) % keywords.length] || "implementasi";
    return {
      question: `Analisis hubungan antara ${first} dan ${second} berdasarkan teks referensi.`,
      rubric: `Menjelaskan definisi, relasi sebab-akibat, bukti dari teks, dan implikasi penerapan.`,
    };
  });
}

async function sendChatMessage(form) {
  const input = form.elements.message;
  const text = input.value.trim();
  if (!text) return;

  const industry = industries[currentIndustryId()] || industries.banking;
  const agent = currentAgent(industry);
  const key = messageKey(industry.id, agent.id);
  ensureMessages(industry, agent);

  state.messages[key].push({ role: "user", text });
  input.value = "";
  state.typingKey = key;
  renderView();

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        industryId: industry.id,
        agentId: agent.id,
        text,
      }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    state.messages[key].push({ role: "ai", text: data.reply || "Backend tidak mengirim respons." });
    loadDashboardData(false);
  } catch (error) {
    state.messages[key].push({
      role: "ai",
      text: `Backend belum bisa dihubungi. Fallback lokal: ${agentResponse(agent, text)}`,
    });
  } finally {
    if (state.typingKey === key) state.typingKey = "";
    if (state.active === `industry:${industry.id}` && state.selectedAgents[industry.id] === agent.id) {
      renderView();
    }
  }
}

function agentResponse(agent, text) {
  const lower = text.toLowerCase();

  if (agent.id === "cs") {
    if (lower.includes("saldo") || lower.includes("mutasi")) return "Data saldo dan mutasi real membutuhkan koneksi Core Banking internal. Backend publik tidak boleh membuat atau menebak data nasabah.";
    return "Customer Support AI siap dipasang ke API customer service internal. Untuk starter publik, gunakan endpoint kurs sebagai data finansial non-sensitif.";
  }

  if (agent.id === "fraud") {
    if (lower.includes("cek") || lower.includes("anomali")) return "Fraud Detection real membutuhkan stream transaksi internal dan model scoring. Starter publik hanya menyiapkan pola endpoint dan logging.";
    return "Monitoring fraud belum terhubung ke data transaksi internal.";
  }

  if (agent.id === "advisor") {
    return "Financial Advisor real membutuhkan profil risiko nasabah dan katalog produk internal. Starter ini hanya memakai data kurs publik.";
  }

  if (agent.id === "claim") {
    if (lower.includes("dokumen") || lower.includes("ktp")) return "Verifikasi dokumen real membutuhkan Claim Management API dan OCR service internal.";
    return "Auto Claim AI belum memiliki akses ke polis atau dokumen klaim real.";
  }

  if (agent.id === "risk") {
    return "Risk Scoring membaca riwayat polis, usia, nominal pertanggungan, dan pola klaim. Skor awal berada di kategori terkendali.";
  }

  if (agent.id === "tutor") {
    if (lower.includes("materi") || lower.includes("kuis")) return "Pembuatan kuis real dapat memakai konten LMS internal atau engine AI. Starter ini hanya membuat draft lokal dari teks yang Anda masukkan.";
    return "AI Tutor siap membuat latihan, ringkasan konsep, dan variasi penjelasan untuk siswa.";
  }

  if (agent.id === "admin") {
    return "Akademik Admin membutuhkan integrasi LMS/SIA untuk jadwal dan nilai real.";
  }

  if (agent.id === "track") {
    if (lower.includes("resi") || lower.includes("paket")) return "Status resi real membutuhkan API TMS/ekspedisi internal. Starter publik memakai data BMKG sebagai sinyal risiko wilayah.";
    return "Shipment Tracker belum terhubung ke API pengiriman internal.";
  }

  if (agent.id === "route") {
    return "Route Optimizer real membutuhkan data order, kendaraan, titik antar, dan peta/routing API.";
  }

  return "Permintaan diterima dan masuk antrean analisis agent.";
}

function ensureMessages(industry, agent) {
  const key = messageKey(industry.id, agent.id);
  if (state.messages[key]) return;
  state.messages[key] = [
    {
      role: "ai",
      text: `Halo! Saya adalah **${agent.name}**. Sistem saya telah terhubung dengan workspace ${industry.name}.`,
    },
  ];
}

function currentIndustryId() {
  return state.active.startsWith("industry:") ? state.active.split(":")[1] : "";
}

function currentAgent(industry) {
  const selectedAgentId = state.selectedAgents[industry.id] || industry.agents[0].id;
  return industry.agents.find((agent) => agent.id === selectedAgentId) || industry.agents[0];
}

function messageKey(industryId, agentId) {
  return `${industryId}:${agentId}`;
}

function scrollChatToEnd() {
  const list = document.querySelector("#messageList");
  if (list) list.scrollTop = list.scrollHeight;
}

function countGenerated(generated) {
  return generated.mcq.length + generated.cloze.length + generated.essay.length;
}

function getSentences(text) {
  return (text.match(/[^.!?]+[.!?]?/g) || [])
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 30);
}

function getKeywords(text) {
  const stopwords = new Set([
    "yang", "dan", "atau", "untuk", "dengan", "dalam", "pada", "dari", "ini", "itu",
    "adalah", "sebagai", "oleh", "akan", "dapat", "karena", "terhadap", "secara",
    "serta", "lebih", "antara", "bagi", "agar", "telah", "tidak", "saat", "para",
    "the", "and", "for", "with", "from", "this", "that", "are", "can",
  ]);
  const counts = new Map();
  const words = text.toLowerCase().match(/[a-z0-9]{5,}/g) || [];
  words.forEach((word) => {
    if (!stopwords.has(word)) counts.set(word, (counts.get(word) || 0) + 1);
  });
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word)
    .slice(0, 18);
}

function findSentence(sentences, keyword) {
  return sentences.find((sentence) => sentence.toLowerCase().includes(keyword));
}

function trimSentence(sentence) {
  const clean = sentence.replace(/\s+/g, " ").trim();
  return clean.length > 180 ? `${clean.slice(0, 177)}...` : clean;
}

function shuffle(items) {
  return [...new Set(items)].sort((a, b) => a.localeCompare(b)).sort(() => Math.random() - 0.5);
}

function matchesQuery(value, query) {
  return !query || value.toLowerCase().includes(query);
}

function emptyLine(text) {
  return `<p class="muted">${escapeHTML(text)}</p>`;
}

function icon(name) {
  return `<svg aria-hidden="true"><use href="#icon-${escapeAttr(name)}"></use></svg>`;
}

function formatBold(value) {
  return escapeHTML(value).replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function escapeHTML(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeAttr(value) {
  return escapeHTML(value);
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
