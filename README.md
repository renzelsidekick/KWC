# KWC Hub

The team hub for Kilmore Wellness Centre (KWC Wallan). It brings together:

- **Home**: today at a glance, with SOD and EOD status, overdue tasks, pinned guides and quick links.
- **Knowledge base**: studio info and policies, plus **saved replies** with fill-in boxes such as `{First name}`.
- **SOPs**: step-by-step guides with a tick-off checklist and an optional Loom or video link.
- **Accounts**: a register of every studio login (website, username, owner, status, 2FA). Passwords are never stored in GitHub.
- **SOD / EOD**: daily tasks (with repeat and carry-over), a SOD and EOD message builder, and a monthly tracker calendar.

The app is a static site served by **GitHub Pages**. Data is saved in a **Google Sheet** through a small Google Apps Script.
Until the Sheet is connected, the app runs in **demo mode** and saves to the current browser only.

---

## 1. Turn on GitHub Pages

1. In this repository, open **Settings > Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
3. After a minute the site is live at `https://renzelsidekick.github.io/KWC/`.

## 2. Connect the Google Sheet

1. Create a new Google Sheet in the studio's Google account, for example **KWC Hub Data**.
2. In the Sheet, open **Extensions > Apps Script**. Delete what's there, paste in everything from [`backend/Code.gs`](backend/Code.gs), and save.
3. Click the gear icon (**Project Settings**). Under **Script Properties**, add two properties:
   - `STAFF_PASSCODE`: the passcode the team types to open the app.
   - `ADMIN_PASSCODE`: a different passcode, needed to see or set account passwords. Share it only with people who need it.
4. Back in the editor, choose the `setup` function and click **Run**. Approve the permissions. This creates the tabs: Knowledge, Replies, SOPs, Accounts, Tasks, SOD_EOD_Log, plus a hidden Secrets tab.
5. Click **Deploy > New deployment**, pick type **Web app**, and set:
   - **Execute as:** Me
   - **Who has access:** Anyone
6. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).
7. In this repository, edit [`config.js`](config.js) and paste the URL into `API_URL`. Commit the change. The site updates within a minute.

When you change `Code.gs` later, use **Deploy > Manage deployments > Edit > New version** so the URL stays the same.

## 3. Settings

Edit [`config.js`](config.js) to change the studio name, the manager's name used in SOD and EOD messages, your name, the time zone and the quick links.
SOD and EOD wording can be changed in the app under **SOD / EOD > SOD & EOD > Templates** (saved per device).

## Security notes

- This repository is **public**, so it must never contain passwords, passcodes or client data. `config.js` only holds the Apps Script URL.
- All data, including SOPs, tasks and the accounts list, lives in the Google Sheet and is only returned to someone who enters the team passcode.
- Account passwords sit in the hidden **Secrets** tab and are only shown after the admin passcode is entered. They hide again after a minute.
- For the strongest protection, keep passwords in a password manager such as Bitwarden and just write "In Bitwarden" in the account notes.
- To lock everyone out, change `STAFF_PASSCODE` in Script Properties.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Page shell |
| `config.js` | Public settings (Apps Script URL, names, links) |
| `assets/app.js` | All screens and logic |
| `assets/api.js` | Talks to the Google Sheet, or the browser in demo mode |
| `assets/style.css` | Burgundy, tan and cream theme (Fraunces and Figtree fonts) |
| `assets/seed.js` | Example content used in demo mode only |
| `backend/Code.gs` | Google Apps Script backend for the Sheet |
