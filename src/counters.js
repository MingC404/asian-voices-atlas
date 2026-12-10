import { t } from "./i18n/ui.js";
export function uniqueCount(records, kind) {
  return new Set(records.filter((r) => r.kind === kind).map((r) => r.id)).size;
}
export function createCounters() {
  const active = new Map(), last = new Map();
  function animate(name, target) {
    const node = document.querySelector("#counter-" + name);
    if (!node) return;
    const old = last.get(name);
    if (old === target) {
      if (target == null) node.textContent = t("noData");
      return;
    }
    last.set(name, target);
    cancelAnimationFrame(active.get(name));
    node.dataset.value = target == null ? "no-data" : String(target);
    if (target == null) {
      node.textContent = t("noData");
      return;
    }
    const from = Number(node.dataset.display) || 0;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      node.textContent = String(target);
      node.dataset.display = String(target);
      return;
    }
    const start = performance.now();
    const frame = (now) => {
      const progress = Math.min(1, (now - start) / 1000),
        value = Math.round(from + (target - from) * (1 - (1 - progress) ** 3));
      node.textContent = value.toLocaleString(
        document.documentElement.lang === "zh" ? "zh-CN" : "en-US",
      );
      node.dataset.display = String(value);
      if (progress < 1) active.set(name, requestAnimationFrame(frame));
    };
    active.set(name, requestAnimationFrame(frame));
  }
  return {
    records(rows, ready = true) {
      animate("memory", ready ? uniqueCount(rows, "memory") : null);
      animate("action", ready ? uniqueCount(rows, "action") : null);
    },
    complaints(value) {
      animate("complaints", value);
    },
  };
}
