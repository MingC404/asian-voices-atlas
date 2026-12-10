import { applyTranslations, currentLanguage, t } from "./i18n/ui";
import { element } from "./sidebar";
import {
  dataMode,
  submissionsEnabled,
  submitEventForModeration,
} from "./services/data";
import { validateEvent } from "../supabase/functions/_shared/validation";
import { mountChallenge } from "./verification";
export function setupSubmission(incidents, map) {
  const dialog = document.querySelector("#submission");
  const form = dialog.querySelector("form");
  const preview = dialog.querySelector("#preview");
  let coordinates = null, challenge = null, busy = false;
  const notice = dialog.querySelector(".notice");
  const refreshNotice = () => {
    notice.textContent = t(
      dataMode === "demo"
        ? "demoFormNotice"
        : submissionsEnabled
        ? "openNotice"
        : "closedNotice",
    );
    applyTranslations(dialog);
  };
  refreshNotice();
  document.addEventListener("ava:language", refreshNotice);
  form.elements.end.required = false;
  for (const r of incidents) {
    const option = element("option", r.title);
    option.value = r.id;
    form.elements.related.append(option);
  }
  function format() {
    const online = form.elements.format.value === "Online";
    for (const field of form.querySelectorAll("[data-place]")) {
      field.hidden = online;
      for (const input of field.querySelectorAll("input")) {
        input.required = !online &&
          ["city", "state", "venue"].includes(input.name);
      }
    }
    if (online) {
      coordinates = null;
      form.querySelector("#coordinates").textContent = t("noLocation");
    }
  }
  form.elements.format.onchange = format;
  format();
  document.querySelector("#submit-event").onclick = () => {
    challenge?.destroy();
    challenge = null;
    preview.hidden = true;
    form.hidden = false;
    dialog.showModal();
  };
  form.querySelector("#pick-location").onclick = () => {
    dialog.close();
    if(innerWidth<=760){document.querySelector('#sidebar').classList.remove('open');const toggle=document.querySelector('#mobile-toggle');toggle.setAttribute('aria-expanded','false');toggle.textContent=t('records');}
    map.pick();
    document.querySelector("#pick-notice").hidden = false;
  };
  function setLocation(value) {
    coordinates = value;
    form.querySelector("#coordinates").textContent = `${t("chosenLocation")}: ${
      value[1]
    }, ${value[0]}`;
    document.querySelector("#pick-notice").hidden = true;
    dialog.showModal();
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    form.elements.end.setCustomValidity("");
    if (
      form.elements.end.value &&
      form.elements.end.value <= form.elements.start.value
    ) {
      form.elements.end.setCustomValidity(t("endError"));
      form.elements.end.reportValidity();
      return;
    }
    if (!form.reportValidity()) return;
    if (busy) return;
    let payload;
    if (dataMode === "live") {
      payload = {
        title: form.elements.title.value,
        organizer_contact:form.elements.organizer_contact.value.trim()||null,
        submitter_contact:form.elements.submitter_contact.value.trim()||null,
        action_type: form.elements.type.value,
        format: form.elements.format.value,
        start_local: form.elements.start.value,
        end_local: form.elements.end.value || null,
        timezone: form.elements.timezone.value,
        city: form.elements.format.value === "Online"
          ? null
          : form.elements.city.value,
        state: form.elements.format.value === "Online"
          ? null
          : form.elements.state.value,
        public_location: form.elements.format.value === "Online"
          ? null
          : form.elements.venue.value,
        longitude: coordinates?.[0] ?? null,
        latitude: coordinates?.[1] ?? null,
        organizer: form.elements.organizer.value,
        description: form.elements.description.value,
        official_url: form.elements.url.value,
        related_incident_id: form.elements.related.value || null,
        publicly_announced: form.elements.announced.checked,
        public_venue_confirmed: form.elements.public_venue_confirmed.checked,
      };
      try {
        validateEvent(payload);
      } catch (error) {
        form.querySelector("#form-error").textContent =
          currentLanguage() === "zh" ? t("validationError") : error.message;
        return;
      }
    }
    form.querySelector("#form-error").textContent = "";
    preview.replaceChildren(
      element(
        "p",
        dataMode === "demo" ? t("notSaved") : t("notSent"),
        "eyebrow",
      ),
      element("h2", form.elements.title.value),
    );
    for (
      const [label, name] of [
        [t("type"), "type"],
        [t("format"), "format"],
        [t("start"), "start"],
        [t("end"), "end"],
        [t("timezone"), "timezone"],
        [t("organizer"), "organizer"],
        [t("url"), "url"],
        [t("description"), "description"],
      ]
    ) {
      preview.append(
        element(
          "p",
          `${label}: ${form.elements[name].value || t("notProvided")}`,
        ),
      );
    }
    if (form.elements.format.value !== "Online") {
      preview.append(
        element(
          "p",
          `${form.elements.venue.value} · ${form.elements.city.value}, ${form.elements.state.value}${
            coordinates ? " · " + coordinates.join(", ") : ""
          }`,
        ),
      );
    }
    if (form.elements.related.value) {
      preview.append(element(
        "p",
        `${t("relatedIncident")}: ${
          incidents.find((r) => r.id === form.elements.related.value).title
        }`,
      ));
    }
    preview.append(
      element(
        "p",
        t("workflow"),
      ),
    );
    const edit = element("button", t("edit"));
    edit.type = "button";
    edit.onclick = () => {
      challenge?.destroy();
      challenge = null;
      preview.hidden = true;
      form.hidden = false;
    };
    preview.append(edit);
    form.hidden = true;
    preview.hidden = false;
    if (!submissionsEnabled) {
      preview.append(
        element("p", t("disabled")),
      );
      return;
    }
    const widget = element("div", "");
    const status = element("p", "", "notice");
    status.setAttribute("role", "status");
    const send = element("button", t("send"), "primary");
    send.type = "button";
    send.disabled = true;
    preview.append(widget, status, send);
    try {
      challenge?.destroy();
      challenge = await mountChallenge(widget, "event");
      send.disabled = false;
    } catch (error) {
      status.textContent = currentLanguage() === "zh"
        ? t("requestError")
        : error.message;
      return;
    }
    send.onclick = async () => {
      if (busy) return;
      const token = challenge?.getToken();
      if (!token) {
        status.textContent = t("verifyFirst");
        return;
      }
      busy = true;
      send.disabled = true;
      edit.disabled = true;
      status.textContent = t("sending");
      try {
        const result = await submitEventForModeration(payload, token);
        preview.querySelector(".eyebrow").textContent = t("received") + ": " + result.id;
        status.textContent = `${t("received")}: ${result.id}. ${t("pending")}`;
        send.remove();
        edit.remove();
        challenge?.destroy();
        challenge = null;
      } catch (error) {
        status.textContent = currentLanguage() === "zh"
          ? t("requestError")
          : error.message;
        challenge?.reset();
        send.disabled = false;
        edit.disabled = false;
      } finally {
        busy = false;
      }
    };
  };
  dialog.addEventListener("cancel", (e) => {
    if (busy) e.preventDefault();
  });
  dialog.querySelector(".close").onclick = () => {
    if (!busy) {
      challenge?.destroy();
      challenge = null;
      dialog.close();
    }
  };
  form.elements.end.oninput = () => form.elements.end.setCustomValidity("");
  form.elements.start.oninput = () => form.elements.end.setCustomValidity("");
  return { setLocation };
}
