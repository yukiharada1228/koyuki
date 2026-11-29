import {readFileSync} from "node:fs";
import {join} from "node:path";
export function expandExamples(markdown, root) {
  markdown = markdown.replace(
    "<!-- example:quickstart -->",
    "```tsx\n" +
      readFileSync(join(root, "website/examples/quickstart.tsx"), "utf8") +
      "\n```",
  );
  markdown = markdown.replace(/<!-- lesson:([a-z]+) -->/g, (_match, region) => {
    const text = readFileSync(join(root, "website/examples/expense-lesson.tsx"), "utf8");
    const start = "// region:" + region, end = "// endregion:" + region;
    if (!text.includes(start) || !text.includes(end)) throw Error("Unknown lesson region " + region);
    return "```tsx\n" + text.split(start)[1].split(end)[0].trim() + "\n```";
  });
  markdown = markdown.replace("<!-- source:examples/expenses-workers/migrations/0001_expenses.sql -->", "```sql\n" + readFileSync(join(root, "examples/expenses-workers/migrations/0001_expenses.sql"), "utf8") + "\n```");
  return markdown;
}
