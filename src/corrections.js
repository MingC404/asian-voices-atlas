import { element } from "./sidebar";
import { applyTranslations, currentLanguage, t } from "./i18n/ui";
import { submissionsEnabled, submitCorrectionReport } from "./services/data";
import { validateCorrection } from "../supabase/functions/_shared/validation";
import { mountChallenge } from "./verification";
export function setupCorrections() {
  const dialog = document.createElement("dialog");
  dialog.id = "correction";
  dialog.innerHTML =
    '<button type="button" class="close" data-aria="close">×</button><h2 data-i="report"></h2><p id="correction-record"></p><p data-i="reportPrivacy"></p><form><label><span data-i="issue"></span><select name="issue_type"><option value="incorrect_information" data-value-label>Incorrect information</option><option value="cancelled" data-value-label>Cancelled</option><option value="privacy" data-value-label>Privacy</option><option value="unsafe" data-value-label>Unsafe</option><option value="other" data-value-label>Other</option></select></label><label><span data-i="description"></span><textarea name="description" required minlength="10" maxlength="2000" rows="4"></textarea></label><label><span data-i="sourceUrl"></span><input name="source_url" type="url" maxlength="1000"></label><div id="correction-challenge"></div><p role="status" id="correction-status"></p><button type="submit" class="primary" data-i="sendReport"></button></form>';
  document.body.append(dialog);
  applyTranslations(dialog);
  const form = dialog.querySelector("form"),
    status = dialog.querySelector("#correction-status"),
    send = form.querySelector("button");
  let record, challenge, busy = false;
  dialog.querySelector(".close").onclick = () => {
    if (!busy) {
      challenge?.destroy();
      challenge = null;
      dialog.close();
    }
  };
  dialog.addEventListener("cancel", (e) => {
    if (busy) e.preventDefault();
    else {
      challenge?.destroy();
      challenge = null;
    }
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy || !submissionsEnabled) return;
    const payload = {
      record_id: record.id,
      record_type: record.kind === "memory" ? "incident" : "event",
      issue_type: form.elements.issue_type.value,
      description: form.elements.description.value,
      source_url: form.elements.source_url.value || null,
    };
    try {
      validateCorrection(payload);
    } catch (error) {
      status.textContent = currentLanguage() === "zh"
        ? t("requestError")
        : error.message;
      return;
    }
    const token = challenge?.getToken();
    if (!token) {
      status.textContent = t("verifyFirst");
      return;
    }
    busy = true;
    send.disabled = true;
    status.textContent = t("reportSending");
    try {
      const result = await submitCorrectionReport(payload, token);
      status.textContent = `${t("reportReceived")}: ${result.id}. ${
        t("reportPending")
      }`;
      challenge?.destroy();
      challenge = null;
    } catch (error) {
      status.textContent = currentLanguage() === "zh"
        ? t("requestError")
        : error.message;
      challenge?.reset();
      send.disabled = false;
    } finally {
      busy = false;
    }
  };
  return async (r) => {
    record = r;
    applyTranslations(dialog);
    form.reset();
    challenge?.destroy();
    challenge = null;
    status.textContent = submissionsEnabled
      ? t("verifyFirst")
      : t("reportDisabled");
    dialog.querySelector("#correction-record").replaceChildren(
      element("strong", r.title),
    );
    send.disabled = true;
    dialog.showModal();
    if (submissionsEnabled) {
      try {
        challenge = await mountChallenge(
          dialog.querySelector("#correction-challenge"),
          "correction",
        );
        send.disabled = false;
      } catch (error) {
        status.textContent = currentLanguage() === "zh"
          ? t("requestError")
          : error.message;
      }
    }
  };
}
