// OpticNodeOS Data Layer (Supabase PostgreSQL + Instant Local Fallback)

window.OpticDB = (function () {
  const STORAGE_KEYS = {
    CONFIG: "opticnode_cloud_config",
    EMPLOYEES: "opticnode_employees_v1",
    LEADS: "opticnode_leads_v1",
    LOGS: "opticnode_logs_v1"
  };

  const DEFAULT_ADMIN_HASH = "186427dd28656a16d914ae5a5518f88f05f088c1e1a7a5c65813357183f29752"; // SHA-256 of Shreyas@admin123$

  let supabaseClient = null;
  let isCloud = false;

  async function sha256(text) {
    const msgBuffer = new TextEncoder().encode(text);
    const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  function getSavedConfig() {
    let saved = {};
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.CONFIG) || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) saved = parsed;
    } catch (error) {
      console.warn("Saved Supabase config is invalid; using configured defaults.", error);
    }

    const defaults = window.OPTICNODE_CONFIG || {};
    const nonEmpty = (value) => typeof value === "string" ? value.trim() : "";
    return {
      url: nonEmpty(saved.url) || nonEmpty(defaults.SUPABASE_URL),
      key: nonEmpty(saved.key) || nonEmpty(defaults.SUPABASE_ANON_KEY)
    };
  }

  function init() {
    const cfg = getSavedConfig();
    if (cfg.url && cfg.key && window.supabase) {
      try {
        supabaseClient = window.supabase.createClient(cfg.url, cfg.key);
        isCloud = true;
      } catch (e) {
        console.error("Supabase init failed:", e);
        isCloud = false;
      }
    } else {
      isCloud = false;
    }
    seedLocalIfEmpty();
    return isCloud;
  }

  function saveCloudConfig(url, key) {
    localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify({ url: url.trim(), key: key.trim() }));
    return init();
  }

  function seedLocalIfEmpty() {
    if (!localStorage.getItem(STORAGE_KEYS.EMPLOYEES)) {
      const defaultEmployees = [
        {
          id: "emp-master-1",
          user_id: "Shreyas_admin",
          full_name: "Shreyas (Founder)",
          password_hash: DEFAULT_ADMIN_HASH,
          role: "Admin",
          status: "Active",
          created_by: "System",
          created_at: new Date().toISOString()
        }
      ];
      localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(defaultEmployees));
    }
    if (!localStorage.getItem(STORAGE_KEYS.LEADS)) {
      localStorage.setItem(STORAGE_KEYS.LEADS, JSON.stringify([]));
    }
    if (!localStorage.getItem(STORAGE_KEYS.LOGS)) {
      localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify([
        {
          id: "log-1",
          actor_id: "System",
          action: "Portal Initialized",
          details: "OpticNodeOS Employee Portal ready. Connect Supabase in Settings for live multi-device sync.",
          created_at: new Date().toISOString()
        }
      ]));
    }
  }

  // ---- AUTHENTICATION ----
  async function authenticate(userId, password) {
    const hash = await sha256(password);
    const cleanId = userId.trim();

    if (isCloud) {
      const { data, error } = await supabaseClient
        .from("employees")
        .select("*")
        .eq("user_id", cleanId)
        .single();

      if (error || !data) return { ok: false, message: "Invalid User ID or Password." };
      if (data.status !== "Active") return { ok: false, message: "Account is disabled. Contact Admin." };
      if (data.password_hash !== hash) return { ok: false, message: "Invalid User ID or Password." };

      await supabaseClient
        .from("employees")
        .update({ last_login: new Date().toISOString() })
        .eq("id", data.id);

      return { ok: true, user: data };
    }

    const employees = JSON.parse(localStorage.getItem(STORAGE_KEYS.EMPLOYEES) || "[]");
    const found = employees.find((e) => e.user_id === cleanId);
    if (!found || found.password_hash !== hash) {
      return { ok: false, message: "Invalid User ID or Password." };
    }
    if (found.status !== "Active") {
      return { ok: false, message: "Account is disabled. Contact Admin." };
    }
    found.last_login = new Date().toISOString();
    localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(employees));
    return { ok: true, user: found };
  }

  // ---- LEADS / CLIENT ENTRIES ----
  async function getLeads() {
    if (isCloud) {
      const { data, error } = await supabaseClient
        .from("leads")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    }
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.LEADS) || "[]");
  }

  async function addLead(lead) {
    const record = {
      client_name: lead.client_name,
      business_name: lead.business_name || "",
      email: lead.email || "",
      phone: lead.phone || "",
      package_selected: lead.package_selected || "Starter",
      estimated_value: Number(lead.estimated_value) || 15000,
      requirements: lead.requirements || "",
      source: lead.source || "Manual Entry",
      status: lead.status || "New",
      notes: lead.notes || ""
    };

    if (isCloud) {
      const { data, error } = await supabaseClient.from("leads").insert([record]).select().single();
      if (error) throw error;
      return data;
    }
    const leads = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEADS) || "[]");
    const newLead = { ...record, id: "lead-" + Date.now(), created_at: new Date().toISOString() };
    leads.unshift(newLead);
    localStorage.setItem(STORAGE_KEYS.LEADS, JSON.stringify(leads));
    return newLead;
  }

  async function updateLead(id, updates) {
    if (isCloud) {
      const { error } = await supabaseClient
        .from("leads")
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
      return;
    }
    const leads = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEADS) || "[]");
    const idx = leads.findIndex((l) => l.id === id);
    if (idx !== -1) {
      leads[idx] = { ...leads[idx], ...updates, updated_at: new Date().toISOString() };
      localStorage.setItem(STORAGE_KEYS.LEADS, JSON.stringify(leads));
    }
  }

  async function deleteLead(id) {
    if (isCloud) {
      const { error } = await supabaseClient.from("leads").delete().eq("id", id);
      if (error) throw error;
      return;
    }
    const leads = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEADS) || "[]").filter((l) => l.id !== id);
    localStorage.setItem(STORAGE_KEYS.LEADS, JSON.stringify(leads));
  }

  // ---- EMPLOYEES (ACCESS CONTROL) ----
  async function getEmployees() {
    if (isCloud) {
      const { data, error } = await supabaseClient
        .from("employees")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    }
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.EMPLOYEES) || "[]");
  }

  async function createEmployee({ user_id, full_name, password, role, created_by }) {
    const hash = await sha256(password);
    const record = {
      user_id: user_id.trim(),
      full_name: full_name.trim(),
      password_hash: hash,
      role: role || "Operations",
      status: "Active",
      created_by: created_by || "Shreyas_admin"
    };

    if (isCloud) {
      const { data, error } = await supabaseClient.from("employees").insert([record]).select().single();
      if (error) throw error;
      return data;
    }
    const employees = JSON.parse(localStorage.getItem(STORAGE_KEYS.EMPLOYEES) || "[]");
    if (employees.some((e) => e.user_id.toLowerCase() === record.user_id.toLowerCase())) {
      throw new Error("User ID already exists.");
    }
    const newEmp = { ...record, id: "emp-" + Date.now(), created_at: new Date().toISOString() };
    employees.unshift(newEmp);
    localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(employees));
    return newEmp;
  }

  async function toggleEmployeeStatus(id, currentStatus) {
    const nextStatus = currentStatus === "Active" ? "Disabled" : "Active";
    if (isCloud) {
      const { error } = await supabaseClient.from("employees").update({ status: nextStatus }).eq("id", id);
      if (error) throw error;
      return nextStatus;
    }
    const employees = JSON.parse(localStorage.getItem(STORAGE_KEYS.EMPLOYEES) || "[]");
    const emp = employees.find((e) => e.id === id);
    if (emp) {
      emp.status = nextStatus;
      localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(employees));
    }
    return nextStatus;
  }

  async function deleteEmployee(id) {
    if (isCloud) {
      const { error } = await supabaseClient.from("employees").delete().eq("id", id);
      if (error) throw error;
      return;
    }
    const employees = JSON.parse(localStorage.getItem(STORAGE_KEYS.EMPLOYEES) || "[]").filter((e) => e.id !== id);
    localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(employees));
  }

  // ---- ACTIVITY LOGS ----
  async function getLogs() {
    if (isCloud) {
      const { data, error } = await supabaseClient
        .from("activity_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) return [];
      return data || [];
    }
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.LOGS) || "[]").slice(0, 20);
  }

  async function addLog(actor_id, action, details) {
    const entry = { actor_id, action, details };
    if (isCloud) {
      await supabaseClient.from("activity_logs").insert([entry]);
      return;
    }
    const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.LOGS) || "[]");
    logs.unshift({ ...entry, id: "log-" + Date.now(), created_at: new Date().toISOString() });
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs.slice(0, 50)));
  }

  return {
    init,
    isCloudMode: () => isCloud,
    getSavedConfig,
    saveCloudConfig,
    authenticate,
    getLeads,
    addLead,
    updateLead,
    deleteLead,
    getEmployees,
    createEmployee,
    toggleEmployeeStatus,
    deleteEmployee,
    getLogs,
    addLog
  };
})();
