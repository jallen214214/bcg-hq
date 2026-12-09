# BCG HQ

Brand Creative Group's internal dashboard: talent roster, deals, brand contacts, money, NDAs and the brands index.

- **Hosting:** a static site on GitHub Pages, served at hq.brandcreativegroup.com.
- **Data:** Google Drive.
- **Sign-in:** Google, limited to @brandcreativegroup.com accounts.

First-time setup is in **[SETUP.md](SETUP.md)**.

## How it works

- `index.html` is the whole dashboard: layout, views, forms and the NDA generator.
- `gdata.js` talks to Google Sheets and Drive directly from the browser, using the signed-in person's own token. There is no server.
- `config.js` holds the IDs of the Google files plus the OAuth client ID. None of these are secret.

| Data | Where it lives |
|---|---|
| Brands, contacts, deals, transactions, NDAs, clients | One tab each in the **BCG HQ Data** Google Sheet |
| Talent photos | **Photos** folder. A client's `photo` column holds a file name (`name.jpg`) or a Drive file ID |
| Passport / ID scans | **BCG HQ Vault** folder and Sheet, shared only with admins |

**Permissions come from Google Drive sharing:**
- If someone can't open the Sheet, the dashboard shows them nothing.
- Viewers get read-only access.
- Without access to the Vault, the documents section stays locked.

**Records:**
- Each record is a row, matched on its `id` column.
- Contacts point at their brand through `brandId`.
- New fields become new columns on the right.
- Open dashboards re-read the Sheet every 60 seconds and whenever the tab regains focus.

## Testing locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. This needs `http://localhost:8000` in the OAuth client's authorized origins.

## Known limits

- **Last save wins:** if two people edit the same record at the same moment, the second save overwrites the first.
- **Sign-in lasts an hour:** Google sessions expire after an hour. The dashboard then asks you to sign in again with one click.
- **Sample financials:** the starter financial figures are samples, not real numbers.
