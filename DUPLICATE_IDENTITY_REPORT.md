# WorkSphere — Existing Data Duplicate Identity Report

Generated during Phase 1 database inspection prior to enabling global email & mobile uniqueness constraints.

## Summary of Findings
- **Users inspected**: `2` (`admin.worksphere@gmail.com`, `dhinesh@imaginetventures.com`)
- **Employees inspected**: `3` (`dhinesh@imaginetventures.com`, `sathish@imaginetventures.com`, `daniel@imaginetventures.com`)

## 1. Duplicate Mobile Numbers Found
| Normalized Phone (E.164) | Collection | Document ID | Name / Email | Action Required |
| --- | --- | --- | --- | --- |
| `+917812399078` (`7812399078`) | `employees` | `6b09649493109c86eaa4487b` | `dhinesh@imaginetventures.com` | Keep as primary owner |
| `+917812399078` (`7812399078`) | `employees` | `6b09653a93109c86eaa44880` | `daniel@imaginetventures.com` | **Manual Review Required**: Update Daniel's mobile number to a unique 10-digit number in the Employees UI |

## 2. Shared User & Employee Email (Valid 1-to-1 Link)
| Email | User ID | Employee ID | Status |
| --- | --- | --- | --- |
| `dhinesh@imaginetventures.com` | `6b095af5e024d4c8e1040cba` | `6b09649493109c86eaa4487b` | Same person; linked via `IdentityRegistry` |

## Migration Strategy
- No existing records were deleted or overwritten.
- `IdentityRegistry` (`identity_registry` collection with unique `{ type, value }`) enforces global uniqueness for all new and updated `User` and `Employee` records across both collections.
- Run `npm run db:migrate:identities` in `backend/` to backfill non-conflicting records and log any remaining conflicts.
