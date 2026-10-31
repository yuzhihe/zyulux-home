# zyulux-home

Personal homepage served at https://zyulux.com.

Single static page (`index.html` + `assets/`), no build step. Hosted on AWS Amplify (us-west-2), connected to this repo: anything merged into `master` deploys to production automatically.

## Hosting

- Amplify app `d20vfoli9q7ahl` (us-west-2), branch `master` = production, auto-build on push.
- Domain: `zyulux.com` (apex) and `www.zyulux.com` (301 to apex). DNS is on Cloudflare (DNS only, not proxied).
