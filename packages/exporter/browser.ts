import { evaluate, calculate, type Calculator } from "../calculators/index.ts";
// Bundled with esbuild by the worker; shares the same interpreter as server tests.
export function initialize() {
  document
    .querySelectorAll<HTMLFormElement>("form[data-calculator]")
    .forEach((form) => {
      const calculator = JSON.parse(form.dataset.calculator!) as Calculator;
      let summary = "";
      const output = form.querySelector<HTMLOutputElement>("output")!;
      const update = () => {
        try {
          const values = Object.fromEntries(
            calculator.inputs.map((f) => [
              f.name,
              Number(
                (form.elements.namedItem(f.name) as HTMLInputElement).value,
              ),
            ]),
          );
          const result = calculate(calculator, values);
          summary = `${calculator.title}\nILLUSTRATIVE FIXTURE — NOT A QUOTE\n${calculator.inputs.map((f) => `${f.label}: ${values[f.name]} ${f.unit}`).join("\n")}\n${result.items.map((i) => `${i.label}: ${i.value.toFixed(2)} ${i.unit}`).join("\n")}\nTotal: ${result.total.toFixed(2)} USD\n${calculator.explanation}\n${calculator.provenance}`;
          output.textContent = summary;
        } catch (e) {
          summary = "";
          output.textContent = (e as Error).message;
        }
      };
      form.addEventListener("input", update);
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        update();
      });
      form
        .querySelector("[data-print]")
        ?.addEventListener("click", () => window.print());
      form.querySelector("[data-download]")?.addEventListener("click", () => {
        update();
        if (!summary) return;
        const url = URL.createObjectURL(
          new Blob([summary], { type: "text/plain" }),
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = `${calculator.id}-illustrative-result.txt`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      update();
    });
  document
    .querySelector<HTMLFormElement>("#quote-form")
    ?.addEventListener("submit", (e) => {
      e.preventDefault();
      const form = e.currentTarget as HTMLFormElement;
      if (form.reportValidity())
        document.querySelector("#quote-result")!.textContent =
          "Validated locally. Nothing was sent. No contractor will contact you.";
    });
}
if (typeof document !== "undefined") initialize();
void evaluate;
