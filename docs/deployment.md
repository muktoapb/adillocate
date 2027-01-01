# Hosting on Dokploy

Dokploy handles the domain and HTTPS. `compose.yml` starts everything else. Only `adillocate-web` is reachable from outside.

## First deployment

1. Point the domain's DNS record at the Dokploy server, for example `app.your-domain`.
2. In Dokploy, create a **Compose** service of type Docker Compose. Connect this GitHub repository, choose the branch `main` and set the compose path to `./compose.yml`. Turn **Autodeploy** off if you want to choose when a new version goes live.
3. In **Environment**, paste the lines from `.env.example` and fill them in:
   - `POSTGRES_PASSWORD`: letters and digits only. Create it with `openssl rand -hex 24`. The database keeps the first password it was given, so changing this later also needs a change inside the database.
   - `SEED_DEMO=true` adds the demo data, but only to an empty database.
   - `DEMO_PASSWORD`: at least 12 characters. All four demo accounts use it, so keep it private.
4. Under **General**, **Networking**, **Domains**, add your domain for the service `adillocate-web`, container port `80`, with **HTTPS** on and the Let's Encrypt certificate.
5. **Deploy.** The first build takes a few minutes. The app is ready when `https://your-domain/api/health` shows `{"status":"ok"}`.
6. To use the AI model for scores, sign in as the administrator and paste the OpenRouter key in **Settings**. Keys and data on a laptop do not move to the server. Without a key, the formula sets the scores.

Domain changes need a new deployment to take effect. Never use **Deploy with fresh volumes** on the live app: it deletes the database, the files and the backups.

**HTTPS is required.** The sign-in cookie is only sent over HTTPS, so sign-in will not work on a plain `http://` address.

If the server is small, lower `WEB_WORKERS` to 2. The plan's starting size of 2 CPU cores and 4 GB of memory is an estimate and has not been tested.

## Staging

Create a second Compose service in Dokploy from the same repository, with its own domain and its own passwords. Dokploy keeps the volumes separate. Dokploy connects only `adillocate-web`, the service with a domain, to its shared network. In each app's **Networks** card, check that the database and the API are not on `dokploy-network`, so that the two copies cannot reach each other.

## Releasing a new version

1. Deploy to staging and check it.
2. Take a backup of the live app (below).
3. Deploy the same commit to the live app. The database structure is updated automatically before the new server starts.
4. Check `/api/health` and sign in.

To go back, deploy the previous commit. If the new version had changed the database structure, restore the backup too. Make no releases on presentation day.

## Backups

`adillocate-backup` saves the database and uploaded files every night at 02:00 Malaysian time, and keeps 7 days in the `backups` volume.

**These copies are on the same server, so they are lost with it.** Use Dokploy's **Volume backups**, for the service `adillocate-backup` and the `backups` volume, to copy them to S3-compatible storage. Choose a time well after 02:00 Malaysian time.

In the terminal of `adillocate-backup`:

```sh
sh /deploy/backup.sh                       # back up now
ls /backups                                # list the backups
sh /deploy/restore.sh 20261223-180000      # replaces the whole database; stop adillocate-api first
```

To rehearse without touching the live data:

```sh
createdb rehearsal
PGDATABASE=rehearsal sh /deploy/restore.sh 20261223-180000
```

This also puts the uploaded files back over the current ones.

## The presentation backup

Run the same version on a laptop with the steps in `README.md`. Start it once beforehand, because the first start downloads files.
