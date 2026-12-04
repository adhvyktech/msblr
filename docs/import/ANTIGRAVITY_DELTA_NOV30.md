# Antigravity task: delta bundle from the 30-Nov file (12 new members + 1 email change)

Same discipline as `docs/import/ANTIGRAVITY_MEMBER_IMPORT.md` (v2): **if a rule does not cover a case, set null and add a warning — never guess.**
Read that file's "Field rules" section first; the OUTPUT format is exactly the same. Only the INPUT columns differ (mapping below).

## Hard limits
1. Read only (never modify): `G:\Work 4\Maheswari Sabha bengaluru Shubham\UPGRADE DATA FILE UP TO 30TH NOV.2026.xlsx`
   and `G:\Work 4\Maheswari Sabha bengaluru Shubham\Maheshwari_Samaj_Members_Profession_List.xlsx`.
   Copy the 30-Nov file to `import-work\nov30-copy.xlsx` and read the copy.
2. Write outputs ONLY under `G:\Work 4\Maheswari Sabha bengaluru Shubham\import-work\delta-nov30\`.
   The only repo file you may create: `scripts/import-members/build-delta-nov30.mjs` (code only). You may import helper functions
   from `scripts/import-members/build-bundle.mjs` only if it already exports them; do NOT edit `build-bundle.mjs`.
3. `H:\` is read only. No app code, DB, server, git commits, package installs or network. Never print personal data in chat.

## Which rows
Sheet `MASTER DATA` of the 30-Nov copy. Process ONLY these 12 member IDs (after the usual ID normalisation):
`M-274, M-275, M-276, S-176, S-177, C-043, C-044, Z-005, B-213, M-277, S-178, M-278`.
- Each must appear exactly once in the 30-Nov file → else stop and report.
- None of them may exist in the Profession List file (sheet `Members List`, column `Member ID`) → else stop and report.

## Column mapping (30-Nov `MASTER DATA` → output field)
| Output field | 30-Nov column |
|---|---|
| memberIdRaw / memberId | `NEW Mid` |
| sno | `SNO` |
| zone | `NEW ZONE` |
| memberType | `M_TYPE` |
| head.title | `MR` (SRI→Shri, SMT→Smt, DR./DR→Dr) |
| head.firstName / surname | `FIRSTNAME` / `SURNAME` (Title Case each; fullName = firstName + " " + surname; nameNote = null) |
| head.relationNote / gender | `S/WO` (`S/o`→MALE, `W/o`→FEMALE) |
| head.fatherOrHusbandName | `FATHER NAME` (as written, null if empty) |
| spouse | `SPOUSE` (same spouse rules as v2) ; spouse.dob ← `Sp_DOB` ; spouse.bloodGroup ← `Bgr-S` |
| head.mobile / altMobile | `MOBILEWA` / `CELL_2` |
| head.email | `EMAIL` |
| head.dob / anniversary | `Mem_DOB` / `Mem_Anni` |
| head.bloodGroup | `Bgr` |
| head.nativePlace | `Native` |
| head.residencePhone / officePhone | `R_Tel` / `O_Tel` |
| address.lines | `R_ADD_1`..`R_ADD_5` non-empty, drop a pure "Bengaluru - 560xxx" line ; city ← `R_CITY` ; pincode ← `R_PIN` ; state: `Kar`/`KA`/`Karnataka` → `Karnataka` else as written |
| office | `O_ADD_1`..`O_ADD_5`, `O_CITY`, `O_PIN` (null if all empty) |
| profession | `{ category: null, segment: null, subCategory: null, occupation: <Occupation>, guessed: false }` |
| website | `WEB` (null if empty) |
| joiningYear | `JOINING YR` as text (null if empty) — extra field, keep it |

Duplicate-mobile rule: also check each new member's mobile against ALL mobiles in the Profession List file; if it already belongs to
another member, set `head.mobile` = null, `head.mobileDuplicateOf` = that memberId, warning `duplicate_mobile`.

Photos: look for each ID in `FINAL\` and `PHOTOS IN WA CORRECTIONS\` exactly as in v2 (corrections override). If none, `photo` = null
(expected: none exist). Processed photos go to `delta-nov30\photos\`.

## Email update for K-089
Read K-089's email from both files (Profession List `Email`, 30-Nov `EMAIL`), validate the new one with the v2 email rule.
Write `delta-nov30\updates.json`:
`[ { "memberId": "K-089", "field": "head.email", "oldValue": "<old>", "newValue": "<new or null if invalid>", "valid": true|false } ]`
(These values are personal data — keep them only in the file; do not print them in chat.)

## Outputs (`import-work\delta-nov30\`)
- `members.json` — array of the 12 rows, same field shape as v2 plus `joiningYear`.
- `photos\` (likely empty), `updates.json`, `summary.json` `{ rows: 12, withSpouse, photos, memberTypes, zones, warningsByCode, emailUpdateValid }`.

## Done means
Run twice → identical output. Paste ONLY `summary.json` and the list of warnings as `memberId: code` (no names/phones/emails). Do not commit.
