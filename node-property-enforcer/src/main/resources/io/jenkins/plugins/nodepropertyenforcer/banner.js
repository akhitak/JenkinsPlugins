// No form submissions, page reloads, console edits, or automatic disconnections.
(() => {
  const banner = document.getElementById("node-property-banner");
  const main = document.getElementById("main-panel");
  if (!banner || !main || typeof window.fetch !== "function") return;
  if (document.querySelector('form[data-node-policy-guard="true"]')) return;
  const heading = main.querySelector("h1");
  if (heading) heading.after(banner);
  else main.append(banner);
  const autoRefresh = banner.dataset.autoRefresh !== "false";
  let previous = "";
  let interval = 30000;
  let timer;
  let controller;
  let stopped = false;

  window.addEventListener("pagehide", () => {
    stopped = true;
    window.clearTimeout(timer);
    if (controller) controller.abort();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      stopped = false;
      refresh();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !previous) {
      window.clearTimeout(timer);
      refresh();
    }
  });

  function render(state) {
    if (document.querySelector('form[data-node-policy-guard="true"]')) {
      banner.hidden = true;
      return;
    }
    const signature = JSON.stringify(state);
    if (signature === previous) return;
    previous = signature;
    banner.replaceChildren();
    banner.hidden = state.problems.length === 0;
    if (banner.hidden) return;
    const title = document.createElement("strong");
    title.textContent = state.blockBuilds ? "Attention:" : "Warning:";
    banner.append(title, " ");
    describeBuildPolicy(state);
    for (const problem of state.problems) {
      const row = document.createElement("div");
      row.append(document.createTextNode((state.buildPage ? problem.node + ": " : "") + problem.message + " "));
      if (problem.url) {
        const link = document.createElement("a");
        link.textContent = "Configure agent";
        link.href = problem.url;
        row.append(link);
      } else {
        row.append(document.createTextNode("You need permission to edit this agent."));
      }
      banner.append(row);
    }
  }

  function describeBuildPolicy(state) {
    if (state.buildPage) {
      const status = state.building ? "This build can keep running." : "This build has finished.";
      const effect = state.blockBuilds
        ? "The agents listed below need these settings to start new builds."
        : "The agents listed below can still run builds.";
      banner.append(status + " " + effect);
    } else {
      banner.append(state.blockBuilds
        ? "This agent needs the required settings to run a build."
        : "Check agent settings. This agent can still run builds.");
    }
  }

  function refresh() {
    if (stopped || !document.contains(banner) || controller) return;
    if (document.hidden) {
      timer = window.setTimeout(refresh, interval);
      return;
    }
    controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    fetch(banner.dataset.statusUrl, {cache: "no-store", credentials: "same-origin", signal: controller.signal})
      .then(response => {
        if (!response.ok) throw new Error("Status unavailable");
        return response.json();
      })
      .then(payload => {
        const state = payload.data || payload;
        if (!state || !Array.isArray(state.problems)) throw new Error("Invalid status response");
        interval = Number.isFinite(state.refreshSeconds) ? Math.min(300, Math.max(15, state.refreshSeconds)) * 1000 : 30000;
        if (!stopped) render(state);
      })
      .catch(() => { /* Keep any existing warning if a status request fails. */ })
      .finally(() => {
        window.clearTimeout(timeout);
        controller = null;
        if (!stopped && autoRefresh) timer = window.setTimeout(refresh, interval);
      });
  }
  refresh();
})();
