// Keep the published study text and links as the single source for search.
const filter = document.querySelector("#filter");
const clear = document.querySelector("#clear-filter");
const matches = document.querySelector("#matches");
const topics = document.querySelector(".study-tools details");
const groups = [...document.querySelectorAll(".study-group")];
const entries = [...document.querySelectorAll(".latest-study, .study-group dt")].map((entry) => {
  const description = entry.matches("dt") ? entry.nextElementSibling : null;
  const section = entry.closest(".study-group");
  const elements = [entry, description, section?.querySelector("h2")];
  return {
    entry,
    description,
    text: elements.map((el) => el?.textContent).join(" ").toLowerCase(),
  };
});

function search() {
  clear.hidden = !filter.value;
  const terms = filter.value.trim().toLowerCase().split(/\s+/);
  let count = 0;
  for (const { entry, description, text } of entries) {
    const shown = terms.every((term) => text.includes(term));
    entry.hidden = !shown;
    if (description) description.hidden = !shown;
    if (shown) count++;
  }
  for (const group of groups) {
    group.hidden = !group.querySelector("dt:not([hidden])");
  }
  matches.value = count ? count + (count === 1 ? " study" : " studies") : "No studies found. Try another keyword.";
}

// A study's primary action otherwise sits below an entire results figure on a phone.
for (const study of document.querySelectorAll(".latest-study")) {
  const title = study.querySelector("h2");
  const primary = study.querySelector("nav a");
  if (!title || !primary) continue;
  const link = document.createElement("a");
  link.href = primary.href;
  link.textContent = title.textContent;
  title.replaceChildren(link);
}

clear.addEventListener("click", () => {
  filter.value = "";
  search();
  filter.focus();
});
filter.addEventListener("input", search);
filter.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    filter.value = "";
    search();
  }
});
topics.addEventListener("click", (event) => {
  if (event.target.closest("a")) {
    filter.value = "";
    search();
    topics.open = false;
  }
});
search();
filter.closest('[role="search"]').hidden = false;
