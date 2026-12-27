# Changelog

All notable changes to this project are documented here, derived from the
project's merged pull request and release-tag history.

## v0.1.1 — 2026-06-23

- ci: adopt source-leak-gate (#1)
- ci: adopt source-leak-gate (#2)
- chore: add .gitignore (#3)
- Adopt the canonical wp-drupal-assistant wire contract + conformance gate (#4)
- ci: adopt org gates — SHA-pin all uses: refs, bump source-leak-gate to v0.1.0, add actions-pinned + gitignore gate callers (#5)
- chore: keep internal planning notes untracked (#6)
- chore: npm packaging hygiene — files allowlist + source-archive export-ignore (#7)
- ci: adopt the org ui-design-system gate (#8)
- serverEntry cutover: register.ts + deps.ts; settings page drops all @/lib imports (#9)
- chore: Configure Renovate (#10)
- ci(release): grant contents: write + pin reusable workflow to .github HEAD (#12)
- ci: repin reusable release workflow (immutable-safe decoration + corrected build-input provisioning) (#13)
- ci: add truthful-attribution-gate in WARN mode (advisory) (#14)
- ci: adopt the reusable extension->host IoC conformance gate (org-wide rollout) (#15)
- ci: tag-driven GitHub release on v* (#16)
- ci: adopt secret-scan-gate (#17)
- release: wordpress-assistant-connector v0.1.1 (version bump) (#18)

## v0.1.0 — 2026-06-03

- Initial release.

## Unreleased

- Only a site's own organization can register or remove its webhooks. Sites without a stored organization keep their existing behavior.

- docs(readme): expand README to the org standard (#19) (#20)
- fix(ui): shadcn raw-element fixes + ramp ui-gate to error (#21)
- ci: adopt source-leak-gate (#22)
- ci: adopt source-leak-gate (#23)
- ci(ui-gate): re-vendor preset with Block-C (dynamic-import ban) + bump pin to v0.1.1 (#24)
- chore: strip private engineering-tracker refs from public source (#25)
- chore: strip private tracker references from workflow comments (#28)
- chore: backfill cinatra.sdkAbiRange "^2" to connector manifest (#29)
- ci(release): pin reusable-extension-release to gated v0.1.1 (release-approval wall) (#30)
- chore: add cinatra.vendor connector provenance metadata (#31)
- chore(deps): declare cinatra.consumes for closure-gate enrollment (#32)
- Declare WordPress as the paired brand for the connector card’s screen-reader label.

