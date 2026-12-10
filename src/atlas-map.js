import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { t } from "./i18n/ui";
export function createMap(onSelect, onLocation) {
  const map = new maplibregl.Map({
    container: "map",
    style: "https://tiles.openfreemap.org/styles/positron",
    bounds: [[-125, 24], [-66, 50]],
    fitBoundsOptions: { padding: 30 },
    attributionControl: true,
  });
  map.addControl(new maplibregl.NavigationControl(), "top-right");
  let ready = false,
    records = [],
    selected = null,
    picking = false,
    statistics = null,
    onPrecinct = null;
  let detailsOpen = false, hoverPopup = null;
  function hideRecordPopup() {
    const node = document.querySelector("#details");
    if (node?.open) node.close();
    detailsOpen = false;
  }
  const data = () => ({
    type: "FeatureCollection",
    features: records.filter((r) => r.coordinates).map((r) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: r.coordinates },
      properties: { id: r.id, kind: r.kind, selected: r.id === selected },
    })),
  });
  function update() {
    if (ready) {
      map.getSource("records").setData(
        data(),
      );
      map.getSource("precincts").setData(
        statistics || { type: "FeatureCollection", features: [] },
      );
    }
  }
  map.on("load", () => {
    for (const layer of map.getStyle().layers) {
      if (layer.type === "background") {
        map.setPaintProperty(layer.id, "background-color", "#F2F3F5");
      }
      if (layer.type === "line" && /road|transport/i.test(layer.id)) {
        map.setPaintProperty(layer.id, "line-opacity", .45);
        map.setPaintProperty(layer.id, "line-color", "#CCD2DB");
      }
      if (layer.type === "symbol" && /road|poi|minor|suburb/i.test(layer.id)) {
        map.setLayoutProperty(layer.id, "visibility", "none");
      }
      if (layer.type === "fill" && /water/i.test(layer.id)) {
        map.setPaintProperty(layer.id, "fill-color", "#E0E5EB");
      }
    }
    map.addSource("precincts", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
    map.addLayer({
      id: "precinct-fill",
      source: "precincts",
      type: "fill",
      paint: {
        "fill-color": ["case", ["==", ["get", "missing"], true], "#BCC1C8", [
          "step",
          ["get", "count"],
          "#F2F3F5",
          1,
          "#FCDADD",
          5,
          "#F6A0AB",
          10,
          "#F45F78",
          20,
          "#F00024",
        ]],
        "fill-opacity": 0.55,
      },
    });
    map.addLayer({
      id: "precinct-line",
      source: "precincts",
      type: "line",
      paint: { "line-color": "#69717D", "line-width": 1 },
    });
    map.on(
      "click",
      "precinct-fill",
      (e) => onPrecinct?.(e.features[0].properties),
    );
    map.addSource("records", {
      type: "geojson",
      data: data(),
      cluster: true,
      clusterRadius: 42,
      clusterMaxZoom: 11,
      clusterProperties: {
        memory_count: ["+", ["case", ["==", ["get", "kind"], "memory"], 1, 0]],
        action_count: ["+", ["case", ["==", ["get", "kind"], "action"], 1, 0]],
      },
    });
    const cluster = ["has", "point_count"],
      mixed = ["all", cluster, [">", ["get", "memory_count"], 0], [">", [
        "get",
        "action_count",
      ], 0]];
    map.addLayer({
      id: "clusters-memory",
      type: "circle",
      source: "records",
      filter: ["all", cluster, ["==", ["get", "action_count"], 0]],
      paint: {
        "circle-color": "#F00024",
        "circle-radius": 19,
        "circle-stroke-color": "white",
        "circle-stroke-width": 2,
      },
    });
    map.addLayer({
      id: "clusters-action",
      type: "circle",
      source: "records",
      filter: ["all", cluster, ["==", ["get", "memory_count"], 0]],
      paint: {
        "circle-color": "#002FA7",
        "circle-radius": 19,
        "circle-stroke-color": "white",
        "circle-stroke-width": 2,
      },
    });
    map.addLayer({
      id: "clusters-mixed",
      type: "circle",
      source: "records",
      filter: mixed,
      paint: {
        "circle-color": "white",
        "circle-radius": 24,
        "circle-stroke-color": "#69717D",
        "circle-stroke-width": 1,
      },
    });
    map.addLayer({
      id: "cluster-count",
      type: "symbol",
      source: "records",
      filter: ["all", cluster, ["any", ["==", ["get", "memory_count"], 0], [
        "==",
        ["get", "action_count"],
        0,
      ]]],
      layout: {
        "text-field": ["get", "point_count_abbreviated"],
        "text-size": 11,
        "text-allow-overlap": true,
      },
      paint: { "text-color": "white" },
    });
    map.addLayer({
      id: "mixed-count",
      type: "symbol",
      source: "records",
      filter: mixed,
      layout: {
        "text-field": [
          "format",
          ["to-string", ["get", "memory_count"]],
          { "text-color": "#F00024" },
          " / ",
          { "text-color": "#69717D" },
          ["to-string", ["get", "action_count"]],
          { "text-color": "#002FA7" },
        ],
        "text-size": 11,
        "text-allow-overlap": true,
      },
    });
    map.addLayer({
      id: "memory",
      type: "circle",
      source: "records",
      filter: ["all", ["!", cluster], ["==", ["get", "kind"], "memory"]],
      paint: {
        "circle-color": "#F00024",
        "circle-radius": ["case", ["get", "selected"], 10, 7],
        "circle-stroke-color": "white",
        "circle-stroke-width": 2,
      },
    });
    map.addLayer({
      id: "actions",
      type: "circle",
      source: "records",
      filter: ["all", ["!", cluster], ["==", ["get", "kind"], "action"]],
      paint: {
        "circle-color": "#002FA7",
        "circle-radius": ["case", ["get", "selected"], 10, 7],
        "circle-stroke-color": "white",
        "circle-stroke-width": 2,
      },
    });
    for (
      const layer of ["clusters-memory", "clusters-action", "clusters-mixed"]
    ) {
      map.on("click", layer, async (e) => {
        if (picking) return;
        const f = e.features[0],
          zoom = await map.getSource("records").getClusterExpansionZoom(
            f.properties.cluster_id,
          );
        map.easeTo({ center: f.geometry.coordinates, zoom });
      });
    }
    for (const layer of ["memory", "actions"]) {
      map.on("click", layer, (e) => {
        if (!picking) {
          const ids = [...new Set(e.features.map((f) => f.properties.id))];
          if (ids.length > 1) {
            const box = document.createElement("div");
            const title = document.createElement("p");
            title.textContent = t("overlap");
            box.append(title);
            for (const id of ids) {
              const b = document.createElement("button");
              b.textContent = records.find((r) => r.id === id)?.title || id;
              b.onclick = () => {
                popup.remove();
                onSelect(id);
              };
              box.append(b);
            }
            const popup = new maplibregl.Popup().setLngLat(e.lngLat)
              .setDOMContent(box).addTo(map);
          } else onSelect(ids[0]);
        }
      });
      map.on(
        "mouseenter",
        layer,
        (e) => {
          map.getCanvas().style.cursor = "pointer";
          if (detailsOpen || !matchMedia("(pointer:fine)").matches) return;
          const r = records.find((r) => r.id === e.features[0].properties.id);
          if (!r) return;
          const node = document.createElement("div");
          const title = document.createElement("strong");
          title.textContent = document.documentElement.lang === "zh"
            ? r.title_zh || r.title
            : r.title;
          const place = document.createElement("p");
          place.textContent = [r.city, r.state].filter(Boolean).join(", ");
          node.append(title, place);
          hoverPopup?.remove();
          hoverPopup = new maplibregl.Popup({
            closeButton: false,
            closeOnClick: false,
            className: "ava-hover",
            offset: 12,
          }).setLngLat(e.lngLat).setDOMContent(node).addTo(map);
        },
      );
      map.on(
        "mouseleave",
        layer,
        () => {
          map.getCanvas().style.cursor = picking ? "crosshair" : "";
          hoverPopup?.remove();
          hoverPopup = null;
        },
      );
    }
    ready = true;
    update();
    document.querySelector("#map-status").hidden = true;
  });
  map.on("error", () => {
    const status = document.querySelector("#map-status");
    status.hidden = false;
    status.textContent = t("mapError");
  });
  map.on("click", (e) => {
    if (picking) {
      picking = false;
      map.getCanvas().style.cursor = "";
      onLocation([
        Number(e.lngLat.lng.toFixed(5)),
        Number(e.lngLat.lat.toFixed(5)),
      ]);
    }
  });
  return {
    hideRecordPopup,
    showRecordPopup(record, node) {
      hoverPopup?.remove();
      hoverPopup = null;
      detailsOpen = true;
      node.className = "record-popup " + record.kind;
      node.hidden = false;
      if (!node.open) node.showModal();
    },
    setStatistics(value, callback) {
      statistics = value;
      onPrecinct = callback;
      update();
    },
    navigate(coords) {
      map.flyTo({ center: coords, zoom: 11, duration: 700 });
    },
    setRecords(value) {
      records = value;
      update();
    },
    fitRecords(value) {
      const points = value.filter((r) => r.coordinates).map((r) =>
        r.coordinates
      );
      if (!points.length) return;
      if (points.length === 1) {
        map.flyTo({ center: points[0], zoom: 8, duration: 700 });
        return;
      }
      map.fitBounds([[
        Math.min(...points.map((p) => p[0])),
        Math.min(...points.map((p) => p[1])),
      ], [
        Math.max(...points.map((p) => p[0])),
        Math.max(...points.map((p) => p[1])),
      ]], { padding: 55, maxZoom: 10, duration: 700 });
    },
    select(record) {
      selected = record?.id;
      update();
      if (record?.coordinates) {
        map.flyTo({
          center: record.coordinates,
          duration: 700,
          zoom: record.location_precision === "city" ? 8 : 10,
        });
      }
    },
    nation() {
      map.fitBounds([[-125, 24], [-66, 50]], { padding: 30, duration: 700 });
    },
    ny() {
      map.flyTo({ center: [-73.98, 40.73], zoom: 10, duration: 700 });
    },
    pick() {
      picking = true;
      map.getCanvas().style.cursor = "crosshair";
    },
    resize() {
      map.resize();
    },
    translate() {
      for (
        const [selector, key] of [[".maplibregl-ctrl-zoom-in", "zoomIn"], [
          ".maplibregl-ctrl-zoom-out",
          "zoomOut",
        ], [".maplibregl-ctrl-compass", "compass"]]
      ) {
        const button = document.querySelector(selector);
        if (button) {
          button.title = t(key);
          button.setAttribute("aria-label", t(key));
        }
      }
      const status = document.querySelector("#map-status");
      if (!status.hidden) {
        status.textContent = t(ready ? "mapError" : "mapLoading");
      }
    },
  };
}
