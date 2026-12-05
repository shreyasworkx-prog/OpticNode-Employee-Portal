/**
 * OpticNodeOS Client Website -> Employee Portal Connector
 *
 * HOW TO USE ON YOUR CLIENT SITE (https://shreyasworkx-prog.github.io/OpticNodeOS/):
 * 1. Add this script tag before </body> in your OpticNodeOS index.html:
 *    <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
 *    <script src="opticnode-form-connector.js"></script>
 * 2. Paste your Supabase URL and Anon Key below (same keys as your Employee Portal).
 * 3. Every form submission on your public site will automatically appear in
 *    your Employee Portal -> Client Entries in real time.
 */

(function () {
  const SUPABASE_URL = "https://aibvnjlhnjybukwoudyb.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_24jFAGVawQSGWVJ85VtZYQ_PsaU78Cj";

  if (!window.supabase || SUPABASE_URL.includes("YOUR_SUPABASE")) {
    console.warn("OpticNode Connector: Please add your Supabase URL and Anon Key.");
    return;
  }

  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const PACKAGE_VALUES = {
    Starter: 15000,
    Growth: 30000,
    Business: 55000,
    Enterprise: 95000,
    Custom: 40000
  };

  // Automatically attaches to all <form> elements on your OpticNodeOS site
  document.addEventListener("submit", async function (e) {
    const form = e.target;
    if (!form || form.tagName !== "FORM") return;

    const formData = new FormData(form);
    const getField = (keys) => {
      for (const k of keys) {
        for (const [fk, fv] of formData.entries()) {
          if (fk.toLowerCase().includes(k)) return String(fv).trim();
        }
      }
      return "";
    };

    const pkg = getField(["package", "plan", "tier", "pack"]) || "Starter";
    const matchedPkg = Object.keys(PACKAGE_VALUES).find((p) =>
      pkg.toLowerCase().includes(p.toLowerCase())
    ) || "Custom";

    const payload = {
      client_name: getField(["name", "full"]) || "Website Lead",
      business_name: getField(["business", "company", "brand", "clinic"]) || "",
      email: getField(["email", "mail"]) || "",
      phone: getField(["phone", "mobile", "whatsapp", "number", "tel"]) || "",
      package_selected: matchedPkg,
      estimated_value: PACKAGE_VALUES[matchedPkg] || 15000,
      requirements: getField(["message", "requirement", "detail", "note", "desc", "need"]) || "",
      source: "OpticNodeOS Website",
      status: "New"
    };

    try {
      const { error } = await client.from("leads").insert([payload]);
      if (error) console.error("OpticNode Connector Error:", error.message);
      else console.log("OpticNodeOS Lead synced to Employee Portal.");
    } catch (err) {
      console.error("OpticNode Connector Exception:", err);
    }
  });
})();
