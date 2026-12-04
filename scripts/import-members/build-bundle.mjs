import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
console.log('Loading exceljs and sharp...');
const ExcelJS = require('exceljs');
const sharp = require('sharp');
console.log('Modules loaded.');

const SOURCE_XLSX = 'G:\\Work 4\\Maheswari Sabha bengaluru Shubham\\import-work\\source-copy.xlsx';
const BUNDLE_DIR = 'G:\\Work 4\\Maheswari Sabha bengaluru Shubham\\import-work\\bundle';
const PHOTOS_OUT_DIR = path.join(BUNDLE_DIR, 'photos');

const PHOTOS_FINAL_DIR = 'H:\\Maheshwari Samaj BLR 2025\\Members Photos\\FINAL';
const PHOTOS_CORRECTIONS_DIR = 'H:\\Maheshwari Samaj BLR 2025\\Members Photos\\PHOTOS IN WA CORRECTIONS';
const PHOTOS_NEW_MEMBERS_DIR = 'H:\\Maheshwari Samaj BLR 2025\\Members Photos\\New Members';

const VALID_ZONES = new Map([
  ['north', 'North'],
  ['south', 'South'],
  ['east', 'East'],
  ['west', 'West'],
  ['central', 'Central'],
]);
const VALID_MEMBER_TYPES = new Set(['LM', 'AM', 'PM', 'HM']);
const VALID_BLOOD_GROUPS = new Set(['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']);
const PHOTO_EXTS = new Set(['.jpg', '.jpeg', '.png']);
const DAYS_IN_MONTH = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function collapseSpaces(s) {
  return s.replace(/\s+/g, ' ').trim();
}

function cellToText(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val;
  if (typeof val === 'object') {
    if (Array.isArray(val.richText)) {
      return collapseSpaces(val.richText.map((t) => t.text ?? '').join(''));
    }
    if ('result' in val) {
      return cellToText(val.result);
    }
    if ('text' in val) {
      return collapseSpaces(String(val.text ?? ''));
    }
    if ('hyperlink' in val) {
      return collapseSpaces(String(val.text ?? val.hyperlink ?? ''));
    }
  }
  return collapseSpaces(String(val));
}

function normaliseMemberId(raw) {
  const upper = collapseSpaces(String(raw)).toUpperCase();
  const m = upper.match(/^([A-Z]+)(.*)$/);
  if (!m) return null;
  const letters = m[1];
  const rest = m[2].replace(/O/g, '0').replace(/\D/g, '');
  if (!rest) return null;
  const num = parseInt(rest, 10);
  if (!Number.isFinite(num)) return null;
  const padded = num < 1000 ? String(num).padStart(3, '0') : String(num);
  return `${letters}-${padded}`;
}

function titleCaseWord(word) {
  if (!word) return '';
  // Keep initials like R.K. or R.K or A.P.J. uppercase
  if (/^(?:[A-Za-z]\.)+[A-Za-z]?$/.test(word)) {
    return word.toUpperCase();
  }
  // Handle hyphenated words
  if (word.includes('-')) {
    return word.split('-').map(titleCaseWord).join('-');
  }
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function titleCase(str) {
  const s = collapseSpaces(str);
  if (!s) return '';
  return s.split(' ').map(titleCaseWord).join(' ');
}

function parseTitle(raw) {
  const u = collapseSpaces(raw).toUpperCase();
  if (u === 'SRI' || u === 'SRI.') return 'Shri';
  if (u === 'SMT' || u === 'SMT.') return 'Smt';
  if (u === 'DR' || u === 'DR.') return 'Dr';
  return null;
}

function parseMobile(raw, field, warnings) {
  const text = typeof raw === 'string' ? raw : '';
  if (!text) return null;
  let digits = text.replace(/\D/g, '');
  if (!digits) {
    warnings.push({ code: field === 'head.mobile' ? 'invalid_mobile' : 'invalid_alt_mobile', field });
    return null;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (/^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  warnings.push({ code: field === 'head.mobile' ? 'invalid_mobile' : 'invalid_alt_mobile', field });
  return null;
}

function parseDayMonth(rawVal, field, warnings) {
  if (rawVal === null || rawVal === undefined || rawVal === '') return null;
  if (rawVal instanceof Date) {
    if (Number.isNaN(rawVal.getTime())) {
      warnings.push({ code: 'invalid_date', field });
      return null;
    }
    return { day: rawVal.getUTCDate(), month: rawVal.getUTCMonth() + 1 };
  }
  let text = typeof rawVal === 'string' ? rawVal : cellToText(rawVal);
  if (text instanceof Date) {
    return { day: text.getUTCDate(), month: text.getUTCMonth() + 1 };
  }
  text = String(text).trim();
  if (!text) return null;
  // Strip trailing '-'
  text = text.replace(/-+$/, '').trim();
  const m = text.match(/^(\d{1,2})-(\d{1,2})$/);
  if (!m) {
    warnings.push({ code: 'invalid_date', field });
    return null;
  }
  const day = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  if (month < 1 || month > 12 || day < 1 || day > DAYS_IN_MONTH[month]) {
    warnings.push({ code: 'invalid_date', field });
    return null;
  }
  return { day, month };
}

function parseBloodGroup(raw, field, warnings) {
  if (!raw) return null;
  const cleaned = raw
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/POSITIVE/g, '+')
    .replace(/NEGATIVE/g, '-')
    .replace(/\+VE/g, '+')
    .replace(/-VE/g, '-');
  if (VALID_BLOOD_GROUPS.has(cleaned)) return cleaned;
  warnings.push({ code: 'invalid_blood_group', field });
  return null;
}

function splitAddressLines(raw) {
  if (!raw) return [];
  return raw
    .split(',')
    .map((p) => collapseSpaces(p))
    .filter((p) => p.length > 0 && !/^bengaluru\s*[-–]?\s*\d{6}$/i.test(p));
}

function digitsOrNull(raw) {
  if (!raw) return null;
  const d = raw.replace(/\D/g, '');
  return d.length > 0 ? d : null;
}

function scanPhotoFolder(dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const byKey = new Map();
  const files = [];
  for (const ent of entries) {
    if (!ent.isFile()) continue;
    const ext = path.extname(ent.name).toLowerCase();
    if (!PHOTO_EXTS.has(ext)) continue;
    const base = path.basename(ent.name, path.extname(ent.name));
    const key = normaliseMemberId(base);
    files.push({ name: ent.name, fullPath: path.join(dirPath, ent.name), key });
    if (key) {
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push({ name: ent.name, fullPath: path.join(dirPath, ent.name) });
    }
  }
  const usable = new Map();
  const duplicateKeys = new Set();
  for (const [key, list] of [...byKey.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (list.length > 1) {
      duplicateKeys.add(key);
    } else {
      usable.set(key, list[0]);
    }
  }
  const unmatchedKeys = files.filter((f) => !f.key).map((f) => f.name).sort();
  return { usable, duplicateKeys, unmatchedKeys, allFiles: files };
}

async function main() {
  if (!fs.existsSync(SOURCE_XLSX)) {
    throw new Error(`Missing source copy: ${SOURCE_XLSX}`);
  }
  fs.mkdirSync(PHOTOS_OUT_DIR, { recursive: true });

  console.log('Reading workbook...');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(SOURCE_XLSX);
  console.log('Workbook loaded.');
  const ws = wb.getWorksheet('Members List');
  if (!ws) throw new Error('Worksheet "Members List" not found');

  const headerMap = new Map();
  ws.getRow(1).eachCell((cell, colNumber) => {
    const name = collapseSpaces(String(cell.value ?? ''));
    if (name) headerMap.set(name, colNumber);
  });

  const requiredCols = [
    'S.No', 'Member ID', 'Zone', 'Title', 'Member Name', 'Main Category', 'Segment',
    'Sub-Category', 'Occupation (as given)', 'Member Type', 'Father / Husband Name',
    'Spouse', 'Mobile', 'Alternate Mobile', 'Email', 'Residential Address', 'Res. City',
    'Res. PIN', 'Office / Company & Address', 'Office City', 'Office PIN', 'Res. Phone',
    'Office Phone', 'Date of Birth', 'Anniversary', 'Spouse DOB', 'Blood Group',
    'Spouse Blood Group', 'Native Place', 'Website', 'Remarks',
  ];
  for (const col of requiredCols) {
    if (!headerMap.has(col)) throw new Error(`Missing expected column: ${col}`);
  }

  const getRaw = (row, colName) => row.getCell(headerMap.get(colName)).value;
  const getText = (row, colName) => {
    const v = cellToText(getRaw(row, colName));
    return v instanceof Date ? '' : v;
  };

  // Collect source rows with non-empty Member ID
  const rawRows = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const memberIdRaw = getText(row, 'Member ID');
    if (!memberIdRaw) continue;
    const memberId = normaliseMemberId(memberIdRaw);
    if (!memberId) {
      throw new Error(`Could not normalise Member ID on row ${r}: "${memberIdRaw}"`);
    }
    rawRows.push({ rowNum: r, row, sno: getText(row, 'S.No'), memberIdRaw, memberId });
  }

  const sourceRows = rawRows.length;
  if (sourceRows !== 1361) {
    throw new Error(`Expected 1361 source rows with Member ID, got ${sourceRows}`);
  }

  // Detect duplicate memberIds and exclude ALL of them
  const idCounts = new Map();
  for (const item of rawRows) {
    idCounts.set(item.memberId, (idCounts.get(item.memberId) ?? 0) + 1);
  }
  const duplicateIdSet = new Set(
    [...idCounts.entries()].filter(([, c]) => c > 1).map(([id]) => id),
  );
  const excludedDuplicateIdRows = rawRows
    .filter((r) => duplicateIdSet.has(r.memberId))
    .map((r) => ({ memberId: r.memberId, memberIdRaw: r.memberIdRaw, sno: r.sno }));

  const keptRows = rawRows
    .filter((r) => !duplicateIdSet.has(r.memberId))
    .sort((a, b) => {
      const na = Number(a.sno);
      const nb = Number(b.sno);
      if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
      return a.sno.localeCompare(b.sno);
    });

  // Scan photo folders
  console.log('Scanning photo folders...');
  const finalScan = scanPhotoFolder(PHOTOS_FINAL_DIR);
  const corrScan = scanPhotoFolder(PHOTOS_CORRECTIONS_DIR);
  console.log(`Scanned FINAL=${finalScan.allFiles.length}, CORRECTIONS=${corrScan.allFiles.length}`);
  const newMembersFiles = fs
    .readdirSync(PHOTOS_NEW_MEMBERS_DIR, { withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));

  const keptMemberIds = new Set(keptRows.map((r) => r.memberId));
  const unmatchedPhotoFiles = [];
  for (const f of finalScan.allFiles) {
    if (!f.key || !keptMemberIds.has(f.key)) unmatchedPhotoFiles.push(`FINAL/${f.name}`);
  }
  for (const f of corrScan.allFiles) {
    if (!f.key || !keptMemberIds.has(f.key)) unmatchedPhotoFiles.push(`CORRECTIONS/${f.name}`);
  }
  unmatchedPhotoFiles.sort((a, b) => a.localeCompare(b));

  // Track first-seen valid mobile for duplicate mobile detection
  const firstMobileOwner = new Map();

  // Report & summary trackers
  const membersWithoutPhoto = [];
  const invalidMobiles = [];
  const duplicateMobiles = [];
  const invalidDates = [];
  const unknownZones = [];
  const unknownTypes = [];
  const unknownRelations = [];
  const duplicatePhotoKeysReport = [];
  const photoUnreadableReport = [];

  for (const k of finalScan.duplicateKeys) {
    duplicatePhotoKeysReport.push(`FINAL: ${k}`);
  }
  for (const k of corrScan.duplicateKeys) {
    duplicatePhotoKeysReport.push(`CORRECTIONS: ${k}`);
  }
  duplicatePhotoKeysReport.sort((a, b) => a.localeCompare(b));

  const memberTypes = {};
  const zones = {};
  const professionCategories = {};
  let professionGuessed = 0;
  let withSpouse = 0;
  let validMobiles = 0;
  let duplicateMobileCount = 0;
  let invalidMobileCount = 0;
  let invalidDateCount = 0;
  const photoCounts = { FINAL: 0, CORRECTIONS: 0, missing: 0 };
  const warningsByCode = {};

  const members = [];

  let processedCount = 0;
  for (const item of keptRows) {
    processedCount++;
    if (processedCount % 250 === 0) console.log(`Processed ${processedCount}/${keptRows.length}...`);
    const { row, sno, memberIdRaw, memberId } = item;
    const warnings = [];

    // Zone
    const zoneRaw = getText(row, 'Zone');
    const zone = VALID_ZONES.get(zoneRaw.toLowerCase()) ?? null;
    if (!zone) {
      warnings.push({ code: 'unknown_zone', field: 'zone' });
      unknownZones.push(memberId);
    } else {
      zones[zone] = (zones[zone] ?? 0) + 1;
    }

    // Member Type
    const mTypeRaw = getText(row, 'Member Type').toUpperCase();
    const memberType = VALID_MEMBER_TYPES.has(mTypeRaw) ? mTypeRaw : null;
    if (!memberType) {
      warnings.push({ code: 'unknown_member_type', field: 'memberType' });
      unknownTypes.push(memberId);
    } else {
      memberTypes[memberType] = (memberTypes[memberType] ?? 0) + 1;
    }

    // Head Title
    const title = parseTitle(getText(row, 'Title'));

    // Member Name
    let nameRaw = getText(row, 'Member Name');
    let nameNote = null;
    const parenMatch = nameRaw.match(/\(([^)]*)\)/);
    if (parenMatch) {
      const inner = collapseSpaces(parenMatch[1]);
      nameNote = inner || null;
      nameRaw = collapseSpaces(nameRaw.replace(/\([^)]*\)/g, ' '));
    }
    const nameWords = nameRaw ? titleCase(nameRaw).split(' ').filter(Boolean) : [];
    let firstName = '';
    let surname = null;
    if (nameWords.length === 1) {
      firstName = nameWords[0];
      warnings.push({ code: 'no_surname', field: 'head.surname' });
    } else if (nameWords.length > 1) {
      surname = nameWords[nameWords.length - 1];
      firstName = nameWords.slice(0, -1).join(' ');
    }
    const fullName = surname ? `${firstName} ${surname}` : firstName;

    // Father / Husband Name & gender
    const fatherRaw = getText(row, 'Father / Husband Name');
    let relationNote = null;
    let gender = null;
    let fatherOrHusbandName = null;
    if (fatherRaw) {
      const relMatch = fatherRaw.match(/^(S\/o|W\/o)\b\s*(.*)$/i);
      if (relMatch) {
        relationNote = relMatch[1];
        gender = relationNote.toLowerCase() === 's/o' ? 'MALE' : 'FEMALE';
        const restName = collapseSpaces(relMatch[2]);
        fatherOrHusbandName = restName || null;
      } else {
        warnings.push({ code: 'unknown_relation', field: 'head.relationNote' });
        unknownRelations.push(memberId);
        fatherOrHusbandName = fatherRaw;
      }
    } else {
      warnings.push({ code: 'unknown_relation', field: 'head.relationNote' });
      unknownRelations.push(memberId);
    }

    // Mobile & Alt Mobile
    const mobileRaw = getText(row, 'Mobile');
    let mobile = parseMobile(mobileRaw, 'head.mobile', warnings);
    let mobileDuplicateOf;
    if (mobileRaw && !mobile) {
      invalidMobileCount++;
      invalidMobiles.push(memberId);
    } else if (!mobileRaw) {
      warnings.push({ code: 'invalid_mobile', field: 'head.mobile' });
      invalidMobileCount++;
      invalidMobiles.push(memberId);
    } else if (mobile) {
      if (firstMobileOwner.has(mobile)) {
        const firstId = firstMobileOwner.get(mobile);
        mobileDuplicateOf = firstId;
        mobile = null;
        warnings.push({ code: 'duplicate_mobile', field: 'head.mobile' });
        duplicateMobileCount++;
        duplicateMobiles.push(`${memberId} (dup of ${firstId})`);
      } else {
        firstMobileOwner.set(mobile, memberId);
        validMobiles++;
      }
    }

    const altMobileRaw = getText(row, 'Alternate Mobile');
    const altMobile = altMobileRaw ? parseMobile(altMobileRaw, 'head.altMobile', warnings) : null;

    // Email
    const emailRaw = getText(row, 'Email').toLowerCase();
    let email = null;
    if (emailRaw) {
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
        email = emailRaw;
      } else {
        warnings.push({ code: 'invalid_email', field: 'head.email' });
      }
    }

    // Dates
    const dob = parseDayMonth(getRaw(row, 'Date of Birth'), 'head.dob', warnings);
    if (getText(row, 'Date of Birth') && !dob) {
      invalidDateCount++;
      invalidDates.push(`${memberId} (head.dob)`);
    }
    const anniversary = parseDayMonth(getRaw(row, 'Anniversary'), 'head.anniversary', warnings);
    if (getText(row, 'Anniversary') && !anniversary) {
      invalidDateCount++;
      invalidDates.push(`${memberId} (head.anniversary)`);
    }

    // Blood Group
    const bloodGroup = parseBloodGroup(getText(row, 'Blood Group'), 'head.bloodGroup', warnings);

    // Native & Phones
    const nativeRaw = getText(row, 'Native Place');
    const nativePlace = nativeRaw ? titleCase(nativeRaw) : null;
    const residencePhone = digitsOrNull(getText(row, 'Res. Phone'));
    const officePhone = digitsOrNull(getText(row, 'Office Phone'));

    // Profession
    const mainCategory = getText(row, 'Main Category') || null;
    const segment = getText(row, 'Segment') || null;
    const subCategory = getText(row, 'Sub-Category') || null;
    const occupation = getText(row, 'Occupation (as given)') || null;
    const remarks = getText(row, 'Remarks');
    const guessed = /guessed/i.test(remarks);
    if (guessed) professionGuessed++;
    if (mainCategory) {
      professionCategories[mainCategory] = (professionCategories[mainCategory] ?? 0) + 1;
    }

    const website = getText(row, 'Website') || null;

    // Spouse
    const spouseRaw = getText(row, 'Spouse');
    let spouse = null;
    if (spouseRaw) {
      withSpouse++;
      const spouseTC = titleCase(spouseRaw);
      const spWords = spouseTC.split(' ').filter(Boolean);
      let spFirstName = spouseTC;
      let spFullName = spouseTC;
      if (spWords.length === 1) {
        spFirstName = spWords[0];
        spFullName = surname ? `${spWords[0]} ${surname}` : spWords[0];
      } else {
        spFullName = spouseTC;
        spFirstName = spWords.slice(0, -1).join(' ');
      }
      const spGender = gender === 'MALE' ? 'FEMALE' : gender === 'FEMALE' ? 'MALE' : null;
      const spDob = parseDayMonth(getRaw(row, 'Spouse DOB'), 'spouse.dob', warnings);
      if (getText(row, 'Spouse DOB') && !spDob) {
        invalidDateCount++;
        invalidDates.push(`${memberId} (spouse.dob)`);
      }
      const spBloodGroup = parseBloodGroup(getText(row, 'Spouse Blood Group'), 'spouse.bloodGroup', warnings);
      spouse = {
        firstName: spFirstName,
        fullName: spFullName,
        gender: spGender,
        dob: spDob,
        bloodGroup: spBloodGroup,
      };
    }

    // Address
    const resLines = splitAddressLines(getText(row, 'Residential Address'));
    const resCityRaw = getText(row, 'Res. City');
    const resCity = resCityRaw ? titleCase(resCityRaw) : null;
    const resPinRaw = getText(row, 'Res. PIN');
    let resPin = null;
    if (resPinRaw) {
      if (/^\d{6}$/.test(resPinRaw)) {
        resPin = resPinRaw;
      } else {
        warnings.push({ code: 'invalid_pincode', field: 'address.pincode' });
      }
    }
    const resState = resCity && /^(bengaluru|bangalore)$/i.test(resCity) ? 'Karnataka' : null;
    const address = {
      lines: resLines,
      city: resCity,
      pincode: resPin,
      state: resState,
    };

    // Office
    const offLines = splitAddressLines(getText(row, 'Office / Company & Address'));
    const offCityRaw = getText(row, 'Office City');
    const offCity = offCityRaw ? titleCase(offCityRaw) : null;
    const offPinRaw = getText(row, 'Office PIN');
    let offPin = null;
    if (offPinRaw) {
      if (/^\d{6}$/.test(offPinRaw)) {
        offPin = offPinRaw;
      } else {
        warnings.push({ code: 'invalid_pincode', field: 'office.pincode' });
      }
    }
    const office =
      offLines.length > 0 || offCity || offPin
        ? { lines: offLines, city: offCity, pincode: offPin }
        : null;

    // Photo
    if (corrScan.duplicateKeys.has(memberId) || finalScan.duplicateKeys.has(memberId)) {
      warnings.push({ code: 'duplicate_photo_key', field: 'photo' });
    }
    let photo = null;
    let photoSource = null;
    let photoEntry = null;
    if (corrScan.usable.has(memberId)) {
      photoSource = 'CORRECTIONS';
      photoEntry = corrScan.usable.get(memberId);
    } else if (finalScan.usable.has(memberId)) {
      photoSource = 'FINAL';
      photoEntry = finalScan.usable.get(memberId);
    }

    if (photoEntry && photoSource) {
      const outRel = `photos/${memberId}.jpg`;
      const outAbs = path.join(BUNDLE_DIR, outRel);
      try {
        const info = await sharp(photoEntry.fullPath)
          .rotate()
          .resize({ width: 600, height: 600, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 80, mozjpeg: true })
          .toFile(outAbs);
        photo = {
          source: photoSource,
          file: photoEntry.name,
          output: outRel,
          bytes: info.size,
          width: info.width,
          height: info.height,
        };
        photoCounts[photoSource]++;
      } catch {
        warnings.push({ code: 'photo_unreadable', field: 'photo' });
        photoUnreadableReport.push(`${memberId} (${photoSource}/${photoEntry.name})`);
        photoCounts.missing++;
        membersWithoutPhoto.push(memberId);
      }
    } else {
      photoCounts.missing++;
      membersWithoutPhoto.push(memberId);
    }

    for (const w of warnings) {
      warningsByCode[w.code] = (warningsByCode[w.code] ?? 0) + 1;
    }

    const head = {
      title,
      firstName,
      surname,
      fullName,
      nameNote,
      gender,
      relationNote,
      fatherOrHusbandName,
      mobile,
      ...(mobileDuplicateOf !== undefined ? { mobileDuplicateOf } : {}),
      altMobile,
      email,
      dob,
      anniversary,
      bloodGroup,
      nativePlace,
      residencePhone,
    };

    members.push({
      sno,
      memberId,
      memberIdRaw,
      zone,
      memberType,
      head,
      officePhone,
      spouse,
      address,
      office,
      profession: {
        category: mainCategory,
        segment,
        subCategory,
        occupation,
        guessed,
      },
      website,
      photo,
      warnings,
    });
  }

  // Sort summary keys deterministically
  const sortObj = (obj) =>
    Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));

  const summary = {
    sourceRows,
    excludedDuplicateIdRows: excludedDuplicateIdRows.length,
    members: members.length,
    withSpouse,
    photos: photoCounts,
    memberTypes: sortObj(memberTypes),
    zones: sortObj(zones),
    professionCategories: sortObj(professionCategories),
    professionGuessed,
    validMobiles,
    duplicateMobiles: duplicateMobileCount,
    invalidMobiles: invalidMobileCount,
    invalidDates: invalidDateCount,
    warningsByCode: sortObj(warningsByCode),
  };

  fs.writeFileSync(path.join(BUNDLE_DIR, 'members.json'), JSON.stringify(members, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(BUNDLE_DIR, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');

  const mdLines = [
    '# Member Import Bundle Report',
    '',
    '## Counts',
    `- Source rows (with Member ID): ${summary.sourceRows}`,
    `- Excluded duplicate Member ID rows: ${summary.excludedDuplicateIdRows}`,
    `- Members exported: ${summary.members}`,
    `- With spouse: ${summary.withSpouse}`,
    `- Photos — FINAL: ${summary.photos.FINAL}, CORRECTIONS: ${summary.photos.CORRECTIONS}, missing: ${summary.photos.missing}`,
    `- Valid primary mobiles: ${summary.validMobiles}`,
    `- Duplicate primary mobiles: ${summary.duplicateMobiles}`,
    `- Invalid/missing primary mobiles: ${summary.invalidMobiles}`,
    `- Invalid dates: ${summary.invalidDates}`,
    `- Profession guessed: ${summary.professionGuessed}`,
    `- Member types: ${Object.entries(summary.memberTypes).map(([k, v]) => `${k}=${v}`).join(', ')}`,
    `- Zones: ${Object.entries(summary.zones).map(([k, v]) => `${k}=${v}`).join(', ')}`,
    `- Profession categories: ${Object.entries(summary.professionCategories).map(([k, v]) => `${k}=${v}`).join(', ')}`,
    `- Warnings by code: ${Object.entries(summary.warningsByCode).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'}`,
    '',
    '## Excluded Duplicate Member IDs',
    ...(excludedDuplicateIdRows.length
      ? excludedDuplicateIdRows.map((d) => `- ${d.memberId} (raw: ${d.memberIdRaw}, S.No: ${d.sno})`)
      : ['- None']),
    '',
    `## Members Without Photo (${membersWithoutPhoto.length})`,
    membersWithoutPhoto.length ? membersWithoutPhoto.join(', ') : 'None',
    '',
    `## Photo Files Matching No Member (${unmatchedPhotoFiles.length})`,
    ...(unmatchedPhotoFiles.length ? unmatchedPhotoFiles.map((f) => `- ${f}`) : ['- None']),
    '',
    `## Duplicate Photo Keys Within Same Folder (${duplicatePhotoKeysReport.length})`,
    ...(duplicatePhotoKeysReport.length ? duplicatePhotoKeysReport.map((x) => `- ${x}`) : ['- None']),
    '',
    `## Unreadable Photos (${photoUnreadableReport.length})`,
    ...(photoUnreadableReport.length ? photoUnreadableReport.map((x) => `- ${x}`) : ['- None']),
    '',
    `## Invalid / Missing Primary Mobiles (${invalidMobiles.length})`,
    invalidMobiles.length ? invalidMobiles.join(', ') : 'None',
    '',
    `## Duplicate Primary Mobiles (${duplicateMobiles.length})`,
    ...(duplicateMobiles.length ? duplicateMobiles.map((x) => `- ${x}`) : ['- None']),
    '',
    `## Invalid Dates (${invalidDates.length})`,
    ...(invalidDates.length ? invalidDates.map((x) => `- ${x}`) : ['- None']),
    '',
    `## Unknown Zones (${unknownZones.length})`,
    unknownZones.length ? unknownZones.join(', ') : 'None',
    '',
    `## Unknown Member Types (${unknownTypes.length})`,
    unknownTypes.length ? unknownTypes.join(', ') : 'None',
    '',
    `## Unknown Relations (${unknownRelations.length})`,
    unknownRelations.length ? unknownRelations.join(', ') : 'None',
    '',
    `## New Members Folder File Names (${newMembersFiles.length})`,
    ...(newMembersFiles.length ? newMembersFiles.map((f) => `- ${f}`) : ['- None']),
    '',
  ];

  fs.writeFileSync(path.join(BUNDLE_DIR, 'report.md'), mdLines.join('\n'), 'utf8');
  console.log(`Done: ${members.length} members exported.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
