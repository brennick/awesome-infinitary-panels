(() => {
  const form = document.querySelector(".filters");
  const panels = [...document.querySelectorAll(".panel")];
  const count = document.querySelector(".count");
  const empty = document.querySelector(".empty");
  const fields = ["q", "category", "source", "access"];

  function apply() {
    const wanted = Object.fromEntries(fields.map((name) => [name, form.elements[name].value]));
    const words = wanted.q.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const panel of panels) {
      const match =
        words.every((word) => panel.dataset.search.includes(word)) &&
        ["category", "access"].every((name) => !wanted[name] || panel.dataset[name].split(" ").includes(wanted[name])) &&
        (!wanted.source || panel.dataset.source === wanted.source);
      panel.hidden = !match;
      shown += match ? 1 : 0;
    }
    for (const section of document.querySelectorAll("main section")) {
      section.hidden = !section.querySelector(".panel:not([hidden])");
    }
    count.textContent = shown === panels.length ? `${shown} panels` : `${shown} of ${panels.length} panels`;
    empty.hidden = shown > 0;
    const query = new URLSearchParams(Object.entries(wanted).filter(([, value]) => value));
    history.replaceState(null, "", `${location.pathname}${query.size ? `?${query}` : ""}${location.hash}`);
  }

  function restore() {
    const query = new URLSearchParams(location.search);
    for (const name of fields) {
      const field = form.elements[name];
      field.value = query.get(name) ?? "";
      // An unknown value in a shared link selects nothing, which reads as "All".
      if (field.selectedIndex === -1) field.value = "";
    }
    apply();
  }

  // A link to one panel wins over filters that would hide it.
  function reveal() {
    const target = panels.find((panel) => `#${panel.id}` === location.hash);
    if (!target) return;
    if (target.hidden) clear();
    target.querySelector("details").open = true;
    target.scrollIntoView();
  }

  function clear() {
    for (const name of fields) form.elements[name].value = "";
    apply();
  }

  form.hidden = false;
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("input", apply);
  form.addEventListener("reset", (event) => {
    event.preventDefault();
    clear();
  });
  document.querySelector(".clear").addEventListener("click", () => {
    clear();
    form.elements.q.focus();
  });
  window.addEventListener("hashchange", reveal);
  restore();
  reveal();

  const checked = Date.parse(document.querySelector("time").dateTime);
  document.querySelector(".stale").hidden = Date.now() - checked <= 8 * 86_400_000;
})();
