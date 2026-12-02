# Deploying Athenaeum on Oracle Cloud (Always Free)

This puts Athenaeum on a free, always-on Oracle Cloud server with its own HTTPS address, so you can
read from anywhere (and add it to an iPhone home screen) without your PC switched on.

**What runs on the server** (`docker-compose.prod.yml`):

| Service | What it does |
|---|---|
| `db` | Postgres 17. No published port: only the other containers can reach it. |
| `app` | Stock `node:22-alpine`. On every start: `npm ci`, builds the client, runs the server (which applies migrations). Serves the API and the built client on port 3001, inside Docker only. |
| `caddy` | The only thing facing the internet (ports 80 and 443). Gets and renews HTTPS certificates and forwards everything to `app`. Settings in `Caddyfile`. |
| `backup` | A `pg_dump` into `backups/` once a day, keeping the last 7 days. |

Time: about 1.5–2 hours, spread over a day or two because of Oracle's account checks.

---

## 0. Try it locally first (optional)

On your PC, with Docker running:

1. In `.env`, temporarily set `DOMAIN=localhost`, `APP_ORIGIN=https://localhost`, `TRUST_PROXY=true`.
2. `docker compose -f docker-compose.prod.yml up` and wait for the server to report it's listening
   (the first start takes a few minutes).
3. Open https://localhost. Caddy uses its own local certificate, so click past the browser warning.
   Sign up, upload a book, open a chapter and refresh the page.
4. `docker compose -f docker-compose.prod.yml down`, then put `.env` back.

It uses its own database and volumes, so your dev data is untouched.

## 1. Create the Oracle account

1. Go to **oracle.com/cloud/free** → **Start for free**. Enter country, name and email, then click
   the link in the verification email.
2. Choose a password and a **Cloud Account Name** (tenancy). You type it at every sign-in, so keep it
   short.
3. **Choose the Home Region carefully. It's permanent, and free Arm servers exist only there.** Pick
   one near you. Busy regions (such as US East, Ashburn) often have no Arm capacity; a quieter one
   (such as US West, Phoenix or San Jose) is usually easier.
4. Enter address and phone, and verify by SMS.
5. **Add a real credit or debit card.** Oracle places a small temporary hold and doesn't charge.
   Prepaid and virtual cards are often rejected; if one fails, try another real card.
6. Accept the terms → **Start my free trial**. Wait for the "ready" email (minutes to an hour).
7. Sign in at **cloud.oracle.com** and set up two-factor sign-in with an authenticator app.
8. **Recommended: upgrade to Pay As You Go** (☰ → Billing & Cost Management → *Upgrade and Manage
   Payment*). You still pay $0 inside the Always Free limits, but Oracle stops reclaiming idle
   servers (a quiet reading app can look idle) and capacity errors become rarer. Approval can take up
   to a day.
9. **Create a budget alert:** ☰ → Billing & Cost Management → **Budgets** → Create Budget, amount
   **$1**, alert at 100% to your email.

## 2. Create the server

1. ☰ → **Compute** → **Instances** → **Create instance**. Name it `athenaeum`.
2. **Image:** *Change image* → **Canonical Ubuntu 24.04**.
3. **Shape:** *Change shape* → **Ampere** → **VM.Standard.A1.Flex**, **2 OCPUs and 12 GB memory**.
   Check that it says *Always Free-eligible*, and don't go over the current Always Free allowance.
4. **Networking:** *Create new virtual cloud network* and *Create new public subnet*, with
   **Automatically assign public IPv4 address** on.
5. **SSH keys:** *Generate a key pair for me* → **Save private key**. Don't lose this file: it's the
   only way into the server.
6. **Boot volume:** *Specify a custom boot volume size* → **150 GB** (the database and backups live
   here; up to 200 GB is free in total).
7. **Create**. When the status is **Running**, copy the **Public IP address**.

**"Out of capacity for shape VM.Standard.A1.Flex"?** Try another availability domain, try 1 OCPU and
6 GB (enough for this app), or retry later.

## 3. Open ports 80 and 443 in Oracle's network

1. On the instance page, click the **subnet** → **Security Lists** → **Default Security List**.
2. **Add Ingress Rules**: source `0.0.0.0/0`, TCP, destination port **80**; *+ Another ingress
   rule*: source `0.0.0.0/0`, TCP, port **443**. Save.
3. Optional: edit the existing port 22 (SSH) rule so its source is only your home IP.

## 4. Get a free address (DuckDNS)

1. Sign in at **duckdns.org**, type a subdomain and click **add domain**.
2. Paste the server's public IP into **current ip** → **update ip**. The IP doesn't change unless you
   delete the server.
3. Your address is `<your-subdomain>.duckdns.org`.

## 5. Set up the server

On your PC (PowerShell), move the key to `~\.ssh\oracle.key` and lock it down, since Windows' SSH
refuses keys other users can read:

```powershell
icacls $HOME\.ssh\oracle.key /inheritance:r
icacls $HOME\.ssh\oracle.key /grant:r "$($env:USERNAME):R"
ssh -i $HOME\.ssh\oracle.key ubuntu@<server-ip>     # answer "yes" to the fingerprint question
```

On the server:

```bash
# Update and reboot (reconnect after a minute)
sudo apt update && sudo apt upgrade -y && sudo reboot
```

```bash
# Oracle's Ubuntu image has its own firewall that blocks 80/443 even after step 3
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save

# Docker, usable by the ubuntu user
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit
```

Reconnect, check `docker compose version` prints a version, then:

```bash
git clone https://github.com/Chr1sLow/Athenaeum.git
cd Athenaeum
cp .env.example .env
openssl rand -hex 24      # copy this: it's the database password
nano .env                 # save with Ctrl+O, Enter; quit with Ctrl+X
```

Set these in `.env`:

| Setting | Value |
|---|---|
| `POSTGRES_PASSWORD` | the random value (also replace `change-me` inside `DATABASE_URL`) |
| `DOMAIN` | `<your-subdomain>.duckdns.org` |
| `APP_ORIGIN` | `https://<your-subdomain>.duckdns.org` |
| `ALLOW_SIGNUP` | `true` for now |
| `TRUST_PROXY` | `true` |

`DATABASE_URL`'s host doesn't matter here: `docker-compose.prod.yml` points it at the `db`
container.

Start everything:

```bash
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml logs -f
```

The first start takes 3–5 minutes (install, client build, migrations, certificate). When the server
is listening and Caddy reports `certificate obtained`, press Ctrl+C. That only closes the log view.

## 6. First launch

1. Open `https://<your-subdomain>.duckdns.org` and **create your account**.
2. **Close signups:** `nano .env`, set `ALLOW_SIGNUP=false`, then
   `docker compose -f docker-compose.prod.yml up -d`.
3. Optional, to use `/admin`:
   ```bash
   docker compose -f docker-compose.prod.yml exec db psql -U athenaeum -c "update users set is_admin = true where email = 'you@example.com';"
   ```
4. Upload a large book to check big uploads get through.
5. **iPhone:** open the address in **Safari** → **Share** → **Add to Home Screen** → **Add**. Open it
   from the icon and sign in once. Home screen apps keep their own cookies, separate from Safari, and
   stay signed in as long as you open them at least once every 30 days.

---

## Updating

Commit and push on your PC, then on the server:

```bash
cd ~/Athenaeum && ./deploy.sh
```

It pulls, then restarts the app, which reinstalls packages, rebuilds the client and applies any new
migrations (2–4 minutes). Changes to `docker-compose.prod.yml` are picked up too. Caddy only reads
`Caddyfile` when it starts, so after changing that, also run
`docker compose -f docker-compose.prod.yml restart caddy`.

## Backups

Dumps land in `~/Athenaeum/backups/` daily (last 7 kept). Every month or so, copy them to your PC in
case the server is lost:

```powershell
scp -i $HOME\.ssh\oracle.key -r ubuntu@<server-ip>:Athenaeum/backups .
```

To restore one (this replaces the current data):

```bash
docker compose -f docker-compose.prod.yml exec -T db pg_restore -U athenaeum -d athenaeum --clean --if-exists < backups/athenaeum-YYYY-MM-DD.dump
```

## Upkeep and troubleshooting

- Ubuntu security updates install automatically. Every few months run `sudo apt upgrade` and reboot;
  the containers come back on their own (`restart: unless-stopped`).
- On the plain free plan (no Pay As You Go), watch your email for Oracle idle or reclaim notices.
- Logs: `docker compose -f docker-compose.prod.yml logs -f app` (or `caddy`, `db`, `backup`).
- **Site doesn't load at all:** check both firewalls (step 3 and the `iptables` commands), and that
  DuckDNS shows the server's current IP.
- **Caddy can't get a certificate:** ports 80/443 aren't reachable from the internet yet, or `DOMAIN`
  is wrong. Caddy keeps retrying, so fix it and wait.
- **Can't sign in / every action fails with 403:** `APP_ORIGIN` must exactly match the address in the
  browser, including `https://`.
