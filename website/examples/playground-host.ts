import { submitExpense } from "./playground-domain.js";

const app = document.getElementById("app");
if (!(app instanceof HTMLElement)) throw Error("MissingPreviewRoot");
app.innerHTML = `<style>body{font:16px system-ui;color:#23272f;padding:24px;margin:0}label{display:block;margin-bottom:8px}input{font:inherit;padding:8px;width:120px;border:1px solid #bcc1cd;border-radius:6px}button{font:inherit;padding:8px 16px;background:#087ea4;color:white;border:0;border-radius:24px;cursor:pointer}pre{font:13px/1.6 monospace;white-space:pre-wrap;background:#f6f7f9;padding:16px;border-radius:12px}</style><label for="amount">経費の金額</label><input id="amount" type="number" value="1200"> <button id="submit">申請する</button><pre id="result" aria-live="polite"></pre>`;
const amount = document.getElementById("amount");
const button = document.getElementById("submit");
const output = document.getElementById("result");
if (
  !(amount instanceof HTMLInputElement) ||
  !(button instanceof HTMLButtonElement) ||
  !(output instanceof HTMLElement)
)
  throw Error("MissingPreviewControls");
function run() {
  if (!(amount instanceof HTMLInputElement) || !(output instanceof HTMLElement))
    return;
  const result = submitExpense.run({
    kind: "draft",
    amount: Number(amount.value),
  });
  output.textContent = JSON.stringify(result, null, 2);
}
button.addEventListener("click", run);
run();
