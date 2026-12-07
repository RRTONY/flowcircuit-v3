# Deploying FlowCircuit v3 (build 8)

FlowCircuit v3 is one Node service with a SQLite file. It needs a host that runs Node and keeps a disk. Netlify, where the v2 site lives, cannot run it.

## Recommended: Render, about 15 minutes
1. Put this folder in a private GitHub repo.
2. In Render, choose New, then Blueprint, then the repo. `render.yaml` sets up a web service with a 1 GB disk mounted at `/data`.
3. In the service's Environment tab, set `ADMIN_KEY` to a long random string. Store it in the password manager and give it only to the study coordinator.
4. Add the custom domain `study.flow.tonygreenberg.com`. In the tonygreenberg.com DNS, add the CNAME record Render shows. HTTPS is automatic.
5. The live v2 site at flow.tonygreenberg.com stays exactly as it is.

Any Node 22 host with a persistent disk also works (Fly.io, Railway, a small VM). Use `npm ci --omit=dev`, then `node server/index.js`, with `PORT`, `DB_PATH` on the disk, `ADMIN_KEY`, and `BASE_PATH=""` to serve at the domain root.

## Before anyone is invited: run the robot against the live site
From any machine with Python 3 and this folder:

    BASE_URL=https://study.flow.tonygreenberg.com ADMIN_KEY=... python3 test/robot/cohort.py --live

It creates a throwaway study and runs 3 robot participants through all of it:
- consent and Standard
- the Mini-IPIP
- a team, with 5 reviewers each
- manager links
- the dashboard and export

It also opens the main screens in a browser (if Playwright is installed). Then it withdraws and deletes the robots and closes the study. It must end with `failures: []`. If it does not, do not send invites.

## Backups
Copy `/data/flowcircuit.db` nightly (Render disk snapshots, or a cron job running `sqlite3 /data/flowcircuit.db ".backup /data/backup-$(date +%F).db"`). Keep 14 days.

## Settings
| Variable | Purpose |
|---|---|
| `ADMIN_KEY` | Turns on `/study-admin`, exports and the psychometrics endpoint. Without it they return 404. |
| `DB_PATH` | The SQLite file, which must be on the persistent disk. |
| `BASE_PATH` | `""` for a domain root. `/flow-circuit` to serve under a path. |
| `PORT` | Set by the host. |
