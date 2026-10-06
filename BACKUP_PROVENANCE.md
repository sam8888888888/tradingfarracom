# Trading Center — Live Source Snapshot

Private source backup of the Command Center build context associated with the running production container.

- Source checkout: `/home/rena/cc-app/command-center` on the server
- Branch and commit: `main` / `6a825aeb3e6b761210c0494910b706f52ddab714`
- Checkout status at capture: clean
- Runtime container: `coblai-command-center`
- Runtime image: `sha256:3d1835d29bfd9385fc6d22fabe60081c722cef01082e5f806dcd547edcef7bc3`
- Runtime project working directory points to the source checkout above; the live app route manifest matches the source route inventory.

The container image contains Next.js standalone build output, not the original source tree, and does not embed a Git revision. This backup therefore preserves the clean server-side build-context snapshot associated with the live image; exact source-to-image byte provenance is not cryptographically recorded.

Excluded intentionally: `.env` values and other credentials, `/app/data` runtime volume, generated `.next` output, `node_modules`, logs/backups, and the `docs/` directory (not present in the production image and not referenced by application source). `.env.example` is retained as a placeholder template only.

This repository is a source snapshot, not a database, runtime-volume, or Docker-image export. Do not deploy it to `tradingcenter.site`; any future redesign must use a separate staging/deployment target.
