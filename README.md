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

- **No-shows & cancellations** (first tab on Attendance): each week, run Mindbody's **Attendance Analysis** report, export it to Excel and click **Upload Excel**. It reads Client, ID, Paid Visits, Signed-In Visits, No-Shows, Cancelled and Total Visits, and takes the report dates from the file name (you can change them before importing). The list opens on everyone who no-showed or cancelled, worst first. Filter by **No-shows**, **Cancelled**, **Not contacted** or **All clients**, tick **Contacted** and add notes, and see a **Repeat** flag for clients who also did it in earlier reports. **Copy list** and **Excel** give you the list to share. Use the tick box in the table header to **select all**, then **Delete selected**, or **Delete this report** to remove the whole week. Uploading the same dates again replaces that report.
- **No-show / cancel dates** (column next to the client's name): the Attendance Analysis Excel only has totals, so the dates come from Mindbody's **Cancellations** report. Click **Cancellations Excel (dates)** on the Attendance page (or just drop that file on **Upload Excel**, it's recognised) and each cancel shows its class date/time and when they cancelled; under 2 hours' notice shows as **Late cancel**. No-show dates come from the Fees page fee list or the daily sign-in check, or click **Add date** on any client to type them in.
- **Attendance**: each day, copy the class list or attendance report from Mindbody (with the header row) and click **Paste bookings**. Bookings with no sign-in are flagged. **Copy instructor message** makes a ready-to-send note for the instructors' group chat. Mark each booking Came, No-show, Late cancel or Excused, then **Add to charge list**. **Select all** (or tick single bookings) and **Delete selected**, or **Delete all for this day**, to clear bookings. **Excel** downloads the day as a CSV that opens in Excel.
- **Fees**: the policy is to cancel or message at least 2 hours before class. **Should I charge?** applies the rule for a single booking. The charge list tracks To charge, Charged and Waived, and **Message** copies a note for the client. Set your memberships and fee amounts under **Memberships & fees** (stored in your data, not in this repo).

> Already connected a Google Sheet? Paste the new `Code.gs` into Apps Script and deploy a **New version** so the Attendance, Fees and Fee Rules tabs work.

## No-show & late cancel fees (daily)

Work it each day for the day before. The page opens on **yesterday**; use the arrows, the date box or **Past days** to move between days. Entries with no class date show in a red banner at the top until you give them one.

1. **Import Cancellations (Excel):** Mindbody → Reports → Cancellations → Excel (.xls). Anyone who cancelled less than 2 hours before class, or after it started, goes on the final list.
2. **Import fee list (Excel):** Mindbody → Settings → Clients → No Show / Late Cancel Fees. Put the names in your Excel sheet (with class date, time, fee type and fee if you have them) and click **Import fee list (Excel)**. It finds the columns by name (Name or Client, Date, Time, Pricing option, Membership, Cancellation, Fee, Fee type). Check the preview, then import. Everyone on it goes on the final list. (**Use a screenshot instead** is still there if you need it.)
   - **Linked with Attendance:** no-shows and late cancels you add dates for on the Attendance page come onto this fee list by themselves (marked ✓ Attendance). A banner at the top lists anyone the Attendance report says no-showed this week who isn't on the fee list yet.
3. **Final list:** class date and time, cancellation date and time, notice given, which list(s) they're on, membership and fee. Warnings flag staff, $0 fees, early cancels on Mindbody's list and staff waivers.
- **Only charged memberships:** the final list keeps only clients on 3 classes/week $39, 3 Connect classes/week $169 or $195 monthly, Gym & Pilates, Gym, Unlimited Connect $59/week and Unlimited memberships. Everyone else moves to **Not charged: other memberships** under the list. Clients with no membership on file stay on the list with a "Membership not known" warning. Change the list in **Settings**.
- **Notes:** each client on the final list has a notes box. Type and click away, and it saves (it goes into the Excel download too).
4. **Invoices:** choose **Email** or **SMS** for each client (both filled in with their classes, dates and fees), copy it. One per client for the week, with each class date/time, cancellation date/time, notice and fee, plus the early-cancel reminder. Copy it, then tick **Invoice sent** and **Charged**.

> Connected to a Google Sheet? Paste the latest `Code.gs` into Apps Script and deploy a **New version** so the new fee columns are saved.

## Red flag report (Monday)

Open **https://renzelsidekick.github.io/KWC/redflag/** (or **Red flags** in the KWC Hub menu).

1. Each Monday, click **Upload Excel** and choose the `KWC Zero Sessions Red Flag … .xlsx` file (or drop it on the page).
2. The dashboard shows the week by **membership**, by **class type**, and **all clients**. Click any client to see every detail, call, text or email them, and tick **Followed up** with a note.
3. **History** keeps up to 26 weeks so you can see who is flagged week after week.
4. Every client has a **Copy SMS** button beside their name. It copies a message already filled in with their details from the Excel (first name, last visit date, last class, how long they've been away, pricing option), ready to paste into Mindbody messenger, and marks them as SMS sent.
5. **Follow-ups** shows who still needs contacting. Mark each client as **SMS sent**, **Email sent** or **Called** and record the outcome. Open a client for the email version.

### Sync across devices and share the report

Reports, contacted ticks and notes save to your KWC Google Sheet (tabs **Red Flag Weeks**, **Red Flag Clients**, **Red Flag Follow-ups**), so every browser shows the same thing.

1. In Apps Script, paste the new `Code.gs` and deploy a **New version** (Deploy → Manage deployments → ✏️ Edit → Version: New version).
2. Project Settings → Script properties → add `REDFLAG_USER` (the username) and `REDFLAG_PIN` (the passcode) for the people you share with.
3. Open the red flag page in a browser where KWC Hub is connected. It uses that connection and copies the weeks saved in this browser to the Sheet. On another device: **History → Sync & sharing**, paste the Sheet link and your Hub PIN.
4. To share: **History → Copy share link**, and send the link with the username and passcode. That login sees only the red flag report and can tick follow-ups. It can't upload, delete or open anything else in KWC Hub.

The Excel is read inside your browser. Client details go to your Google Sheet, never to this repo. Don't upload the Excel files to GitHub, and never write the passcode in this repo.

## Contact log

Open **https://renzelsidekick.github.io/KWC/contactlog/** (or **Contact log** in the KWC Hub menu).

1. Click **Add contact** (or press **N**): client name, who contacted them, date, reason (Follow-up, Membership offer, New leads offer, Orientation confirmation, Failed payment) and status (Replied, Awaiting reply, Follow-up needed, No response).
2. Use **Yesterday / Today / Tomorrow**, the arrows, or **Pick a date** to see one day. **All dates** shows everything.
3. Change a status straight from the table. Click a status tile or reason bar to filter.
4. **Add or edit reasons** (in the By reason card, or next to Reason in the form): add new reasons, rename them (contacts using the old name are updated), reorder or delete them. Saved in the Sheet's **Contact Reasons** tab when connected.
5. **Export Excel** downloads what is shown; **Export all** downloads every contact. **Import Excel** loads a file with Date, Client Name, Contacted By, Reason, Status and Notes columns.

**Where contacts are saved:** if KWC Hub is connected to its Google Sheet (Step 3), the contact log uses the same connection and saves to a **Contact Log** tab in that Sheet, so every connected computer sees the same log. The dot next to **Import Excel** shows green when it's saved to the Sheet. Without the Sheet, contacts stay in that browser only. Never upload the Excel files to GitHub.

> **First time?** Paste the latest `Code.gs` into Apps Script and deploy a **New version** (Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy). Until then the contact log shows "Sheet error". Any contacts already in your browser are copied into the Sheet the first time it connects.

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
| `visits.js` | No-shows & cancellations from the Attendance Analysis Excel |
| `fees.js` | No-show and late-cancel fees |
| `redflag/` | Monday red flag report |
| `contactlog/` | Contact log dashboard |
| `Code.gs` | The Google Sheet connection (goes in Apps Script, not used by GitHub) |
