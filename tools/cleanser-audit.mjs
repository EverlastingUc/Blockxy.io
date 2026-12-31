// Use Cleanser's read-only project audit API so upstream tool checkouts
// are not incorrectly reported as Blockxy source or dependencies.
import process from "node:process";
import console from "node:console";
import { auditProject } from "./vendor/cleanser/src/project-audit.js";

const { findings, summary } = await auditProject({
  root: process.cwd(),
  excludeDirectories: ["tools/vendor"],
});
for (const finding of findings) {
  console.log(finding);
}
console.log("Cleanser audit summary:", summary);
