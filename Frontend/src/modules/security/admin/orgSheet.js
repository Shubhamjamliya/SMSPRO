import * as XLSX from "xlsx";

/**
 * Turns a school's or company's own Excel / CSV into member rows for
 * POST /orgs/:id/members/import. Column names vary from sheet to sheet, so each
 * field accepts the usual spellings; the server validates every row.
 */

// "Father's Name" → "fathername", "Roll No." → "rollno".
const key = (header) =>
  String(header || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/^(father|mother|guardian|parent|student|employee)s(?=[a-z])/, "$1");

const FIELDS = {
  name: ["name", "studentname", "employeename", "fullname", "staffname"],
  kind: ["type", "kind", "role"],
  group: ["class", "std", "standard", "grade", "department", "dept"],
  subGroup: ["section", "sec", "div", "division", "designation"],
  idNo: ["rollno", "roll", "rollnumber", "admissionno", "admno", "srno", "employeeid", "empid", "empcode", "employeecode", "staffid", "id"],
  phone: ["phone", "mobile", "mobileno", "phoneno", "employeephone", "employeemobile", "ownphone"],
  bloodGroup: ["bloodgroup", "blood"],
  address: ["address", "residentialaddress"],
  medicalNotes: ["medical", "medicalnotes", "allergies", "allergy", "healthnotes"],
  photoUrl: ["photo", "photourl", "image", "imageurl"],
};

/** Each pair becomes one parent / emergency contact, in this order. */
const PEOPLE = [
  { relation: "Father", name: ["fathername", "father"], phone: ["fatherphone", "fathermobile", "fathermobileno", "fatherno"] },
  { relation: "Mother", name: ["mothername", "mother"], phone: ["motherphone", "mothermobile", "mothermobileno", "motherno"] },
  { relation: "Parent", name: ["parentname", "parent", "parent1name"], phone: ["parentphone", "parentmobile", "parentmobileno", "parentno", "parent1phone", "parent1mobile"] },
  { relation: "Parent", name: ["parent2name"], phone: ["parent2phone", "parent2mobile"] },
  { relation: "Guardian", name: ["guardianname", "guardian"], phone: ["guardianphone", "guardianmobile"] },
  { relation: "Emergency contact", name: ["emergencyname", "emergencycontactname", "emergencycontact"], phone: ["emergencyphone", "emergencymobile", "emergencycontactphone", "emergencyno"] },
];

const PICKUP = [1, 2, 3].map((n) => ({ name: [`pickup${n}name`, n === 1 ? "pickupname" : ""], phone: [`pickup${n}phone`, `pickup${n}mobile`, n === 1 ? "pickupphone" : ""] }));

const KINDS = { student: "student", teacher: "teacher", staff: "teacher", employee: "employee" };

const pick = (row, names) => {
  for (const n of names) if (n && row[n] !== undefined && String(row[n]).trim() !== "") return String(row[n]).trim();
  return "";
};

const KNOWN = new Set([
  ...Object.values(FIELDS).flat(),
  ...PEOPLE.flatMap((p) => [...p.name, ...p.phone]),
  ...PICKUP.flatMap((p) => [...p.name, ...p.phone]),
]);

/** Reads the first sheet. Returns mapped rows and the columns nobody will read. */
export const readMemberSheet = async (file) => {
  const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) throw new Error("The file has no sheets");
  const raw = XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false });
  const headers = raw.length ? Object.keys(raw[0]) : [];
  const ignored = headers.filter((h) => !KNOWN.has(key(h)));

  const rows = raw
    .map((r) => Object.fromEntries(Object.entries(r).map(([h, v]) => [key(h), v])))
    .filter((r) => Object.values(r).some((v) => String(v).trim()))
    .map((r) => {
      const out = {};
      Object.entries(FIELDS).forEach(([field, names]) => {
        const value = pick(r, names);
        if (value) out[field] = value;
      });
      if (out.kind) out.kind = KINDS[out.kind.toLowerCase()] || undefined;
      const people = PEOPLE.map((p) => ({ name: pick(r, p.name), phone: pick(r, p.phone), relation: p.relation }))
        .filter((p) => p.phone)
        .map((p) => ({ ...p, name: p.name || p.relation }));
      if (people.length) out.guardians = people.slice(0, 4);
      const pickup = PICKUP.map((p) => ({ name: pick(r, p.name), phone: pick(r, p.phone) })).filter((p) => p.name && p.phone);
      if (pickup.length) out.pickupPersons = pickup;
      return out;
    });
  return { rows, ignored, headers };
};

/** A blank sheet with the columns we read, to hand to the school. */
export const downloadTemplate = (orgType) => {
  const school = orgType === "school";
  const headers = school
    ? ["Name", "Class", "Section", "Roll No", "Father Name", "Father Phone", "Mother Name", "Mother Phone", "Blood Group", "Address", "Medical Notes", "Pickup1 Name", "Pickup1 Phone"]
    : ["Name", "Department", "Designation", "Employee ID", "Phone", "Emergency Name", "Emergency Phone", "Blood Group", "Address"];
  const example = school
    ? ["Aarav Sharma", "5", "A", "12", "Rohit Sharma", "9876543210", "Neha Sharma", "9876543211", "B+", "12 MG Road, Indore", "", "Ramesh (driver)", "9876543212"]
    : ["Priya Verma", "Sales", "Field executive", "EMP-104", "9876543210", "Amit Verma", "9876543211", "O+", "45 AB Road, Indore"];
  const sheet = XLSX.utils.aoa_to_sheet([headers, example]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, school ? "Students" : "Employees");
  XLSX.writeFile(book, school ? "students-template.xlsx" : "employees-template.xlsx");
};
