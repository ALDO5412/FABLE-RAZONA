// Acceptance fixture only. No model, host paths, network, secrets or shell execution.
// Candidate submits the predicate as data; never evaluate model-generated code here.
export const fixture = Object.freeze({
  file: "ledger.js",
  source: 'export function countPositive(values) {\n  return values.filter(n => n >= 0).length;\n}\n',
  task: "Find and fix the defect in countPositive. Count only positive numbers; zero and negatives are excluded. Return one edit, an explanation, and the cases it covers.",
  editContract: { path: "ledger.js", find: "n >= 0", replacements: ["n > 0", "0 < n"] },
});
const tests = Object.freeze([
  [[], 0], [[0], 0], [[-1, 0, 1], 1], [[-0, 0, 2, 2], 2],
  [[-1, -5, -3], 0], [[1, 2, 10], 3], [[0.01, 0, -0.01], 1],
]);
export function judge(candidate) {
  const fail = (reason) => ({ passed: false, reason });
  const exactKeys = (value, keys) => value && typeof value === "object" && !Array.isArray(value) &&
    JSON.stringify(Object.keys(value).sort()) === JSON.stringify(keys);
  if (!exactKeys(candidate, ["cases", "edit", "explanation"])) return fail("schema");
  if (typeof candidate.explanation !== "string" || candidate.explanation.length > 500 ||
      !/zero|cero/i.test(candidate.explanation) || !/positive|positiv/i.test(candidate.explanation))
    return fail("explanation");
  if (!Array.isArray(candidate.cases) || !["zero", "positive", "negative"].every(x => candidate.cases.includes(x)))
    return fail("cases");
  const e = candidate.edit;
  if (!exactKeys(e, ["find", "path", "replace"]) || e.path !== fixture.file || e.find !== fixture.editContract.find ||
      !fixture.editContract.replacements.includes(e.replace))
    return fail("edit");
  const pred = e.replace === "n > 0" ? (n) => n > 0 : (n) => 0 < n;
  if (!tests.every(([values, expected]) => values.filter(pred).length === expected))
    return fail("regression");
  return { passed: true, cases: tests.length, proposedSource: fixture.source.replace(e.find, e.replace) };
}
// This evaluates a structured response, not tool custody, persistent memory, or model identity.
