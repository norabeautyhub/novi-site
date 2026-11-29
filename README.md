# NOVI Website + Admin panel

Animated NOVI website (pink & gold, 3D bottles) with an admin panel at `/admin`, cart & checkout, an Orders tab, and an API + webhooks for NoviTech WA.

- **Stack:** Node.js (Express) + MySQL. No build step.
- **Website:** `/` · **Admin:** `/admin` · **API:** `/api/v1` (see `API.md`)
- Uploaded photos/videos are saved in `UPLOAD_DIR` (keep it outside the app folder).

---

## Hostinger එකේ දාන හැටි (පියවරෙන් පියවර)

### 1. Code එක GitHub එකට දාන්න
GitHub එකේ **private** repo එකක් හදන්න (උදා: `novi-site`). ඊට පස්සේ මේ folder එකේ:
```bash
git init
git add -A
git commit -m "NOVI website + admin panel"
git branch -M main
git remote add origin https://github.com/norabeautyhub/novi-site.git
git push -u origin main
```

### 2. MySQL database එකක් හදන්න
hPanel → **Websites → (ඔබේ site) → Databases → MySQL Databases**
- Database name, username, password දීලා **Create** කරන්න.
- Database name සහ username දෙකම `u123456789_…` වගේ prefix එකක් එක්ක එනවා. **සම්පූර්ණ නම** copy කරගන්න.
- Host එක සාමාන්‍යයෙන් `localhost`.

### 3. Node.js app එක හදන්න
hPanel → **Websites → Add website → Node.js Web App → Import Git repository**
- GitHub connect කරලා `novi-site` repo එක තෝරන්න, branch `main`.
- Framework: **Express** · Node version: **22** · Entry file: `server.js` · Start command: `npm start`
- Domain: **Use temporary domain** (පස්සේ ඔබේ domain එක connect කරන්න පුළුවන්)

### 4. Environment variables දාන්න
App එකේ settings එකේ **Environment variables** කොටසට `HOSTINGER-ENV.txt` එකේ තියෙන ඒවා දාන්න (`SESSION_SECRET` එක දැනටමත් දාලා තියෙනවා):

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DB_HOST` | `localhost` |
| `DB_USER` | පියවර 2 එකේ username එක |
| `DB_PASSWORD` | පියවර 2 එකේ password එක |
| `DB_NAME` | පියවර 2 එකේ database name එක |
| `SESSION_SECRET` | අකුරු 32කට වඩා දිග random text එකක් |
| `ADMIN_EMAIL` | ඔබේ admin login email එක |
| `ADMIN_PASSWORD` | පළමු password එක (login වුණාට පස්සේ මාරු කරන්න) |
| `ADMIN_NAME` | Akila |
| `UPLOAD_DIR` | App folder එකට **පිටින්** folder එකක්, උදා: `/home/u123456789/novi-uploads` |

> `UPLOAD_DIR` එකේ `u123456789` කොටස ඔබේ account එකේ අංකය. hPanel → File Manager එකේ උඩින් පේන path එකෙන් හොයාගන්න පුළුවන්.

### 5. Deploy කරලා check කරන්න
- **Deploy** ඔබන්න. ඉවර වුණාම temporary link එක open කරන්න. Site එක පේනවා නම් හරි.
- `https://<link>/admin` → `ADMIN_EMAIL` / `ADMIN_PASSWORD` එකෙන් login වෙන්න → **My account** එකෙන් password එක මාරු කරන්න.
- **Uploads test:** Media library එකට photo එකක් upload කරන්න → GitHub එකට පොඩි change එකක් push කරලා redeploy කරන්න → photo එක තවම තියෙනවද බලන්න. මැකිලා නම් `UPLOAD_DIR` path එක App folder එකට පිටින් තියෙනවද කියලා බලන්න.

### 6. පස්සේ domain එක connect කරද්දි
- hPanel එකෙන් domain එක site එකට connect කරන්න.
- `SITE_URL` = `https://ඔබේ-domain.com` දාලා redeploy කරන්න.
- NoviTech WA එකේ Website connection එකේ site address එකත් අලුත් domain එකට මාරු කරන්න.

### Update කරන හැටි
Code වෙනස් කළාම:
```bash
git add -A
git commit -m "Update"
git push
```
Hostinger auto redeploy වෙනවා.

---

## Local test (ඔබේ PC එකේ)
```bash
npm install
cp .env.example .env    # DB details සහ ADMIN_* දාන්න
npm start               # http://localhost:3000  ·  http://localhost:3000/admin
```
