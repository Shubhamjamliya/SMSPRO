// What differs between the Family, School and Office pages (web pages/Family.jsx GROUP_UI).
import { BookOpen, Briefcase, GraduationCap, Users } from "lucide-react-native";

const choices = (...labels) => labels.map((label) => ({ value: label.toLowerCase(), label }));
const RELATIONS = choices("Spouse", "Son", "Daughter", "Father", "Mother", "Brother", "Sister", "Grandparent", "Relative", "Friend", "Other");
export const SCHOOL_ROLES = [
  { value: "student", label: "Student", icon: GraduationCap, text: "A student of your school" },
  { value: "teacher", label: "Teacher", icon: BookOpen, text: "A teacher of your school" },
];
const OFFICE_ROLES = choices("Employee", "Manager", "Colleague", "Boss", "Other");

export const GROUPS = {
  family: { title: "Family", subtitle: "See where your family is", noun: "family member", roles: RELATIONS, roleLabel: "Relation", icon: Users, qrOwner: "family member's" },
  school: { title: "School", subtitle: "Students and teachers", noun: "person", roles: SCHOOL_ROLES, roleLabel: "Role", icon: GraduationCap, qrOwner: "student's or teacher's" },
  office: { title: "Office", subtitle: "Your team and colleagues", noun: "team member", roles: OFFICE_ROLES, roleLabel: "Role", icon: Briefcase, qrOwner: "colleague's" },
};

export const relationLabel = (value) => [...RELATIONS, ...SCHOOL_ROLES, ...OFFICE_ROLES].find((r) => r.value === value)?.label || "Member";
