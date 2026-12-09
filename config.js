/* BCG HQ settings. None of these are secrets: they only point at Google files,
   and only people those files are shared with can open them. See SETUP.md for where each value comes from. */
window.HQ_CONFIG = {
  CLIENT_ID: "542016398306-se9nnmnh9dvkp4qp883rejlhp5l5vt5a.apps.googleusercontent.com",                    // Google Cloud OAuth client ID, ends in .apps.googleusercontent.com
  DOMAIN: "brandcreativegroup.com", // only Google accounts on this domain can sign in
  SHEET_ID: "1F8YI7_Mh_FLC02tb5fnqaXuuWKjrfOKsnSm-yILh66U",                     // "BCG HQ Data" Google Sheet
  PHOTOS_FOLDER_ID: "1pToMfFZ7XJvYnHt91xuroguEnlnEJLP9",             // "Photos" folder (talent headshots)
  VAULT_SHEET_ID: "1-EmnhLYgnLjK3xfhYbpFVyAbt-20Egddr6FizHJXDc4",               // "BCG HQ Vault" Google Sheet, in the admin-only folder
  VAULT_FOLDER_ID: "1u2gAp4Z_YblN2o9aKe7ewXzDih3LDpWC",              // admin-only folder that holds passport / ID scans
  AGREEMENTS_FOLDER_ID: "1BuAEPjFzT_mZlYWgNkVHA2t7LDGdvDGc",         // "Agreements" folder: signed contracts, one subfolder per talent
  AI_HELPER_URL: "https://script.google.com/macros/s/AKfycbyXu4ElbqRe3vwhjBmTZu539qMtqxUUYXGfpPTXMYdR7jb1yvLcu3vIEIjGWAzf43SP/exec", // Google Apps Script web app that reads contracts with Claude (see helper/Code.gs). Blank = upload without AI.
  POLL_SECONDS: 60,                 // how often open dashboards pick up other people's changes
  PASSWORD_HASH: "pbkdf2-sha256$600000$DhecmUpWDsOephVXo+8yDw==$uDWNHZck72DBhtwvpo7dwk5qOTwOAalsxGG4JZEbJsc="                 // team password, scrambled. Set it with: python3 set-password.py
};
