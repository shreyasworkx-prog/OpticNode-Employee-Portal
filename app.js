// OpticNodeOS Employee Portal - Application Controller

(function () {
  let currentUser = null;
  let allLeads = [];
  let allEmployees = [];
  let allLogs = [];

  const PACKAGE_PRICES = {
    Starter: 15000,
    Growth: 30000,
    Business: 55000,
    Enterprise: 95000,
    Custom: 40000
  };

  const VIEW_META = {
    dashboard: { title: "Dashboard", sub: "Real-time overview of OpticNodeOS leads & agency pipeline" },
    entries: { title: "Client Entries", sub: "Form submissions from opticnodeos website & manual leads" },
    agents: { title: "AI Agents", sub: "Voice receptionist deployment & live call monitoring" },
    access: { title: "Access Control", sub: "Create & manage employee login credentials" },
    settings: { title: "Cloud Sync", sub: "Connect Supabase database & your public OpticNodeOS site" }
  };

  function showToast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => t.classList.add("hidden"), 3000);
  }

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (m) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  function formatINR(num) {
    return "₹" + Number(num || 0).toLocaleString("en-IN");
  }

  function formatDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) +
      " • " + d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  }

  function updateSyncBadge() {
    const badge = document.getElementById("syncStatusBadge");
    const text = document.getElementById("syncStatusText");
    if (OpticDB.isCloudMode()) {
      badge.classList.add("cloud");
      text.textContent = "Cloud Sync: Live";
    } else {
      badge.classList.remove("cloud");
      text.textContent = "Local Mode (Click to Sync)";
    }
  }

  // ---- NAVIGATION ----
  function switchView(viewName) {
    if (viewName === "access" && currentUser.role !== "Admin") {
      showToast("Admin access required.");
      return;
    }

    document.querySelectorAll(".view-section").forEach((s) => s.classList.add("hidden"));
    const target = document.getElementById("view-" + viewName);
    if (target) target.classList.remove("hidden");

    document.querySelectorAll(".nav-item, .mobile-nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });

    const meta = VIEW_META[viewName] || VIEW_META.dashboard;
    document.getElementById("pageTitle").textContent = meta.title;
    document.getElementById("pageSubtitle").textContent = meta.sub;
  }

  // ---- RENDER DASHBOARD ----
  function renderDashboard() {
    const total = allLeads.length;
    const newCount = allLeads.filter((l) => l.status === "New").length;
    const wonCount = allLeads.filter((l) => l.status === "Closed Won").length;
    const pipeline = allLeads
      .filter((l) => l.status !== "Lost")
      .reduce((acc, l) => acc + Number(l.estimated_value || 0), 0);
    const conv = total ? Math.round((wonCount / total) * 100) : 0;

    document.getElementById("kpiTotalLeads").textContent = total;
    document.getElementById("kpiNewLeads").textContent = newCount;
    document.getElementById("kpiPipeline").textContent = formatINR(pipeline);
    document.getElementById("kpiConversion").textContent = conv + "%";
    document.getElementById("navLeadsBadge").textContent = total;

    // Recent Leads
    const recentEl = document.getElementById("recentLeadsContainer");
    if (!allLeads.length) {
      recentEl.innerHTML = `<p style="color: var(--text-secondary); font-size: 14px; padding: 12px 0;">No client entries yet. Connect your OpticNodeOS website or click "+ Add Entry" in Client Entries.</p>`;
    } else {
      recentEl.innerHTML = allLeads.slice(0, 5).map((l) => `
        <div class="activity-item" style="justify-content: space-between; align-items: center;">
          <div>
            <strong style="font-size: 14px;">${escapeHtml(l.client_name)}</strong>
            <span style="color: var(--text-secondary); font-size: 12.5px;"> • ${escapeHtml(l.business_name || l.package_selected)}</span>
            <div class="activity-time">${formatDate(l.created_at)}</div>
          </div>
          <span class="pill pill-purple">${escapeHtml(l.status)}</span>
        </div>
      `).join("");
    }

    // Package Demand
    const pkgs = ["Starter", "Growth", "Business", "Enterprise", "Custom"];
    const pkgEl = document.getElementById("packageChartContainer");
    pkgEl.innerHTML = pkgs.map((p) => {
      const count = allLeads.filter((l) => l.package_selected === p).length;
      const pct = total ? Math.round((count / total) * 100) : 0;
      return `
        <div class="bar-row">
          <div class="bar-meta"><span>${p}</span><span>${count} (${pct}%)</span></div>
          <div class="bar-track"><div class="bar-fill" style="width: ${pct}%"></div></div>
        </div>
      `;
    }).join("");

    // Activity Feed
    const feedEl = document.getElementById("activityFeedContainer");
    feedEl.innerHTML = allLogs.slice(0, 6).map((log) => `
      <div class="activity-item">
        <div class="activity-dot"></div>
        <div>
          <div class="activity-text"><strong>${escapeHtml(log.actor_id)}</strong> — ${escapeHtml(log.action)}</div>
          <div class="activity-time">${escapeHtml(log.details)} • ${formatDate(log.created_at)}</div>
        </div>
      </div>
    `).join("") || `<p style="color: var(--text-secondary); font-size: 13px;">No recent activity.</p>`;
  }

  // ---- RENDER CLIENT ENTRIES ----
  function renderLeads() {
    const q = document.getElementById("leadSearchInput").value.toLowerCase();
    const statusF = document.getElementById("leadStatusFilter").value;
    const pkgF = document.getElementById("leadPackageFilter").value;

    const filtered = allLeads.filter((l) => {
      const matchQ = !q || [l.client_name, l.business_name, l.email, l.phone, l.requirements]
        .some((v) => String(v || "").toLowerCase().includes(q));
      const matchS = statusF === "All" || l.status === statusF;
      const matchP = pkgF === "All" || l.package_selected === pkgF;
      return matchQ && matchS && matchP;
    });

    const tbody = document.getElementById("leadsTableBody");
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color: var(--text-secondary); padding: 32px;">No matching client entries found.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((l) => `
      <tr>
        <td>
          <strong>${escapeHtml(l.client_name)}</strong><br/>
          <span style="color: var(--text-secondary); font-size: 12px;">${escapeHtml(l.business_name || "—")}</span>
        </td>
        <td>
          <div>${escapeHtml(l.phone || "—")}</div>
          <div style="color: var(--text-secondary); font-size: 12px;">${escapeHtml(l.email || "")}</div>
        </td>
        <td>
          <span class="pill pill-blue">${escapeHtml(l.package_selected)}</span><br/>
          <span style="color: var(--text-secondary); font-size: 11.5px;">${formatINR(l.estimated_value)}</span>
        </td>
        <td>
          <select class="status-select" data-lead-status="${l.id}">
            ${["New", "Contacted", "Demo Scheduled", "Closed Won", "Lost"].map((s) =>
              `<option value="${s}" ${l.status === s ? "selected" : ""}>${s}</option>`
            ).join("")}
          </select>
        </td>
        <td style="color: var(--text-secondary); font-size: 12px;">${formatDate(l.created_at)}</td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-secondary btn-sm" data-view-lead="${l.id}">View</button>
            <button class="btn btn-danger btn-sm" data-del-lead="${l.id}">Del</button>
          </div>
        </td>
      </tr>
    `).join("");
  }

  function openLeadDetail(id) {
    const l = allLeads.find((x) => x.id === id);
    if (!l) return;
    const modal = document.getElementById("leadDetailModal");
    const box = document.getElementById("leadDetailContent");
    const cleanPhone = String(l.phone || "").replace(/[^0-9]/g, "");

    box.innerHTML = `
      <div class="section-head">
        <h3>${escapeHtml(l.client_name)}</h3>
        <button id="closeDetailBtn" class="btn btn-secondary btn-sm">Close</button>
      </div>
      <p style="color: var(--text-secondary); font-size: 13.5px; margin-bottom: 16px;">
        ${escapeHtml(l.business_name || "No Business Name")} • <span class="pill pill-purple">${escapeHtml(l.package_selected)} (${formatINR(l.estimated_value)})</span>
      </p>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom: 18px;">
        ${l.phone ? `<a href="tel:${escapeHtml(l.phone)}" class="btn btn-secondary btn-sm">Call</a>` : ""}
        ${cleanPhone ? `<a href="https://wa.me/${cleanPhone}" target="_blank" class="btn btn-primary btn-sm">WhatsApp</a>` : ""}
        ${l.email ? `<a href="mailto:${escapeHtml(l.email)}" class="btn btn-secondary btn-sm">Email</a>` : ""}
      </div>
      <div class="form-group">
        <label>Client Requirements</label>
        <div class="input-field" style="min-height: 70px; white-space: pre-wrap;">${escapeHtml(l.requirements || "No requirements provided.")}</div>
      </div>
      <div class="form-group">
        <label>Internal Team Notes</label>
        <textarea id="detailNotesInput" class="input-field">${escapeHtml(l.notes || "")}</textarea>
      </div>
      <button id="saveDetailNotesBtn" class="btn btn-primary btn-full">Save Notes</button>
    `;

    modal.classList.remove("hidden");
    document.getElementById("closeDetailBtn").onclick = () => modal.classList.add("hidden");
    document.getElementById("saveDetailNotesBtn").onclick = async () => {
      const notes = document.getElementById("detailNotesInput").value;
      await OpticDB.updateLead(l.id, { notes });
      await OpticDB.addLog(currentUser.user_id, "Updated Lead Notes", l.client_name);
      modal.classList.add("hidden");
      showToast("Notes saved.");
      await refreshAllData();
    };
  }

  // ---- RENDER EMPLOYEES (ACCESS CONTROL) ----
  function renderEmployees() {
    const container = document.getElementById("employeesListContainer");
    if (!allEmployees.length) {
      container.innerHTML = `<p style="color: var(--text-secondary);">No employees found.</p>`;
      return;
    }
    container.innerHTML = allEmployees.map((emp) => {
      const isMaster = emp.user_id === "Shreyas_admin";
      return `
        <div class="activity-item" style="justify-content: space-between; align-items: center; gap: 10px;">
          <div>
            <strong>${escapeHtml(emp.full_name)}</strong>
            <span class="pill ${emp.role === "Admin" ? "pill-purple" : "pill-blue"}" style="margin-left:6px;">${escapeHtml(emp.role)}</span>
            <div class="activity-time">ID: <code>${escapeHtml(emp.user_id)}</code> • Status: <strong style="color:${emp.status === "Active" ? "#6ee7b7" : "#fca5a5"}">${emp.status}</strong></div>
          </div>
          ${isMaster ? `<span class="pill pill-green">Master</span>` : `
            <div style="display:flex; gap:6px;">
              <button class="btn btn-secondary btn-sm" data-toggle-emp="${emp.id}" data-emp-status="${emp.status}">
                ${emp.status === "Active" ? "Disable" : "Enable"}
              </button>
              <button class="btn btn-danger btn-sm" data-del-emp="${emp.id}">Remove</button>
            </div>
          `}
        </div>
      `;
    }).join("");
  }

  async function refreshAllData() {
    try {
      [allLeads, allEmployees, allLogs] = await Promise.all([
        OpticDB.getLeads(),
        OpticDB.getEmployees(),
        OpticDB.getLogs()
      ]);
      renderDashboard();
      renderLeads();
      renderEmployees();
    } catch (err) {
      console.error(err);
      showToast("Sync error: " + err.message);
    }
  }

  function enterPortal(user) {
    currentUser = user;
    sessionStorage.setItem("opticnode_session", JSON.stringify(user));

    document.getElementById("loginScreen").classList.add("hidden");
    document.getElementById("appShell").classList.remove("hidden");

    document.getElementById("sidebarUserName").textContent = user.full_name || user.user_id;
    document.getElementById("sidebarUserRole").textContent = user.role;
    document.getElementById("sidebarAvatar").textContent = (user.full_name || user.user_id)[0].toUpperCase();

    document.querySelectorAll(".admin-only").forEach((el) => {
      el.classList.toggle("hidden", user.role !== "Admin");
    });

    const cfg = OpticDB.getSavedConfig();
    document.getElementById("cfgSupabaseUrl").value = cfg.url;
    document.getElementById("cfgSupabaseKey").value = cfg.key;

    updateSyncBadge();
    switchView("dashboard");
    refreshAllData();
  }

  // ---- INIT & EVENT LISTENERS ----
  document.addEventListener("DOMContentLoaded", () => {
    OpticDB.init();

    // Auto-restore active tab session
    const savedSession = sessionStorage.getItem("opticnode_session");
    if (savedSession) {
      try {
        enterPortal(JSON.parse(savedSession));
      } catch {}
    }

    // Login Password Toggle
    document.getElementById("toggleLoginPass").addEventListener("click", (e) => {
      const inp = document.getElementById("loginPassword");
      const isPass = inp.type === "password";
      inp.type = isPass ? "text" : "password";
      e.target.textContent = isPass ? "Hide" : "Show";
    });

    // Login Submit
    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("loginError");
      errEl.classList.add("hidden");

      const uid = document.getElementById("loginUserId").value;
      const pwd = document.getElementById("loginPassword").value;

      const res = await OpticDB.authenticate(uid, pwd);
      if (!res.ok) {
        errEl.textContent = res.message;
        errEl.classList.remove("hidden");
        return;
      }
      await OpticDB.addLog(res.user.user_id, "Signed In", "Portal session started");
      enterPortal(res.user);
    });

    // Logout
    document.getElementById("logoutBtn").addEventListener("click", () => {
      sessionStorage.removeItem("opticnode_session");
      location.reload();
    });

    // Nav clicks
    document.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    document.querySelectorAll("[data-view-jump]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.viewJump));
    });

    document.getElementById("refreshDataBtn").addEventListener("click", async () => {
      await refreshAllData();
      showToast("Data refreshed.");
    });

    // Lead Filters
    ["leadSearchInput", "leadStatusFilter", "leadPackageFilter"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderLeads);
    });

    // Lead Table Actions
    document.getElementById("leadsTableBody").addEventListener("change", async (e) => {
      const id = e.target.dataset.leadStatus;
      if (!id) return;
      await OpticDB.updateLead(id, { status: e.target.value });
      await OpticDB.addLog(currentUser.user_id, "Status Changed", `Lead moved to ${e.target.value}`);
      showToast("Lead status updated.");
      await refreshAllData();
    });

    document.getElementById("leadsTableBody").addEventListener("click", async (e) => {
      const viewId = e.target.dataset.viewLead;
      const delId = e.target.dataset.delLead;
      if (viewId) openLeadDetail(viewId);
      if (delId && confirm("Delete this client entry?")) {
        await OpticDB.deleteLead(delId);
        await OpticDB.addLog(currentUser.user_id, "Deleted Lead", delId);
        showToast("Entry deleted.");
        await refreshAllData();
      }
    });

    // Add Lead Modal
    const addModal = document.getElementById("addLeadModal");
    document.getElementById("openAddLeadModal").onclick = () => addModal.classList.remove("hidden");
    document.getElementById("closeAddLeadModal").onclick = () => addModal.classList.add("hidden");
    document.getElementById("addLeadForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const pkg = document.getElementById("leadPackage").value;
      await OpticDB.addLead({
        client_name: document.getElementById("leadName").value,
        business_name: document.getElementById("leadBusiness").value,
        phone: document.getElementById("leadPhone").value,
        email: document.getElementById("leadEmail").value,
        package_selected: pkg,
        estimated_value: PACKAGE_PRICES[pkg] || 15000,
        requirements: document.getElementById("leadReqs").value,
        source: "Manual Portal Entry"
      });
      await OpticDB.addLog(currentUser.user_id, "Added Client Entry", document.getElementById("leadName").value);
      e.target.reset();
      addModal.classList.add("hidden");
      showToast("Client entry added.");
      await refreshAllData();
    });

    // Export CSV
    document.getElementById("exportCsvBtn").addEventListener("click", () => {
      if (!allLeads.length) return showToast("No entries to export.");
      const headers = ["Client Name", "Business", "Phone", "Email", "Package", "Value", "Status", "Requirements", "Date"];
      const rows = allLeads.map((l) => [
        l.client_name, l.business_name, l.phone, l.email, l.package_selected,
        l.estimated_value, l.status, (l.requirements || "").replace(/\n/g, " "), l.created_at
      ].map((v) => `"${String(v || "").replace(/"/g, '""')}"`).join(","));
      const csv = [headers.join(","), ...rows].join("\n");
      const blob = new Blob([csv], { type: "text/csv" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "opticnode-client-entries.csv";
      a.click();
    });

    // Create Employee
    document.getElementById("createEmployeeForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const uid = document.getElementById("newEmpUserId").value;
        await OpticDB.createEmployee({
          full_name: document.getElementById("newEmpName").value,
          user_id: uid,
          password: document.getElementById("newEmpPassword").value,
          role: document.getElementById("newEmpRole").value,
          created_by: currentUser.user_id
        });
        await OpticDB.addLog(currentUser.user_id, "Created Employee", uid);
        e.target.reset();
        showToast("Employee created! They can log in immediately.");
        await refreshAllData();
      } catch (err) {
        showToast("Error: " + err.message);
      }
    });

    // Toggle / Delete Employee
    document.getElementById("employeesListContainer").addEventListener("click", async (e) => {
      const toggleId = e.target.dataset.toggleEmp;
      const delId = e.target.dataset.delEmp;
      if (toggleId) {
        await OpticDB.toggleEmployeeStatus(toggleId, e.target.dataset.empStatus);
        showToast("Employee status updated.");
        await refreshAllData();
      }
      if (delId && confirm("Permanently remove this employee?")) {
        await OpticDB.deleteEmployee(delId);
        showToast("Employee removed.");
        await refreshAllData();
      }
    });

    // Cloud Config Form
    document.getElementById("cloudConfigForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const url = document.getElementById("cfgSupabaseUrl").value;
      const key = document.getElementById("cfgSupabaseKey").value;
      const connected = OpticDB.saveCloudConfig(url, key);
      updateSyncBadge();
      showToast(connected ? "Connected to Supabase Cloud!" : "Switched to Local Mode.");
      await refreshAllData();
    });

    // Copy Snippet
    document.getElementById("copySnippetBtn").addEventListener("click", () => {
      const code = `<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>\n<script src="opticnode-form-connector.js"></script>`;
      navigator.clipboard.writeText(code);
      showToast("Embed snippet copied!");
    });
  });
})();
