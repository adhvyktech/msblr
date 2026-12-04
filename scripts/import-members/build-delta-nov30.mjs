import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
console.log('Loading exceljs and sharp...');
const ExcelJS = require('exceljs');
const sharp = require('sharp');
console.log('Modules loaded.');

const NOV30_XLSX = 'G:\\Work 4\\Maheswari Sabha bengaluru Shubham\\import-work\\nov30-copy.xlsx';
const PROF_XLSX = 'G:\\Work 4\\Maheswari Sabha bengaluru Shubham\\Maheshwari_Samaj_Members_Profession_List.xlsx';
const OUT_DIR = 'G:\\Work 4\\Maheswari Sabha bengaluru Shubham\\import-work\\delta-nov30';
const PHOTOS_OUT_DIR = path.join(OUT_DIR, 'photos');

const PHOTOS_FINAL_DIR = 'H:\\Maheshwari Samaj BLR 2025\\Members Photos\\FINAL';
const PHOTOS_CORRECTIONS_DIR = 'H:\\Maheshwari Samaj BLR 2025\\Members Photos\\PHOTOS IN WA CORRECTIONS';

const TARGET_IDS = [
  'M-274', 'M-275', 'M-276', 'S-176', 'S-177', 'C-043',
  'C-044', 'Z-005', 'B-213', 'M-277', 'S-178', 'M-278',
];
const TARGET_SET = new Set(TARGET_IDS);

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

function getText(row, headerMap, colName) {
  const col = headerMap.get(colName);
  if (!col) return '';
  const v = cellToText(row.getCell(col).value);
  return v instanceof Date ? '' : v;
}

function getRaw(row, headerMap, colName) {
  const col = headerMap.get(colName);
  return col ? row.getCell(col).value : null;
}

function buildHeaderMap(ws) {
  const map = new Map();
  ws.getRow(1).eachCell((cell, colNumber) => {
    const name = collapseSpaces(String(cell.value ?? ''));
    if (name) map.set(name, colNumber);
  });
  return map;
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
  if (/^(?:[A-Za-z]\.)+[A-Za-z]?$/.test(word)) {
    return word.toUpperCase();
  }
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

function normalizeMobileDigits(raw) {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

function parseMobile(raw, field, warnings) {
  if (!raw) return null;
  const valid = normalizeMobileDigits(raw);
  if (valid) return valid;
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

function cleanAddressLines(parts) {
  return parts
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
  for (const ent of entries) {
    if (!ent.isFile()) continue;
    const ext = path.extname(ent.name).toLowerCase();
    if (!PHOTO_EXTS.has(ext)) continue;
    const base = path.basename(ent.name, path.extname(ent.name));
    const key = normaliseMemberId(base);
    if (key) {
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push({ name: ent.name, fullPath: path.join(dirPath, ent.name) });
    }
  }
  const usable = new Map();
  const duplicateKeys = new Set();
  for (const [key, list] of [...byKey.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (list.length > 1) duplicateKeys.add(key);
    else usable.set(key, list[0]);
  }
  return { usable, duplicateKeys };
}

async function main() {
  if (!fs.existsSync(NOV30_XLSX)) throw new Error(`Missing Nov 30 copy: ${NOV30_XLSX}`);
  if (!fs.existsSync(PROF_XLSX)) throw new Error(`Missing Profession List file: ${PROF_XLSX}`);
  fs.mkdirSync(PHOTOS_OUT_DIR, { recursive: true });

  console.log('Reading Profession List workbook...');
  const profWb = new ExcelJS.Workbook();
  await profWb.xlsx.readFile(PROF_XLSX);
  const profWs = profWb.getWorksheet('Members List');
  if (!profWs) throw new Error('Worksheet "Members List" not found in Profession List');
  const profHeaders = buildHeaderMap(profWs);

  const profIds = new Set();
  const profRows = [];
  let k089OldEmail = null;

  for (let r = 2; r <= profWs.rowCount; r++) {
    const row = profWs.getRow(r);
    const idRaw = getText(row, profHeaders, 'Member ID');
    if (!idRaw) continue;
    const id = normaliseMemberId(idRaw);
    if (!id) continue;
    if (TARGET_SET.has(id)) {
      throw new Error(`Target ID ${id} already exists in Profession List!`);
    }
    profIds.add(id);
    const sno = getText(row, profHeaders, 'S.No');
    const mob = normalizeMobileDigits(getText(row, profHeaders, 'Mobile'));
    profRows.push({ sno, id, mob });
    if (id === 'K-089') {
      const em = getText(row, profHeaders, 'Email').toLowerCase();
      k089OldEmail = em || null;
    }
  }

  // Sort profession rows by S.No to establish first-seen mobile owner
  profRows.sort((a, b) => {
    const na = Number(a.sno);
    const nb = Number(b.sno);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return a.sno.localeCompare(b.sno);
  });
  const firstMobileOwner = new Map();
  for (const pr of profRows) {
    if (pr.mob && !firstMobileOwner.has(pr.mob)) {
      firstMobileOwner.set(pr.mob, pr.id);
    }
  }
  console.log(`Loaded ${profIds.size} existing IDs and ${firstMobileOwner.size} unique mobiles from Profession List.`);

  console.log('Reading Nov 30 workbook...');
  const novWb = new ExcelJS.Workbook();
  await novWb.xlsx.readFile(NOV30_XLSX);
  const novWs = novWb.getWorksheet('MASTER DATA');
  if (!novWs) throw new Error('Worksheet "MASTER DATA" not found in Nov 30 file');
  const novHeaders = buildHeaderMap(novWs);

  const targetRowsMap = new Map();
  let k089NewEmailRaw = null;

  for (let r = 2; r <= novWs.rowCount; r++) {
    const row = novWs.getRow(r);
    const idRaw = getText(row, novHeaders, 'NEW Mid');
    if (!idRaw) continue;
    const id = normaliseMemberId(idRaw);
    if (!id) continue;
    if (id === 'K-089') {
      k089NewEmailRaw = getText(row, novHeaders, 'EMAIL').toLowerCase();
    }
    if (TARGET_SET.has(id)) {
      if (targetRowsMap.has(id)) {
        throw new Error(`Target ID ${id} appears more than once in Nov 30 MASTER DATA!`);
      }
      targetRowsMap.set(id, { row, sno: getText(row, novHeaders, 'SNO'), memberIdRaw: idRaw, memberId: id });
    }
  }

  for (const id of TARGET_IDS) {
    if (!targetRowsMap.has(id)) {
      throw new Error(`Target ID ${id} not found in Nov 30 MASTER DATA!`);
    }
  }

  const targetRows = [...targetRowsMap.values()].sort((a, b) => {
    const na = Number(a.sno);
    const nb = Number(b.sno);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return a.sno.localeCompare(b.sno);
  });

  // Scan photos
  const finalScan = scanPhotoFolder(PHOTOS_FINAL_DIR);
  const corrScan = scanPhotoFolder(PHOTOS_CORRECTIONS_DIR);

  const members = [];
  const warningsList = [];
  const warningsByCode = {};
  const memberTypes = {};
  const zones = {};
  const photoCounts = { FINAL: 0, CORRECTIONS: 0, missing: 0 };
  let withSpouse = 0;

  for (const item of targetRows) {
    const { row, sno, memberIdRaw, memberId } = item;
    const warnings = [];

    // Zone
    const zoneRaw = getText(row, novHeaders, 'NEW ZONE');
    const zone = VALID_ZONES.get(zoneRaw.toLowerCase()) ?? null;
    if (!zone) warnings.push({ code: 'unknown_zone', field: 'zone' });
    else zones[zone] = (zones[zone] ?? 0) + 1;

    // Member Type
    const mTypeRaw = getText(row, novHeaders, 'M_TYPE').toUpperCase();
    const memberType = VALID_MEMBER_TYPES.has(mTypeRaw) ? mTypeRaw : null;
    if (!memberType) warnings.push({ code: 'unknown_member_type', field: 'memberType' });
    else memberTypes[memberType] = (memberTypes[memberType] ?? 0) + 1;

    // Title & Name
    const title = parseTitle(getText(row, novHeaders, 'MR'));
    const firstNameRaw = getText(row, novHeaders, 'FIRSTNAME');
    const surnameRaw = getText(row, novHeaders, 'SURNAME');
    const firstName = firstNameRaw ? titleCase(firstNameRaw) : '';
    const surname = surnameRaw ? titleCase(surnameRaw) : null;
    if (!surname) warnings.push({ code: 'no_surname', field: 'head.surname' });
    const fullName = surname ? `${firstName} ${surname}` : firstName;

    // Relation & Father/Husband
    const swoRaw = getText(row, novHeaders, 'S/WO');
    let relationNote = null;
    let gender = null;
    if (/^S\/o$/i.test(swoRaw)) {
      relationNote = swoRaw;
      gender = 'MALE';
    } else if (/^W\/o$/i.test(swoRaw)) {
      relationNote = swoRaw;
      gender = 'FEMALE';
    } else {
      warnings.push({ code: 'unknown_relation', field: 'head.relationNote' });
    }
    const fatherRaw = getText(row, novHeaders, 'FATHER NAME');
    const fatherOrHusbandName = fatherRaw || null;

    // Mobiles
    const mobileRaw = getText(row, novHeaders, 'MOBILEWA');
    let mobile = mobileRaw ? parseMobile(mobileRaw, 'head.mobile', warnings) : null;
    let mobileDuplicateOf;
    if (!mobileRaw) {
      warnings.push({ code: 'invalid_mobile', field: 'head.mobile' });
    } else if (mobile) {
      if (firstMobileOwner.has(mobile)) {
        mobileDuplicateOf = firstMobileOwner.get(mobile);
        mobile = null;
        warnings.push({ code: 'duplicate_mobile', field: 'head.mobile' });
      } else {
        firstMobileOwner.set(mobile, memberId);
      }
    }

    const altMobileRaw = getText(row, novHeaders, 'CELL_2');
    const altMobile = altMobileRaw ? parseMobile(altMobileRaw, 'head.altMobile', warnings) : null;

    // Email
    const emailRaw = getText(row, novHeaders, 'EMAIL').toLowerCase();
    let email = null;
    if (emailRaw) {
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) email = emailRaw;
      else warnings.push({ code: 'invalid_email', field: 'head.email' });
    }

    // Dates & Blood group
    const dob = parseDayMonth(getRaw(row, novHeaders, 'Mem_DOB'), 'head.dob', warnings);
    const anniversary = parseDayMonth(getRaw(row, novHeaders, 'Mem_Anni'), 'head.anniversary', warnings);
    const bloodGroup = parseBloodGroup(getText(row, novHeaders, 'Bgr'), 'head.bloodGroup', warnings);

    const nativeRaw = getText(row, novHeaders, 'Native');
    const nativePlace = nativeRaw ? titleCase(nativeRaw) : null;
    const residencePhone = digitsOrNull(getText(row, novHeaders, 'R_Tel'));
    const officePhone = digitsOrNull(getText(row, novHeaders, 'O_Tel'));

    // Spouse
    const spouseRaw = getText(row, novHeaders, 'SPOUSE');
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
      const spDob = parseDayMonth(getRaw(row, novHeaders, 'Sp_DOB'), 'spouse.dob', warnings);
      const spBloodGroup = parseBloodGroup(getText(row, novHeaders, 'Bgr-S'), 'spouse.bloodGroup', warnings);
      spouse = {
        firstName: spFirstName,
        fullName: spFullName,
        gender: spGender,
        dob: spDob,
        bloodGroup: spBloodGroup,
      };
    }

    // Address
    const resLines = cleanAddressLines([
      getText(row, novHeaders, 'R_ADD_1'),
      getText(row, novHeaders, 'R_ADD_2'),
      getText(row, novHeaders, 'R_ADD_3'),
      getText(row, novHeaders, 'R_ADD_4'),
      getText(row, novHeaders, 'R_ADD_5'),
    ]);
    const resCityRaw = getText(row, novHeaders, 'R_CITY');
    const resCity = resCityRaw ? titleCase(resCityRaw) : null;
    const resPinRaw = getText(row, novHeaders, 'R_PIN');
    let resPin = null;
    if (resPinRaw) {
      if (/^\d{6}$/.test(resPinRaw)) resPin = resPinRaw;
      else warnings.push({ code: 'invalid_pincode', field: 'address.pincode' });
    }
    const resStateRaw = getText(row, novHeaders, 'R_STATE');
    let resState = null;
    if (resStateRaw) {
      resState = /^(kar|ka|karnataka)$/i.test(resStateRaw) ? 'Karnataka' : resStateRaw;
    }
    const address = { lines: resLines, city: resCity, pincode: resPin, state: resState };

    // Office
    const offLines = cleanAddressLines([
      getText(row, novHeaders, 'O_ADD_1'),
      getText(row, novHeaders, 'O_ADD_2'),
      getText(row, novHeaders, 'O_ADD_3'),
      getText(row, novHeaders, 'O_ADD_4'),
      getText(row, novHeaders, 'O_ADD_5'),
    ]);
    const offCityRaw = getText(row, novHeaders, 'O_CITY');
    const offCity = offCityRaw ? titleCase(offCityRaw) : null;
    const offPinRaw = getText(row, novHeaders, 'O_PIN');
    let offPin = null;
    if (offPinRaw) {
      if (/^\d{6}$/.test(offPinRaw)) offPin = offPinRaw;
      else warnings.push({ code: 'invalid_pincode', field: 'office.pincode' });
    }
    const office = offLines.length > 0 || offCity || offPin ? { lines: offLines, city: offCity, pincode: offPin } : null;

    // Profession & Website & Joining Year
    const occRaw = getText(row, novHeaders, 'Occupation');
    const profession = {
      category: null,
      segment: null,
      subCategory: null,
      occupation: occRaw || null,
      guessed: false,
    };
    const website = getText(row, novHeaders, 'WEB') || null;
    const joiningYear = getText(row, novHeaders, 'JOINING YR') || null;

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
      const outAbs = path.join(OUT_DIR, outRel);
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
        photoCounts.missing++;
      }
    } else {
      photoCounts.missing++;
    }

    for (const w of warnings) {
      warningsByCode[w.code] = (warningsByCode[w.code] ?? 0) + 1;
      warningsList.push(`${memberId}: ${w.code}`);
    }

    const head = {
      title,
      firstName,
      surname,
      fullName,
      nameNote: null,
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
      profession,
      website,
      joiningYear,
      photo,
      warnings,
    });
  }

  // K-089 email update
  const emailValid = !!k089NewEmailRaw && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k089NewEmailRaw);
  const updates = [
    {
      memberId: 'K-089',
      field: 'head.email',
      oldValue: k089OldEmail,
      newValue: emailValid ? k089NewEmailRaw : null,
      valid: emailValid,
    },
  ];

  const sortObj = (obj) =>
    Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));

  const summary = {
    rows: members.length,
    withSpouse,
    photos: photoCounts,
    memberTypes: sortObj(memberTypes),
    zones: sortObj(zones),
    warningsByCode: sortObj(warningsByCode),
    emailUpdateValid: emailValid,
  };

  fs.writeFileSync(path.join(OUT_DIR, 'members.json'), JSON.stringify(members, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'updates.json'), JSON.stringify(updates, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'warnings.txt'), warningsList.join('\n') + (warningsList.length ? '\n' : ''), 'utf8');

  console.log(`Done: ${members.length} delta members exported. Warnings: ${warningsList.length}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
