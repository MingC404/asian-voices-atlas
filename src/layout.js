const actionTypes = [
  "March",
  "Rally",
  "Vigil",
  "Memorial",
  "Petition",
  "Fundraiser",
  "Community Forum",
  "Other",
];
const options = (values) =>
  values.map((value) =>
    `<option value="${value}" data-value-label>${value}</option>`
  ).join("");
export function layout() {
  return `

<button id="mobile-toggle" aria-expanded="false" aria-controls="sidebar" data-i="records"></button>
<main><aside id="sidebar" data-aria="records"><div class="sidebar-brand"><a class="brand" href="./"><strong class="ava-logo">AVA</strong><span>Asian Voices Atlas</span></a><button id="language" data-aria="language"><span data-i="languageTarget"></span></button></div><div id="dataset-state" class="dataset-state"><strong id="mode-label"></strong><span id="data-summary"></span></div><div id="browse"><div class="sidebar-top">
<div class="modes" role="group" data-aria="layers"><button id="tab-memory" data-mode="memory" data-i="memory" aria-pressed="true"></button><button id="tab-action" data-mode="action" data-i="action" aria-pressed="true"></button></div>
<label class="search"><span class="sr-only" data-i="search"></span><input id="search" type="search" data-placeholder="search" autocomplete="off"></label>
<details id="filter-panel"><summary><span data-i="filters"></span><span id="filter-count"></span></summary><div class="filter-grid"><label><span data-i="type"></span><select id="type"><option value="" data-i="allTypes"></option></select></label><label data-action-filter><span data-i="timing"></span><select id="timing"><option value="all" data-i="allStatuses"></option>${
    options(["active", "upcoming", "ongoing", "past", "cancelled"])
  }</select></label><label data-action-filter><span data-i="format"></span><select id="format"><option value="" data-i="allFormats"></option>${
    options(["In person", "Online", "Hybrid"])
  }</select></label><div class="date-range"><label><span data-i="yearFrom"></span><input id="year" type="number" min="1600" max="2100" data-placeholder="allYears"></label><label><span data-i="yearThrough"></span><input id="yearend" type="number" min="1600" max="2100" data-placeholder="sameYear"></label></div><div class="date-range"><label><span data-i="from"></span><input id="from" type="date"></label><label><span data-i="to"></span><input id="to" type="date"></label></div></div></details>
<div class="result-toolbar"><span id="count" role="status"></span><button id="clear" data-i="clear"></button></div></div><p id="data-status" role="status" hidden></p><p id="link-status" role="status" hidden></p><details id="record-list"><summary id="record-list-heading" data-i="browseRecords"></summary><div id="results" data-aria="matchingRecords"></div></details></div><footer class="sidebar-footer"><button id="submit-event" class="primary" data-i="submitClosed"></button><div><button data-info="about" data-i="about"></button><button data-info="methodology" data-i="dataSources"></button></div></footer></aside>
<section class="map-section" data-aria="atlas"><div id="map"></div><div id="map-counters" aria-label="Dataset counts"><button data-counter="memory"><strong id="counter-memory">0</strong><span data-i="memory"></span></button><button data-counter="action"><strong id="counter-action">0</strong><span data-i="actions"></span></button><button data-counter="complaints"><strong id="counter-complaints">?</strong><span data-i="reportedComplaints"></span></button></div><dialog id="details" class="record-popup" aria-labelledby="detail-title" hidden></dialog><div class="map-shortcuts"><button id="nation" data-i="nation"></button><button id="ny" data-i="ny"></button></div><p id="map-status" role="status" data-i="mapLoading"></p><p id="pick-notice" hidden data-i="pickNotice"></p><div class="legend"><span><i class="dot"></i><span data-i="memory"></span></span><span><i class="diamond"></i><span data-i="action"></span></span><small data-i="mixed"></small></div></section></main>
<dialog id="info"><button class="close" data-aria="close">×</button><div id="info-content"></div></dialog>
<dialog id="submission"><button class="close" data-aria="close">×</button><h2 data-i="submit"></h2><p class="notice"></p><form><div class="form-grid">
<label class="wide"><span data-i="eventTitle"></span><input name="title" required maxlength="160"></label><label><span data-i="type"></span><select name="type">${
    options(actionTypes)
  }</select></label><label><span data-i="format"></span><select name="format">${
    options(["In person", "Online", "Hybrid"])
  }</select></label><label><span data-i="start"></span><input name="start" type="datetime-local" required></label><label><span data-i="end"></span><input name="end" type="datetime-local"></label><label class="wide"><span data-i="timezone"></span><select name="timezone">${
    options([
      "America/New_York",
      "America/Chicago",
      "America/Denver",
      "America/Los_Angeles",
      "America/Anchorage",
      "America/Vancouver",
      "America/Edmonton",
      "America/Toronto",
      "America/Montreal",
      "America/Halifax",
      "Pacific/Honolulu",
      "UTC",
    ])
  }</select></label><label data-place><span data-i="city"></span><input name="city" maxlength="100"></label><label data-place><span data-i="state"></span><input name="state" maxlength="50"></label><label class="wide" data-place><span data-i="venue"></span><input name="venue" maxlength="240"></label><div class="wide" data-place><button id="pick-location" type="button" data-i="pick"></button><small id="coordinates" data-i="noLocation"></small></div><label class="wide"><span data-i="organizer"></span><input name="organizer" required maxlength="160"></label><label class="wide"><span data-i="organizerContact"></span><input name="organizer_contact" maxlength="240" autocomplete="off"></label><label class="wide"><span data-i="submitterContact"></span><input name="submitter_contact" maxlength="240" autocomplete="off"></label><p class="wide" data-i="contactPrivacy"></p><label class="wide"><span data-i="url"></span><input name="url" type="url" pattern="https?://.+" required maxlength="1000" placeholder="https://"></label><label class="wide"><span data-i="description"></span><textarea name="description" required maxlength="4000" rows="4"></textarea></label><label class="wide"><span data-i="relatedIncident"></span><select name="related"><option value="" data-i="none"></option></select></label><label class="wide checkbox"><input name="announced" type="checkbox" required><span data-i="announced"></span></label><label class="wide checkbox"><input name="public_venue_confirmed" type="checkbox" required><span data-i="privacy"></span></label></div><p id="form-error" role="alert"></p><button class="primary" type="submit" data-i="preview"></button></form><div id="preview" hidden></div></dialog>`;
}
