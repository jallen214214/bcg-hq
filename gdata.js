/* BCG HQ: Google Sheets + Drive backend.
   Runs entirely in the browser with the signed-in person's own Google permissions:
   whoever can open the Sheet / Drive folders can use the dashboard, nobody else can.
   No data lives in this repository. */
(() => {
  const CFG = window.HQ_CONFIG || {};
  const BASE = CFG.API_BASE ?? "";
  const SHEETS = (BASE || "https://sheets.googleapis.com") + "/v4/spreadsheets/";
  const DRIVE = (BASE || "https://www.googleapis.com") + "/drive/v3/files";
  const UPLOAD = (BASE || "https://www.googleapis.com") + "/upload/drive/v3/files";
  const USERINFO = (BASE || "https://www.googleapis.com") + "/oauth2/v3/userinfo";
  const SCOPES = "openid email profile https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive";
  const ALL = "supportsAllDrives=true";
  const TOK = "hq.token";

  let token = null, tokenExp = 0;
  if (CFG.DEV_TOKEN) { token = CFG.DEV_TOKEN; tokenExp = Infinity; }
  else { try { const t = JSON.parse(sessionStorage.getItem(TOK) || "null"); if (t && t.exp > Date.now()) { token = t.token; tokenExp = t.exp; } } catch {} }

  const fail = (code, status, message) => Object.assign(new Error(message || code), { code, status });
  const hasToken = () => !!token && tokenExp > Date.now();

  function gisReady() {
    return new Promise(res => {
      const ok = () => window.google?.accounts?.oauth2;
      if (ok()) return res(true);
      const iv = setInterval(() => { if (ok()) { clearInterval(iv); res(true); } }, 100);
      setTimeout(() => { clearInterval(iv); res(!!ok()); }, 15000);
    });
  }

  /* Opens Google's sign-in popup. Must be called from a click. */
  async function signIn(hint) {
    if (!(await gisReady())) throw fail("gis_unavailable", 0, "Google sign-in didn't load. Check your connection or ad blocker.");
    return new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: CFG.CLIENT_ID, scope: SCOPES, hosted_domain: CFG.DOMAIN || undefined, hint: hint || undefined,
        callback: r => {
          if (r.error) return reject(fail(r.error, 0, r.error_description));
          token = r.access_token; tokenExp = Date.now() + (Number(r.expires_in || 3600) - 60) * 1000;
          try { sessionStorage.setItem(TOK, JSON.stringify({ token, exp: tokenExp })); } catch {}
          resolve();
        },
        error_callback: e => reject(fail(e?.type || "popup_failed", 0, "Sign-in window was closed or blocked."))
      });
      client.requestAccessToken();
    });
  }
  function signOut() {
    try { if (token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(token, () => {}); } catch {}
    token = null; tokenExp = 0; try { sessionStorage.removeItem(TOK); } catch {}
  }

  async function api(url, opts = {}, as = "json") {
    if (!hasToken()) throw fail("auth", 401, "Signed out");
    const r = await fetch(url, { ...opts, headers: { Authorization: "Bearer " + token, ...(opts.body && typeof opts.body === "string" ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) } });
    if (r.status === 401) { token = null; try { sessionStorage.removeItem(TOK); } catch {} throw fail("auth", 401, "Session expired"); }
    if (!r.ok) { let m = ""; try { m = (await r.json())?.error?.message || ""; } catch {} throw fail(r.status === 403 ? "forbidden" : r.status === 404 ? "not_found" : r.status === 429 ? "rate_limited" : "http", r.status, m); }
    return as === "blob" ? r.blob() : as === "none" ? null : r.json();
  }
  const J = (method, body) => ({ method, body: JSON.stringify(body) });

  /* ---------- value encoding (Sheet cell <-> record field) ---------- */
  const DATE_KEYS = new Set(["date", "start", "end", "effective", "expires", "since", "created", "updated", "added"]);
  function decode(k, v, lists) {
    if (v === "" || v == null) return undefined;
    if (k === "id") return String(v);
    if (lists && lists.includes(k)) return String(v).split(/\s*;\s*/).filter(Boolean);
    if (DATE_KEYS.has(k) && typeof v === "string") {
      const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);  /* a date someone typed into the Sheet */
      if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
    }
    if (v === "TRUE") return true; if (v === "FALSE") return false;
    return v;
  }
  function encode(v) {
    if (v == null) return "";
    if (Array.isArray(v)) return v.join("; ");
    if (typeof v === "object") return JSON.stringify(v);
    return v;
  }
  const q = tab => `'${tab.replace(/'/g, "''")}'`;
  const col = n => { let s = ""; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const enc = encodeURIComponent;

  /* ---------- spreadsheets ---------- */
  const tabIds = {};   /* spreadsheetId -> {title: sheetId} */
  async function tabsOf(ss) {
    const r = await api(`${SHEETS}${ss}?fields=sheets.properties(sheetId,title)`);
    return (tabIds[ss] = Object.fromEntries((r.sheets || []).map(s => [s.properties.title, s.properties.sheetId])));
  }
  /* Adds any missing tab with a header row (only if the person can edit). */
  async function ensureTabs(ss, headers, canEdit) {
    const have = await tabsOf(ss);
    const missing = Object.keys(headers).filter(t => !(t in have));
    if (!missing.length || !canEdit) return;
    await api(`${SHEETS}${ss}:batchUpdate`, J("POST", { requests: missing.map(title => ({ addSheet: { properties: { title } } })) }));
    await api(`${SHEETS}${ss}/values:batchUpdate`, J("POST", { valueInputOption: "RAW", data: missing.map(t => ({ range: `${q(t)}!A1`, values: [headers[t]] })) }));
    await tabsOf(ss);
  }
  /* Reads whole tabs into arrays of records. Rows typed into the Sheet without an id get one. */
  async function readAll(ss, tabs, { lists = {}, canEdit = false } = {}) {
    const have = tabIds[ss] || await tabsOf(ss);
    const present = tabs.filter(t => t in have);
    const out = Object.fromEntries(tabs.map(t => [t, []]));
    if (!present.length) return out;
    const r = await api(`${SHEETS}${ss}/values:batchGet?${present.map(t => "ranges=" + enc(q(t))).join("&")}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`);
    const fixes = [];
    (r.valueRanges || []).forEach((vr, i) => {
      const t = present[i]; const [head = [], ...rows] = vr.values || [];
      const keys = head.map(h => String(h).trim()); const idI = keys.indexOf("id");
      rows.forEach((row, ri) => {
        if (!row.some(c => c !== "" && c != null)) return;
        const rec = {};
        keys.forEach((k, ci) => { if (!k) return; const v = decode(k, row[ci], lists[t]); if (v !== undefined) rec[k] = v; });
        if (!rec.id) { rec.id = Math.random().toString(36).slice(2, 10); if (idI >= 0) fixes.push({ range: `${q(t)}!${col(idI)}${ri + 2}`, values: [[rec.id]] }); }
        out[t].push(rec);
      });
    });
    if (fixes.length && canEdit) { try { await api(`${SHEETS}${ss}/values:batchUpdate`, J("POST", { valueInputOption: "RAW", data: fixes })); } catch {} }
    return out;
  }
  async function header(ss, tab) {
    const r = await api(`${SHEETS}${ss}/values/${enc(q(tab) + "!1:1")}`);
    return (r.values?.[0] || []).map(h => String(h).trim());
  }
  async function rowsOf(ss, tab, head, ids) {
    const idI = head.indexOf("id"); if (idI < 0) throw fail("no_id_column", 0, `The "${tab}" tab needs an "id" column.`);
    const r = await api(`${SHEETS}${ss}/values/${enc(`${q(tab)}!${col(idI)}:${col(idI)}`)}?majorDimension=COLUMNS`);
    const column = (r.values?.[0] || []).map(String);
    return ids.map(id => column.indexOf(String(id)) + 1).filter(n => n > 1);  /* 1-based sheet rows */
  }
  /* Insert or update one record, matched on its id. New fields become new columns. */
  async function upsert(ss, tab, rec, lists) {
    let head = await header(ss, tab);
    const extra = Object.keys(rec).filter(k => !head.includes(k) && rec[k] !== undefined && rec[k] !== "");
    if (!head.includes("id") && !extra.includes("id")) extra.unshift("id");
    if (extra.length) {
      head = [...head, ...extra];  /* new columns go on the right, existing ones never move */
      await api(`${SHEETS}${ss}/values/${enc(q(tab) + "!A1")}?valueInputOption=RAW`, J("PUT", { values: [head] }));
    }
    const row = head.map(k => encode(rec[k]));
    const [n] = await rowsOf(ss, tab, head, [rec.id]);
    if (n) await api(`${SHEETS}${ss}/values/${enc(`${q(tab)}!A${n}`)}?valueInputOption=RAW`, J("PUT", { values: [row] }));
    else await api(`${SHEETS}${ss}/values/${enc(q(tab) + "!A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, J("POST", { values: [row] }));
  }
  async function del(ss, tab, ids) {
    if (!ids.length) return;
    const head = await header(ss, tab);
    const rows = (await rowsOf(ss, tab, head, ids)).sort((a, b) => b - a);
    if (!rows.length) return;
    const sheetId = (tabIds[ss] || await tabsOf(ss))[tab];
    await api(`${SHEETS}${ss}:batchUpdate`, J("POST", { requests: rows.map(n => ({ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: n - 1, endIndex: n } } })) }));
  }

  /* ---------- drive ---------- */
  async function canEdit(fileId) {
    try { const r = await api(`${DRIVE}/${fileId}?fields=capabilities(canEdit)&${ALL}`); return !!r.capabilities?.canEdit; }
    catch (e) { if (e.status === 404) throw e; return false; }
  }
  async function listFolder(folderId) {
    const files = []; let page = "";
    do {
      const r = await api(`${DRIVE}?q=${enc(`'${folderId}' in parents and trashed=false`)}&fields=${enc("nextPageToken,files(id,name,mimeType,modifiedTime)")}&pageSize=1000&includeItemsFromAllDrives=true&${ALL}${page ? "&pageToken=" + enc(page) : ""}`);
      files.push(...(r.files || [])); page = r.nextPageToken || "";
    } while (page);
    return files;
  }
  /* Photo bytes, cached in the browser so the roster doesn't re-download on every visit. */
  async function fileBlob(id, version = "") {
    const key = `https://hq.cache/file/${id}?v=${enc(version)}`;
    let cache = null; try { cache = await caches.open("hq-photos"); const hit = await cache.match(key); if (hit) return hit.blob(); } catch {}
    const b = await api(`${DRIVE}/${id}?alt=media&${ALL}`, {}, "blob");
    try { await cache?.put(key, new Response(b)); } catch {}
    return b;
  }
  async function upload(folderId, file, name) {
    const boundary = "hq" + Math.random().toString(36).slice(2);
    const meta = { name: name || file.name, parents: [folderId], mimeType: file.type || "application/octet-stream" };
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
      `--${boundary}\r\nContent-Type: ${meta.mimeType}\r\n\r\n`, file, `\r\n--${boundary}--`
    ]);
    return api(`${UPLOAD}?uploadType=multipart&fields=id,name,webViewLink&${ALL}`, { method: "POST", body, headers: { "Content-Type": `multipart/related; boundary=${boundary}` } });
  }
  /* Finds a subfolder by name (case-insensitive), creating it if missing. */
  async function folderIn(parentId, name) {
    const kids = await listFolder(parentId);
    const hit = kids.find(f => f.mimeType === "application/vnd.google-apps.folder" && f.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (hit) return hit.id;
    return (await api(`${DRIVE}?fields=id&${ALL}`, J("POST", { name: name.trim(), mimeType: "application/vnd.google-apps.folder", parents: [parentId] }))).id;
  }
  async function move(id, toFolder, name) {
    const f = await api(`${DRIVE}/${id}?fields=parents&${ALL}`);
    const rm = (f.parents || []).filter(p => p !== toFolder).join(",");
    return api(`${DRIVE}/${id}?addParents=${toFolder}${rm ? "&removeParents=" + rm : ""}&fields=id,webViewLink&${ALL}`, J("PATCH", name ? { name } : {}));
  }
  const accessToken = () => (hasToken() ? token : null);
  const trash = id => api(`${DRIVE}/${id}?${ALL}`, J("PATCH", { trashed: true }));
  const whoami = () => api(USERINFO);

  window.HQ = { hasToken, signIn, signOut, whoami, ensureTabs, readAll, upsert, del, canEdit, listFolder, fileBlob, upload, trash, folderIn, move, accessToken };
})();
