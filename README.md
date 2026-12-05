# OpticNodeOS — Employee Portal

A production-ready, Apple-inspired liquid-glass dark internal portal for **OpticNodeOS**, built for GitHub Pages / Netlify + Supabase PostgreSQL.

## Default Master Admin Credentials
- **User ID:** `Shreyas_admin`
- **Password:** `Shreyas@admin123$`

## Quick Setup (5 Minutes — ₹0 Cost)

### 1. Deploy Portal to a New GitHub Repo
1. Create a new GitHub repository (e.g., `opticnode-portal`).
2. Upload all files from this folder (`index.html`, `styles.css`, `app.js`, `db.js`, `config.js`).
3. Go to **Settings → Pages → Deploy from a branch (`main`)**. Your portal is now live!

### 2. Enable Live Cloud Backend (Supabase)
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**, paste the entire contents of `supabase_schema.sql`, and click **Run**.
3. Go to **Project Settings → API** and copy your **Project URL** and **anon public key**.
4. Paste them into `config.js` (or log into the portal and paste them under **Cloud Sync**).

### 3. Connect Your Public OpticNodeOS Client Site
1. Open `opticnode-form-connector.js` and paste your same Supabase URL and Anon Key.
2. Upload `opticnode-form-connector.js` to your existing `OpticNodeOS` GitHub repo.
3. Add these two lines right before `</body>` in your `OpticNodeOS` `index.html`:
   ```html
   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
   <script src="opticnode-form-connector.js"></script>
   ```
4. Every form submission on `https://shreyasworkx-prog.github.io/OpticNodeOS/` will now appear instantly inside your Employee Portal's **Client Entries** tab.
