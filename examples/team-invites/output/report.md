## No-go: rollback plan and owner sign-off hold the launch

![launch readiness 7/10](https://img.shields.io/badge/launch%20readiness-7%2F10%20no--go-red)

**Team invites 2.4.0**, launch Thu 10 Dec 2026, 17:00 UTC, `T-04:18:30` (countdown holding). Launch readiness **7/10**: 7 go, 1 hold, 2 no-go.

| Call | Station | Result | Evidence |
| --- | --- | --- | --- |
| **NO-GO** | Rollback plan | Missing section: owner | `docs/rollback/team-invites.md` |
| **NO-GO** | Owner sign-off | Waiting on @acme/support | `launch/approvals.yml:8`<br>`.github/CODEOWNERS:6` |
| **HOLD** | Support macros | 3 macros, none about "expired" and "seat" | `support/macros/team-invites.md` |
| **GO** | Feature flag | "team\_invites" defined in config/flags.json, default off | `config/flags.json:4` |
| **GO** | Tracking events | All 3 events found in code | `src/invites/invites.ts:9`<br>`src/invites/invites.ts:17` |
| **GO** | Help centre page | docs/team-invites.md, 131 words | `docs/team-invites.md` |
| **GO** | Changelog entry | 2.4.0 entry with 2 items | `CHANGELOG.md:3` |
| **GO** | Tests passing | 14 tests, 0 failures | `test-results/junit.xml` |
| **GO** | No debug logging | No "console.log" in src/invites |  |
| **GO** | Status page note (advisory) | docs/status/team-invites.md exists | `docs/status/team-invites.md` |

### Before launch

- **Rollback plan**: Add "owner" section to docs/rollback/team-invites.md.
- **Owner sign-off**: Get sign-off from @acme/support and record it in launch/approvals.yml.
- **Support macros**: Add a macro covering expired and seat.

<sub>launch-gate 0.1.0: deterministic checks run locally. Part of the PM tools family, github.com/yashkkapilesh/launch-gate</sub>
