const DEFAULT_AUTH_URL = "https://87dg9gqhx3.execute-api.us-east-1.amazonaws.com/auth";
const DEFAULT_GATEKEEPER_URL = "http://a1c6ff06614d644eca19a9bb6d4cebbc-48fc6bd584af2188.elb.us-east-1.amazonaws.com";

const state = {
  mode: "login",
  token: localStorage.getItem("hackaton.token") || "",
  uploadId: localStorage.getItem("hackaton.uploadId") || "",
  timer: null,
};

const $ = (id) => document.getElementById(id);

function init() {
  $("authUrl").value = localStorage.getItem("hackaton.authUrl") || DEFAULT_AUTH_URL;
  $("gatekeeperUrl").value = localStorage.getItem("hackaton.gatekeeperUrl") || DEFAULT_GATEKEEPER_URL;
  $("lookupUploadId").value = state.uploadId;
  updateAuthState();
  showAuthenticatedView(Boolean(state.token));
  bindEvents();
}

function bindEvents() {
  $("configBtn").addEventListener("click", openConfig);
  $("configBtnApp").addEventListener("click", openConfig);
  $("saveConfigBtn").addEventListener("click", (event) => {
    event.preventDefault();
    saveConfig();
  });
  $("loginTab").addEventListener("click", () => setMode("login"));
  $("signupTab").addEventListener("click", () => setMode("signup"));
  $("authBtn").addEventListener("click", authenticate);
  $("logoutBtn").addEventListener("click", logout);
  $("fileInput").addEventListener("change", updateFileMeta);
  $("uploadBtn").addEventListener("click", uploadFile);
  $("lookupBtn").addEventListener("click", () => lookupReport($("lookupUploadId").value));
  $("refreshBtn").addEventListener("click", () => lookupReport($("lookupUploadId").value || state.uploadId));
}

function setMode(mode) {
  state.mode = mode;
  $("loginTab").classList.toggle("active", mode === "login");
  $("signupTab").classList.toggle("active", mode === "signup");
  $("signupFields").classList.toggle("hidden", mode !== "signup");
  $("authTitle").textContent = mode === "signup" ? "Criar conta" : "Entrar";
  $("authBtn").textContent = mode === "signup" ? "Criar usuario" : "Entrar";
}

function openConfig() {
  $("configDialog").showModal();
}

function saveConfig() {
  localStorage.setItem("hackaton.authUrl", $("authUrl").value.trim());
  localStorage.setItem("hackaton.gatekeeperUrl", normalizeBaseUrl($("gatekeeperUrl").value));
  $("configDialog").close();
  toast("Configuração salva.");
}

async function authenticate() {
  const payload = {
    action: state.mode === "signup" ? "signup" : "login",
    cpf: $("cpf").value.trim(),
    password: $("password").value,
  };

  if (state.mode === "signup") {
    payload.name = $("name").value.trim();
    payload.email = $("email").value.trim();
  }

  const response = await request($("authUrl").value.trim(), {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: JSON.stringify(payload),
  });

  if (state.mode === "signup") {
    toast("Usuário criado. Fazendo login...");
    setMode("login");
    return authenticate();
  }

  state.token = response.access_token || "";
  localStorage.setItem("hackaton.token", state.token);
  updateAuthState();
  showAuthenticatedView(true);
  toast("Token gerado com sucesso.");
}

function updateAuthState() {
  $("authState").textContent = state.token ? "Sessão ativa." : "Sessão não iniciada.";
}

function showAuthenticatedView(isAuthenticated) {
  $("authView").classList.toggle("hidden", isAuthenticated);
  $("appView").classList.toggle("hidden", !isAuthenticated);
}

function logout() {
  state.token = "";
  localStorage.removeItem("hackaton.token");
  clearInterval(state.timer);
  updateAuthState();
  showAuthenticatedView(false);
}

function updateFileMeta() {
  const file = $("fileInput").files[0];
  if (!file) {
    $("fileName").textContent = "Selecionar arquivo";
    $("fileMeta").textContent = "Até 10 MB";
    return;
  }
  $("fileName").textContent = file.name;
  $("fileMeta").textContent = `${file.type || "tipo desconhecido"} · ${formatBytes(file.size)}`;
}

async function uploadFile() {
  const file = $("fileInput").files[0];
  if (!file) {
    toast("Selecione um arquivo primeiro.");
    return;
  }

  setPipelineStatus("Gerando presign");
  setUploadBadge("Presign");

  const gatekeeperUrl = normalizeBaseUrl($("gatekeeperUrl").value);
  const presign = await request(`${gatekeeperUrl}/uploads/presign`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      fileName: sanitizeFileName(file.name),
      contentType: file.type || inferContentType(file.name),
      folder: "uploads",
      fileSizeBytes: file.size,
    }),
  });

  setPipelineStatus("Enviando arquivo");
  setUploadBadge("Upload");

  const uploadResponse = await fetch(presign.url, {
    method: "PUT",
    headers: presign.headers || { "Content-Type": file.type || inferContentType(file.name) },
    body: file,
  });
  if (!uploadResponse.ok) {
    throw new Error(`Upload S3 falhou com HTTP ${uploadResponse.status}`);
  }

  state.uploadId = presign.uploadId;
  localStorage.setItem("hackaton.uploadId", state.uploadId);
  $("lookupUploadId").value = state.uploadId;
  setStepState("RECEBIDO");
  setPipelineStatus("Processando");
  setUploadBadge("Enviado");
  toast("Arquivo enviado. Acompanhando processamento.");
  startPolling();
}

function startPolling() {
  clearInterval(state.timer);
  lookupReport(state.uploadId);
  state.timer = setInterval(() => lookupReport(state.uploadId, true), 8000);
}

async function lookupReport(uploadId, silent = false) {
  const id = (uploadId || "").trim();
  if (!id) {
    if (!silent) toast("Informe um uploadId.");
    return;
  }

  const gatekeeperUrl = normalizeBaseUrl($("gatekeeperUrl").value);
  const result = await request(`${gatekeeperUrl}/uploads/reports/${encodeURIComponent(id)}`, {
    headers: authHeaders(),
  });

  setStepState(result.status);
  $("reportSubtitle").textContent = `Status: ${result.status}`;

  const report = result.report || {};
  setLink("markdownLink", report.markdownUrl);
  setLink("jsonLink", report.jsonUrl);

  if (report.available) {
    clearInterval(state.timer);
    setPipelineStatus("Relatório pronto");
    await loadMarkdown(id);
  } else if (!silent) {
    toast("Relatório ainda não disponível.");
  }
}

async function loadMarkdown(uploadId) {
  const gatekeeperUrl = normalizeBaseUrl($("gatekeeperUrl").value);
  const response = await fetch(`${gatekeeperUrl}/uploads/reports/${encodeURIComponent(uploadId)}/markdown`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    toast("Relatório pronto, mas o Markdown ainda não pôde ser carregado no navegador.");
    return;
  }
  const markdown = await response.text();
  $("reportPreview").innerHTML = renderMarkdown(markdown);
}

async function request(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { message: text };
  }
  if (!response.ok) {
    throw new Error(body.message || body.error || `HTTP ${response.status}`);
  }
  return body;
}

function authHeaders(extra = {}) {
  return state.token ? { ...extra, Authorization: `Bearer ${state.token}` } : extra;
}

function setStepState(status) {
  $("stepReceived").classList.toggle("done", status !== "NAO_ENCONTRADO");
  $("stepAnalyzed").classList.toggle("done", ["ANALISE_CONCLUIDA", "RELATORIO_GERADO"].includes(status));
  $("stepReported").classList.toggle("done", status === "RELATORIO_GERADO");
}

function setPipelineStatus(value) {
  $("pipelineStatus").textContent = value;
}

function setUploadBadge(value) {
  $("uploadBadge").textContent = value;
}

function setLink(id, url) {
  const element = $(id);
  if (!url) {
    element.href = "#";
    element.classList.add("disabled");
    return;
  }
  element.href = url;
  element.classList.remove("disabled");
}

function normalizeBaseUrl(url) {
  return (url || DEFAULT_GATEKEEPER_URL).trim().replace(/\/+$/, "");
}

function sanitizeFileName(name) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "_").replace(/[^\w.-]/g, "_");
}

function inferContentType(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  return "application/octet-stream";
}

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
}

function renderMarkdown(markdown) {
  const escaped = escapeHtml(markdown);
  return escaped
    .replace(/^# (.*)$/gm, "<h1>$1</h1>")
    .replace(/^## (.*)$/gm, "<h2>$1</h2>")
    .replace(/^### (.*)$/gm, "<h3>$1</h3>")
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\n\n/g, "</p><p>")
    .replace(/^/, "<p>")
    .replace(/$/, "</p>");
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[char]);
}

function toast(message) {
  const element = $("toast");
  element.textContent = message;
  element.classList.remove("hidden");
  setTimeout(() => element.classList.add("hidden"), 3600);
}

window.addEventListener("error", (event) => toast(event.message));
window.addEventListener("unhandledrejection", (event) => toast(event.reason?.message || "Falha inesperada."));
init();
