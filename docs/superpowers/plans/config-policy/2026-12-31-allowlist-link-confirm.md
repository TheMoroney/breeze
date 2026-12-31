# Confirm before a default-deny allowlist reaches devices (#3381)

## Goal

Build option A from the roadmap decision on #3381 (2026-09-22): before an allowlist
with `allowUnknown: false` is put into force on devices through a Configuration
Policy, show a confirmation with the affected-device count. The linking flow stays
as it is.

The config-policy UX reshape (#12461) left this rule to #3381 and provides the
place (staged Apply, reach line, Activate) and the number (reach, Apply dry run).

## When the dialog appears

All of these are true:

- the software policy in effect on the Configuration Policy (own link, else the
  parent's) is active, `mode: allowlist`, `allowUnknown` not `true`;
- the action puts it in front of devices;
- the device count is above zero, or cannot be read.

## What it says

| Software policy | Text | Confirm |
|---|---|---|
| Enforce and auto-uninstall on | Software not on this list **will be uninstalled** from up to N devices. | Typed count at 10 or more (`TypedCountConfirm`) |
| Otherwise | Software not on this list will be **reported as unauthorized** on up to N devices. Nothing is removed automatically. | One click |

Both name the software policy and say how many titles it allows. "Up to" because a
higher-precedence policy, or a child with its own link, can win on some devices.
A partial reach reads "at least N". If the count cannot be read, the dialog says
so and Confirm stays disabled, with Retry.

## Where it appears

| # | Action | Count | File |
|---|---|---|---|
| 1 | Save on the Software Policy feature tab | page reach (`saveReach`) | `SoftwarePolicyTab.tsx` |
| 2 | Apply in the Applies-to drawer, active policy | dry run `delta.added` | `AppliesToPanel.tsx` |
| 3 | Activate (drawer, header and list row menu) | direct plus through-children reach | `AppliesToPanel.tsx`, `PolicyStateActions.tsx` |
| 4 | Remove / Reset to parent that brings the parent's allowlist back | page reach | `FeatureTabShell.tsx` (added to its existing confirm) |
| 5 | Approve in Software Inventory, when it would create the organization-wide assignment | new read, below | `policyListActions.tsx` |

Row 5 is the path in the original report: the first Approve creates the Default
Allowlist and assigns it to the whole organization.

## Design

- **One component and one hook.** `software/AllowlistReachConfirm.tsx` renders the
  dialog. `useAllowlistInForce(softwarePolicyId)` reads
  `GET /software-policies/:id` and answers: not a default-deny allowlist, detect
  only, or uninstalls. A failed read is treated as uninstalls.
- **One new read.** `GET /software-inventory/approve/impact` returns
  `{ willAssignOrganization, deviceCount }` for the caller's organization, reusing
  the lookup `ensureDefaultConfigPolicyLink` already does. Same permission and
  site narrowing as Approve. It writes nothing.
- **No migration, no new table, no change to any write route.** The server already
  requires `devices.execute` and MFA when a write brings an uninstalling allowlist
  into force (`automaticSoftwareChangeGate.ts`). This adds the warning a person
  sees; it is not a new permission boundary.

## Not included

- API clients and AI tools: they have their existing gates and approvals.
- Turning on enforce or auto-uninstall on an already linked allowlist
  (`PolicyForm`). Same risk, different action from the one #3381 decided.
- Changing the `allowUnknown` default.
- A list of the titles that would be removed.

## Questions for the maintainer

1. **Detect-only allowlists:** confirm them too (planned, lighter text), or only
   ones that uninstall?
2. **"Fleet-wide":** planned as any count above zero, with the typed count from 10.
   Do you want a higher threshold instead?
3. **Inventory Approve (row 5):** include it (planned), or keep this to the
   Configuration Policy screens?
4. **Enforcement toggle in `PolicyForm`:** separate issue, or add it here?

## Tasks

- [ ] `useAllowlistInForce` and `AllowlistReachConfirm`, with tests.
- [ ] Feature tab Save (row 1).
- [ ] Applies-to Apply and Activate (rows 2 and 3).
- [ ] Header and list-row Activate (row 3).
- [ ] Remove / Reset to parent (row 4).
- [ ] Impact read and its tests; Inventory Approve, single and bulk (row 5).
- [ ] Strings in all locales.
- [ ] Release-notes draft line; docs page if one describes linking.

## Tests

- Dialog appears for each row above; Cancel sends no write.
- No dialog for a blocklist, an `allowUnknown: true` allowlist, an inactive
  software policy, or zero devices.
- Child policy inheriting the parent's link gets the dialog.
- Typed count only when it uninstalls and the count is 10 or more.
- Failed reads disable Confirm or take the stronger wording, never skip the dialog.
- Impact read: missing link, missing assignment, already assigned, site-restricted
  caller, other organization refused.
- `no-silent-mutations` still passes.
