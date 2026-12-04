# Antigravity task: build the member import bundle (offline only) — v2, Profession List file

You are preparing data for import. Follow every rule exactly. **If a rule does not cover a case, do not guess:
set the field to `null` and add a warning.** Do not invent names, numbers, dates, categories or files.

## Hard limits (do not break any)
1. Source file (read only, never modify): `G:\Work 4\Maheswari Sabha bengaluru Shubham\Maheshwari_Samaj_Members_Profession_List.xlsx`.
   Copy it to `G:\Work 4\Maheswari Sabha bengaluru Shubham\import-work\source-copy.xlsx` (overwrite the old copy) and read ONLY the copy.
2. Before starting, DELETE the leftover folder `G:\Work 4\Maheswari Sabha bengaluru Shubham\import-work\bundle\` from the earlier stopped run
   (it is your own old output). Delete nothing else.
3. Do NOT modify, rename, move or delete anything on the USB drive `H:\`. Read only.
4. Write outputs ONLY under `G:\Work 4\Maheswari Sabha bengaluru Shubham\import-work\bundle\` (outside the git repo — it contains personal data).
   The only file you may create inside the repo is `scripts/import-members/build-bundle.mjs` (code only, no data; overwrite if it exists).
5. Do NOT touch any other app code, the database, `.env` files, the server, git (no commits), or install packages.
   Use `exceljs` and `sharp` from the repo's `node_modules`; run from the repo root: `node scripts/import-members/build-bundle.mjs`.
6. No network. Never print personal data in chat (names, phones, emails, addresses). Report counts and member IDs only.

## Input
- Sheet **`Members List`** only (ignore `Legend`). Header is row 1. Skip rows where `Member ID` is empty.
- Expected: **1,361** rows with a Member ID. If different, stop and report.
- Columns: `S.No, Member ID, Zone, Title, Member Name, Main Category, Segment, Sub-Category, Occupation (as given), Member Type,
  Father / Husband Name, Spouse, Mobile, Alternate Mobile, Email, Residential Address, Res. City, Res. PIN, Office / Company & Address,
  Office City, Office PIN, Res. Phone, Office Phone, Date of Birth, Anniversary, Spouse DOB, Blood Group, Spouse Blood Group, Native Place, Website, Remarks`.
- Read rich text / hyperlink / formula result as plain text; trim; collapse repeated spaces; "" = empty.

## Member ID → `memberId`
Normalise: uppercase; take leading letters; in the rest replace letter `O` with digit `0`; keep digits only; parse integer; output `LETTERS-NNN`
(zero-pad to 3; keep more digits if > 999). Examples: `A-001`→`A-001`, `B127`→`B-127`, `B- 209`→`B-209`, `K-O11`→`K-011`.
**Duplicates:** if two rows normalise to the same memberId (known case: `B-209`, S.No 1345 and 1355), EXCLUDE ALL of those rows from
`members.json` and list them in the report as `duplicate_member_id` with their S.No. Do not pick one. Expected after exclusion: 1,359 members.

## Photos (same as before)
- `H:\Maheshwari Samaj BLR 2025\Members Photos\FINAL\` = main set (files directly inside; ignore subfolders).
- `H:\Maheshwari Samaj BLR 2025\Members Photos\PHOTOS IN WA CORRECTIONS\` = **overrides FINAL** for the same member.
- Ignore all other folders, but list the file names in `New Members` in the report.
- Extensions `.jpg .jpeg .png` (any case). Match key = same normalisation as Member ID applied to the file name without extension.
- Two files in the SAME folder with the same key → use neither from that folder; warning `duplicate_photo_key`.
- sharp: `.rotate()` → fit inside 600×600, never enlarge → JPEG quality 80, mozjpeg, no metadata → `bundle/photos/<memberId>.jpg`.
  On failure skip with warning `photo_unreadable`.

## Field rules (per row)
- `sno` = `S.No` text; `memberIdRaw` = original `Member ID`.
- `zone`: `Zone` case-insensitive in `North, South, East, West, Central` → output that exact spelling; else null + `unknown_zone`.
- `memberType`: `Member Type` uppercase in `LM, AM, PM, HM`; else null + `unknown_member_type`.
- `head.title`: `Title` `SRI`→`Shri`, `SMT`→`Smt`, `DR.`/`DR`→`Dr`; else null.
- Name from `Member Name`:
  - If it contains text in parentheses, remove the parentheses part from the name and put its inner text in `head.nameNote` (else null).
  - Title Case each word of what remains (keep initials like `R.K.` as `R.K.`). `head.surname` = last word; `head.firstName` = the words before it
    (if only one word: firstName = that word, surname = null + warning `no_surname`). `head.fullName` = firstName + " " + surname (or firstName).
- `Father / Husband Name`: it starts with `S/o` or `W/o`. `head.relationNote` = that prefix as written (`S/o`/`W/o`);
  `head.gender` = `S/o`→`MALE`, `W/o`→`FEMALE`; `head.fatherOrHusbandName` = the text after the prefix, trimmed (null if empty).
  If no recognised prefix: relationNote/gender null + warning `unknown_relation`, fatherOrHusbandName = whole text.
- Mobiles (`Mobile`→`head.mobile`, `Alternate Mobile`→`head.altMobile`): digits only; 12 digits starting `91` → drop `91`; 11 digits starting `0` → drop `0`;
  valid only if exactly 10 digits starting 6–9; else null + `invalid_mobile` / `invalid_alt_mobile`.
- Duplicate `head.mobile` across rows: keep on the first row (lowest S.No); later rows get `head.mobile` = null,
  `head.mobileDuplicateOf` = first row's memberId, warning `duplicate_mobile`.
- `head.email`: lowercase; valid if `^[^\s@]+@[^\s@]+\.[^\s@]+$`; else null + warning.
- Dates (`Date of Birth`→`head.dob`, `Anniversary`→`head.anniversary`, `Spouse DOB`→`spouse.dob`): `day-month`, no year, may end with a stray `-`
  (e.g. `24-07`, `2-12`, `12-05-`). Strip a trailing `-`, then output `{ "day": n, "month": n }`. Valid only if month 1–12 and the day exists in that month
  (Feb ≤ 29). A real Excel date → use its day and month only. Never invent a year. Otherwise null + `invalid_date`.
- Blood groups (`Blood Group`→`head.bloodGroup`, `Spouse Blood Group`→`spouse.bloodGroup`): uppercase, remove spaces; `+VE`→`+`, `-VE`→`-`;
  valid `A+ A- B+ B- O+ O- AB+ AB-`; empty → null (no warning); other → null + warning.
- `head.nativePlace` = `Native Place` Title Case or null. `head.residencePhone` = digits of `Res. Phone` or null; `officePhone` = digits of `Office Phone` or null.
- `profession`: `{ "category": Main Category, "segment": Segment, "subCategory": Sub-Category, "occupation": Occupation (as given),
  "guessed": true if Remarks contains "Guessed" (case-insensitive) else false }`. Keep category texts exactly as written (they come from the Legend).
  Empty values → null. `Not Specified` stays as the text `Not Specified`.
- `website`: `Website` text or null.
- `spouse`: only if `Spouse` is not empty. Title Case it. If ONE word: `spouse.firstName` = it, `spouse.fullName` = it + " " + head.surname (or just it if no surname).
  If several words: `spouse.fullName` = as written (Title Case), `spouse.firstName` = all words except the last.
  `spouse.gender` = opposite of head.gender (null if unknown); `spouse.dob`, `spouse.bloodGroup` as above. No spouse → `spouse` = null.
- `address`: split `Residential Address` on commas into trimmed parts; drop a part that only repeats city and pin (`^bengaluru\s*[-–]?\s*\d{6}$`, case-insensitive);
  `address.lines` = remaining parts in order; `address.city` = `Res. City` Title Case; `address.pincode` = `Res. PIN` if exactly 6 digits else null + warning;
  `address.state` = `Karnataka` when city is Bengaluru/Bangalore, else null.
- `office`: same splitting for `Office / Company & Address` → `{ lines, city: Office City, pincode: Office PIN (6 digits or null) }`, or null if all empty.
- `photo`: `{ "source": "FINAL" | "CORRECTIONS", "file": "<original file name>", "output": "photos/<memberId>.jpg", "bytes", "width", "height" }` or null.
- `warnings`: array of `{ "code", "field" }`.

## Outputs (under `import-work\bundle\`)
1. `members.json` — array in S.No order with exactly the fields above
   (`sno, memberId, memberIdRaw, zone, memberType, head{title, firstName, surname, fullName, nameNote, gender, relationNote, fatherOrHusbandName, mobile, mobileDuplicateOf?, altMobile, email, dob, anniversary, bloodGroup, nativePlace, residencePhone}, officePhone, spouse, address, office, profession, website, photo, warnings`).
2. `photos\` — processed JPEGs.
3. `summary.json` — `{ sourceRows, excludedDuplicateIdRows, members, withSpouse, photos: { FINAL, CORRECTIONS, missing }, memberTypes, zones,
   professionCategories: {...counts}, professionGuessed, validMobiles, duplicateMobiles, invalidMobiles, invalidDates, warningsByCode }`.
4. `report.md` — the summary in words, plus ID-only lists: excluded duplicate IDs (with S.No), members without photo, photo files matching no member,
   invalid mobiles, duplicate mobiles (ID pairs), invalid dates, unknown zones/types/relations, `New Members` folder file names.

## Done means
- Run the script twice; `members.json` and `summary.json` are byte-identical both times.
- `sourceRows` = 1361, `members` = 1359, every memberId unique.
- Paste ONLY `summary.json` and the counts section of `report.md`. Do not paste members.json. Do not commit.
