# BCG HQ setup

About 30 minutes, once. Do every step signed in as your **@brandcreativegroup.com** Google account.

You'll end up with five values to paste into `config.js`. Keep a note open as you go:

```
CLIENT_ID        = 
SHEET_ID         = 
PHOTOS_FOLDER_ID = 
VAULT_SHEET_ID   = 
VAULT_FOLDER_ID  = 
```

---

## 1. Google Drive: the data (10 min)

Use the files in the **upload-to-google-drive** folder.

1. In Google Drive, create a folder named **BCG HQ**.
2. Upload **BCG HQ Data.xlsx** into it. Right-click it → **Open with → Google Sheets**, then **File → Save as Google Sheets**. Delete the .xlsx copy.
   - From the new Sheet's address, copy the ID: `docs.google.com/spreadsheets/d/`**`THIS-PART`**`/edit` → **SHEET_ID**
3. Inside **BCG HQ**, create a folder named **Photos** and upload the 48 photos from the `Photos` folder.
   - Open the folder and copy the ID from its address: `drive.google.com/drive/folders/`**`THIS-PART`** → **PHOTOS_FOLDER_ID**
4. **Outside** BCG HQ (at the top level of My Drive), create a folder named **BCG HQ Vault**. Upload **BCG HQ Vault.xlsx** and convert it the same way as step 2.
   - The Vault folder's ID → **VAULT_FOLDER_ID**
   - The Vault Sheet's ID → **VAULT_SHEET_ID**

> **Why the Vault sits outside the main folder:** anything inside BCG HQ is visible to everyone it's shared with. Passports and IDs belong in a separate folder that you share only with admins.

## 2. Google Cloud: the sign-in key (10 min)

This lets "Sign in with Google" work on the dashboard. None of these values are secret.

1. Go to **console.cloud.google.com** and create a project named **BCG HQ**.
2. Go to **APIs & Services → Library**. Search for and **Enable** both **Google Sheets API** and **Google Drive API**.
3. Go to **Google Auth Platform** (also called "OAuth consent screen") → **Get started**.
   - App name: **BCG HQ**. Support email: yours.
   - Audience: **Internal**. This limits sign-in to BCG accounts and skips Google's app review.
   - If Internal is greyed out, the project isn't under the brandcreativegroup.com organization. Ask whoever runs BCG's Google Workspace.
4. Go to **Clients → Create client**.
   - Type: **Web application**. Name: **BCG HQ web**.
   - Under **Authorized JavaScript origins**, add:
     - `https://hq.brandcreativegroup.com`
     - `https://YOUR-GITHUB-USERNAME.github.io`
     - `http://localhost:8000`, for testing on your Mac
   - Click **Create** and copy the **Client ID** (it ends in `.apps.googleusercontent.com`) → **CLIENT_ID**
5. If BCG's Workspace restricts third-party apps, a Workspace admin needs to mark the app as trusted: **Admin console → Security → API controls → Manage third-party app access**.

## 3. Fill in config.js

Open `config.js` and paste the five values between the quotes. Save.

## 4. GitHub Pages: put it online (5 min)

1. On GitHub, create a repository named **bcg-hq**.
   - **Public** is free and safe here: the repository holds only code, and all data stays in Google Drive behind sign-in.
   - **Private** needs a paid GitHub plan for Pages.
2. Upload these files: `index.html`, `gdata.js`, `config.js`, `README.md`, `SETUP.md`.
   **Never upload** the xlsx files or photos.
3. Go to **Settings → Pages**. Under Source, choose **Deploy from a branch**, then **main** and **/(root)**. Click **Save**.
4. After about a minute, the site is live at `https://YOUR-GITHUB-USERNAME.github.io/bcg-hq/`. Open it, sign in and check that everything loads.

## 5. hq.brandcreativegroup.com (10 min, plus waiting for DNS)

1. **GitHub:** in **Settings → Pages → Custom domain**, enter `hq.brandcreativegroup.com` and click **Save**.
2. **Squarespace:** go to **Domains → brandcreativegroup.com → DNS → Add record**.
   - Type: **CNAME**
   - Host: **hq**
   - Data: **YOUR-GITHUB-USERNAME.github.io**

   ⚠️ Squarespace shows a "custom nameservers" warning on this domain, and the nameservers it lists don't match the ones actually in use. After adding the record, wait an hour and check whether it's live by running `dig hq.brandcreativegroup.com` in Terminal. If nothing comes back, the nameservers need sorting out first. Switching them can affect the public site and email, so decide that with whoever owns the Squarespace account.
3. **Back on GitHub:** once the domain check passes, tick **Enforce HTTPS**.
4. **Recommended:** under your GitHub profile, go to **Settings → Pages → Add a domain** and verify `brandcreativegroup.com`. This means nobody else can attach a site to your subdomains.
5. **Optional:** in the Squarespace site, go to **Settings → Developer tools → URL Mappings** and add:
   `/dashboard -> https://hq.brandcreativegroup.com 301`
   Then brandcreativegroup.com/dashboard sends people to the dashboard too.

---

## Day to day

| To… | Do this in Google Drive |
|---|---|
| Give someone access | Share the **BCG HQ** folder with them: **Editor** to make changes, **Viewer** for read-only |
| Remove someone | Remove them from the **BCG HQ** folder's sharing |
| Let someone see passports and IDs | Share the **BCG HQ Vault** folder with them |
| Bulk-edit records | Edit the **BCG HQ Data** Sheet directly. The dashboard picks up changes within a minute |

**Rules for editing the Sheet directly:**
- Don't rename the tabs or the `id` column.
- New rows can leave `id` blank; one is filled in automatically.
- Adding columns is fine.

**Vault documents:** upload them through the dashboard (open a client → ID & travel documents). Files dropped straight into the Vault folder won't show up in the dashboard.

**Financials:** the starter data uses sample figures, not BCG's real numbers.
