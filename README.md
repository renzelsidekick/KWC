# KWC Hub · Kilmore Wellness Centre

One place for the KWC admin day: **Knowledge Base**, **SOPs** (with saved replies), **Accounts**, **SOD / EOD** messages, a **Tracker** calendar, a daily **Attendance** check and **Fees** for no-shows and late cancels.

The website runs free on GitHub Pages. Your data (SOPs, tasks, passwords) is **not** stored on GitHub. It's saved in your browser, or in your own Google Sheet once you connect it.

---

## Step 1 · Upload the files to GitHub

1. Open your repo: `github.com/renzelsidekick/KWC`
2. Click **uploading an existing file** (or **Add file → Upload files**)
3. Drag in all of these: `index.html`, `styles.css`, `app.js`, `attendance.js`, `fees.js`, `Code.gs`, `README.md`
4. Click **Commit changes**

## Step 2 · Turn on the website

1. In the repo, go to **Settings → Pages**
2. Under **Build and deployment**, set Source to **Deploy from a branch**
3. Branch: **main**, folder: **/ (root)** → **Save**
4. Wait 1–2 minutes. Your app will be at **https://renzelsidekick.github.io/KWC/**

The app works straight away. Until you do Step 3, everything saves **in that browser only**.

## Step 2b · Load your KWC content

Your studio's own knowledge base, SOPs and account list are in a **private file** (`KWC-starter-content.json`). They are not in this repo because it's public.

1. Open the app → **Settings** → **Your details**: add your manager's name and email
2. **Settings → Backup & move data → Restore from backup** → choose `KWC-starter-content.json`
3. Keep that file somewhere private. Never upload it to GitHub.

## Step 3 · Connect a Google Sheet (recommended)

This backs up your data and lets you open the app on any computer or phone.

1. Create a new Google Sheet (e.g. "KWC Hub Data"), logged in to the KWC Pilates Gmail
2. **Extensions → Apps Script**
3. Delete what's there, paste the whole of `Code.gs`, click **Save**
4. Click the cog **Project Settings** → scroll to **Script properties** → **Add script property**
   - Property: `APP_PIN`
   - Value: a long passphrase only you know (e.g. four random words)
5. **Deploy → New deployment** → type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy** and approve the permissions
6. Copy the **Web app URL** (ends in `/exec`)
7. In KWC Hub open **Settings → Google Sheet connection**, paste the URL and your PIN → **Save & connect**
8. Already added things in browser mode? Click **Copy browser data into the Sheet**

Do 7 on each device you use. The URL and PIN are saved in that browser only.

> **Changed `Code.gs` later?** Deploy → Manage deployments → ✏️ Edit → Version: **New version** → Deploy. The URL stays the same.

## Attendance and fees

- **Attendance**: each day, copy the class list or attendance report from Mindbody (with the header row) and click **Paste bookings**. Bookings with no sign-in are flagged. **Copy instructor message** makes a ready-to-send note for the instructors' group chat. Mark each booking Came, No-show, Late cancel or Excused, then **Add to charge list**. **Excel** downloads the day as a CSV that opens in Excel.
- **Fees**: the policy is to cancel or message at least 2 hours before class. **Should I charge?** applies the rule for a single booking. The charge list tracks To charge, Charged and Waived, and **Message** copies a note for the client. Set your memberships and fee amounts under **Memberships & fees** (stored in your data, not in this repo).

> Already connected a Google Sheet? Paste the new `Code.gs` into Apps Script and deploy a **New version** so the Attendance, Fees and Fee Rules tabs work.

## Importing from Mindbody (Excel or CSV)

- **Attendance → Import Excel / CSV:** load the day's bookings or the missing sign-ins export. Anyone without a sign-in shows as **No sign-in** so you can chase the instructors.
- **Fees → Import from Mindbody:** load the **cancellation report** and the **no-show / late-cancel list**. The final list puts everyone into:
  - **Charge:** cancelled less than 2 hours before class, or a no-show (amount from Memberships & fees)
  - **No fee:** cancelled 2+ hours before, signed in on the attendance check, or no fee for their membership
  - **Check first:** missing class or cancel time, unknown membership, or a no-show who is still a missing sign-in
- Then click **Add to charge list**. Imported rows stay in this browser; the charge list is saved to your Google Sheet.

## Security

- The repo is public, but it only holds the app's code. No studio content, data, URL or PIN is in it. Never upload backups or the starter-content file here.
- Anyone without the URL **and** your PIN can't see your data. After 10 wrong PINs the sheet locks for 15 minutes.
- Passwords only load one at a time, when you tap Copy or Show.
- Use a long PIN, and don't share the Apps Script URL.
- For the most sensitive logins (banking, admin email), a password manager is still the safest place.

## Fonts and colours

KWC Wallan house style: one colour, navy `#1F2A44`, with light blue-grey `#E3E7EF` for table headers and soft fills. Arial throughout.

## Files

| File | What it does |
|---|---|
| `index.html` | The page shell and menu |
| `styles.css` | The KWC look (colours, fonts, layout) |
| `app.js` | Everything the app does |
| `attendance.js` | Daily attendance check |
| `fees.js` | No-show and late-cancel fees |
| `Code.gs` | The Google Sheet connection (goes in Apps Script, not used by GitHub) |
