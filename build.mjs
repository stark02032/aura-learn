import fs from "node:fs";
export const modules = [
  "math",
  "memory",
  "world",
  "lab",
  "chain",
  "exam",
  "coverage",
  "tutor",
  "guide",
  "landscape",
  "flow",
  "focus",
  "imports",
  "recallNotes",
  "attachments",
  "syllabus",
  "book",
  "earlyStudy",
  "generation",
  "tabSession",
  "providers",
  "export",
  "studio",
];
fs.writeFileSync(
  "public/app.js",
  modules
    .map((name) => fs.readFileSync("src/" + name + ".js", "utf8"))
    .join("\n"),
);
