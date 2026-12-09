/* BCG HQ contract reader.
   The dashboard sends: the signed-in person's Google token + a Drive file id.
   This script (1) checks the token belongs to a verified @brandcreativegroup.com account,
   (2) downloads the PDF *with that person's own token* (so it can only read files they can already open),
   (3) asks Claude to pull out the deal terms, and (4) returns them as JSON.
   The Anthropic API key lives in Project Settings → Script properties → ANTHROPIC_API_KEY. It is never sent to the browser. */

const MODEL = "claude-opus-5-5";
const DOMAIN = "brandcreativegroup.com";
const MAX_BYTES = 30 * 1024 * 1024;

const TYPES = ["Talent / Influencer","Brand Ambassador","Appearance Release","Licensing","Publishing","Amendment","Location Agreement","SAG-AFTRA","Master Services Agreement","Statement of Work","Retainer","Vendor","Corporate","NDA","Other"];
const BILLING = ["Fixed fee","Monthly retainer","Milestones","Hourly / T&M","Royalty","None",""];

const str = { type: "string" };
const SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["title","client","brand","counterparty","type","signed","value","billing","start","end","paymentTerms","noticeDays","renewal","exclusivity","ipOwnership","deliverables","liabilityCap","governingLaw","signedBy","notes"],
  properties: {
    title: str, client: str, brand: str, counterparty: str,
    type: { type: "string", enum: TYPES },
    signed: { type: "boolean" },
    value: { type: ["number","null"] },
    billing: { type: "string", enum: BILLING },
    start: str, end: str, paymentTerms: str,
    noticeDays: { type: ["integer","null"] },
    renewal: str, exclusivity: str, ipOwnership: str, deliverables: str,
    liabilityCap: str, governingLaw: str, signedBy: str, notes: str
  }
};

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents || "{}");
    if (!req.token || !req.fileId) return out({ error: "Missing token or file." });

    const info = JSON.parse(UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(req.token), { muteHttpExceptions: true }).getContentText() || "{}");
    const email = String(info.email || "").toLowerCase();
    if (!email.endsWith("@" + DOMAIN) || String(info.email_verified) !== "true") return out({ error: "Sign in with your @" + DOMAIN + " account." });

    const key = PropertiesService.getScriptProperties().getProperty("ANTHROPIC_API_KEY");
    if (!key) return out({ error: "The AI key hasn't been added to the helper yet." });

    const file = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(req.fileId) + "?alt=media&supportsAllDrives=true",
      { headers: { Authorization: "Bearer " + req.token }, muteHttpExceptions: true });
    if (file.getResponseCode() !== 200) return out({ error: "Couldn't open that file in Drive (" + file.getResponseCode() + ")." });
    const bytes = file.getBlob().getBytes();
    if (bytes.length > MAX_BYTES) return out({ error: "That PDF is over 30 MB." });

    const roster = (req.roster || []).slice(0, 200).join(", ");
    const brands = (req.brands || []).slice(0, 400).join(", ");
    const prompt =
      "You are filing a signed agreement for Brand Creative Group (BCG), a talent management company. " +
      "Read the attached contract and fill in every field.\n\n" +
      "- client: the BCG talent this deal is for. If they match someone on the roster, use the roster spelling exactly. Roster: " + (roster || "(none)") + "\n" +
      "- brand: the brand or company the talent is working with, as people would say it (\"Fenty Beauty\", not \"Fenty Beauty LLC\"). If it matches a known brand, use that spelling. Known brands: " + (brands || "(none)") + "\n" +
      "- counterparty: the brand-side legal entity named in the contract.\n" +
      "- title: short, like \"<Talent> x <Brand> <campaign or deal type> <year>\".\n" +
      "- signed: true only if the document shows signatures or a completed e-signature certificate.\n" +
      "- value: the total fee to the talent in USD as a number, or null if none is stated or it isn't in USD (then put the amount and currency in notes).\n" +
      "- start / end: YYYY-MM-DD, or \"\" if not stated. Use the term or services period; if only an effective date is given use it as start.\n" +
      "- noticeDays: termination notice period in days, or null.\n" +
      "- deliverables: one per line, with counts and dates where given.\n" +
      "- exclusivity, ipOwnership (usage rights: media, territory, duration), renewal, paymentTerms, liabilityCap, governingLaw, signedBy: short phrases; \"\" if the contract says nothing.\n" +
      "- notes: 2–5 short lines on anything else BCG should remember (morals clause, approvals, kill fee, travel, product gifting, unusual obligations).\n" +
      "Only state what the contract says. Don't guess.";

    const res = UrlFetchApp.fetch("https://api.anthropic.com/v1/messages", {
      method: "post", contentType: "application/json", muteHttpExceptions: true,
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-beta": "server-side-fallback-2026-07-01" },
      payload: JSON.stringify({
        model: MODEL, max_tokens: 8000,
        output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
        fallbacks: "default",
        messages: [{ role: "user", content: [
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: Utilities.base64Encode(bytes) } },
          { type: "text", text: prompt }
        ] }]
      })
    });
    const body = JSON.parse(res.getContentText() || "{}");
    if (res.getResponseCode() !== 200) return out({ error: "Claude returned an error: " + ((body.error && body.error.message) || res.getResponseCode()) });
    if (body.stop_reason === "refusal") return out({ error: "Claude declined to read this document." });
    if (body.stop_reason === "max_tokens") return out({ error: "The contract was too long to summarize in one go." });
    const text = (body.content || []).filter(b => b.type === "text").map(b => b.text).join("");
    return out({ ok: true, deal: JSON.parse(text), by: email });
  } catch (err) {
    return out({ error: "Helper error: " + err.message });
  }
}

function doGet() { return out({ ok: true, ready: !!PropertiesService.getScriptProperties().getProperty("ANTHROPIC_API_KEY") }); }

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
