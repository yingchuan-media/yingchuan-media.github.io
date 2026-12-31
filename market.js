import catalog from "./assets/market-data.js?v=ca84c5d";

const market = document.querySelector("#market");
const filters = market.querySelector(".market-filters");
const category = market.querySelector(".market-tools select");
const search = market.querySelector("input");
const clear = market.querySelector(".market-search button");
const list = market.querySelector(".market-list");
const empty = market.querySelector(".market-empty");
const status = market.querySelector('[role="status"]');
const pager = market.querySelector(".market-pager");
const [previous, next] = pager.querySelectorAll("button");
const pages = pager.querySelector("select");
const detail = market.querySelector("dialog");
const roomy = matchMedia("(min-width: 1152px) and (min-height: 880px)");
let pageSize = roomy.matches ? 9 : 6;

const labels = Object.fromEntries([...category.options].map((opt) => [opt.value, opt.text]));
labels["public-vod"] = "公共点播";
labels["public-live"] = "公共直播";
const categoryIcons = {
  video: "movie",
  shortdrama: "flame",
  live: "broadcast",
  music: "music",
  novel: "book-2",
  comic: "photo",
  cloud: "cloud",
  tool: "tools",
  rss: "rss",
  "public-vod": "stack-2",
  "public-live": "device-tv",
};
const brandIcons = new Map([
  ["B站", "brand-bilibili"],
  ["B站音乐", "brand-bilibili"],
  ["YouTube", "brand-youtube"],
  ["YouTube Music", "brand-youtube"],
  ["QQ 音乐", "brand-qq"],
  ["抖音", "brand-tiktok"],
  ["Google Drive", "brand-google-drive"],
  ["OneDrive", "brand-onedrive"],
  ["维基文库", "brand-wikipedia"],
  ["Twitch", "brand-twitch"],
]);

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(svg.namespaceURI, "use");
  use.setAttribute("href", "assets/icons.svg?v=market#" + name);
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  svg.append(use);
  return svg;
}

function mark(item) {
  const tile = document.createElement("span");
  tile.className = "market-icon";
  tile.dataset.type = item.type;
  tile.append(icon(brandIcons.get(item.name) ?? categoryIcons[item.type]));
  return tile;
}

function openDetail(item) {
  const identity = detail.querySelector(".market-identity");
  identity.querySelector(".market-icon")?.remove();
  identity.prepend(mark(item));
  identity.querySelector("h3").textContent = item.name;
  identity.querySelector("p").textContent = labels[item.type];
  detail.querySelector("#market-description").textContent = item.description;
  const info = detail.querySelector("dl");
  info.hidden = !item.version;
  const fields = [item.author, item.version, item.minAppVersion];
  info.querySelectorAll("dd").forEach((field, i) => (field.textContent = fields[i] ?? ""));
  detail.querySelector(".market-note").textContent = item.version
    ? "兼容版本与应用版本分别编号。请在支持市场的客户端查看设备兼容性和所需权限。"
    : "请在支持市场的客户端预览来源，核对内容和权限后再确认导入。";
  detail.showModal();
}
detail.querySelector("button").addEventListener("click", () => detail.close());
detail.addEventListener("click", (event) => {
  if (event.target !== detail) return;
  const box = detail.getBoundingClientRect();
  if (
    event.clientX < box.left ||
    event.clientX > box.right ||
    event.clientY < box.top ||
    event.clientY > box.bottom
  )
    detail.close();
});

function row(item) {
  const li = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-haspopup", "dialog");
  const copy = document.createElement("span");
  const name = document.createElement("strong");
  const meta = document.createElement("small");
  name.textContent = item.name;
  meta.textContent = labels[item.type] + (item.version ? " · v" + item.version : "");
  copy.append(name, meta);
  button.append(mark(item), copy, icon("chevron-right"));
  button.addEventListener("click", () => openDetail(item));
  li.append(button);
  return li;
}

let matches;
function showPage(page) {
  const start = page * pageSize;
  const results = matches.slice(start, start + pageSize);
  list.replaceChildren(...results.map(row));
  pages.selectedIndex = page;
  previous.disabled = page === 0;
  next.disabled = start + pageSize >= matches.length;
  status.textContent = results.length
    ? `第 ${start + 1}–${start + results.length} 项，共 ${matches.length} 项`
    : "共 0 项";
}

function changePage(page) {
  showPage(page);
  // Keep the first result in view on small screens, including the last, shorter page.
  if (list.getBoundingClientRect().top < document.querySelector(".header").offsetHeight) {
    list.scrollIntoView({ block: "start", behavior: "instant" });
    list.querySelector("button").focus({ preventScroll: true });
  }
}

function normalize(text) {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

function filter(start = 0) {
  const query = normalize(search.value);
  clear.hidden = !search.value;
  matches = catalog.filter((item) => {
    const group = item.type.startsWith("public-") ? "public" : item.type;
    if (category.value !== "all" && group !== category.value) return false;
    const alias = item.name.startsWith("B站") ? "bilibili 哔哩哔哩" : "";
    return (
      !query ||
      [item.name, labels[item.type], labels[group], item.description, alias].some((text) =>
        normalize(text).includes(query),
      )
    );
  });
  const count = Math.ceil(matches.length / pageSize);
  pages.replaceChildren(
    ...Array.from({ length: count }, (_, i) => new Option(`${i + 1} / ${count}`)),
  );
  pager.hidden = count <= 1;
  empty.hidden = matches.length !== 0;
  list.hidden = !matches.length;
  showPage(Math.floor(start / pageSize));
}

function selectCategory(value) {
  category.value = value;
  for (const button of filters.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.value === value));
  }
  filter();
}

for (const option of category.options) {
  const button = document.createElement("button");
  button.type = "button";
  button.value = option.value;
  button.textContent = option.text;
  button.setAttribute("aria-controls", list.id);
  button.addEventListener("click", () => selectCategory(option.value));
  filters.append(button);
}
category.addEventListener("change", () => selectCategory(category.value));
search.addEventListener("input", () => filter());
roomy.addEventListener("change", () => {
  const start = Math.max(0, pages.selectedIndex) * pageSize;
  pageSize = roomy.matches ? 9 : 6;
  filter(start);
});
document.querySelectorAll("[data-market-category]").forEach((link) => {
  link.addEventListener("click", () => {
    search.value = "";
    selectCategory(link.dataset.marketCategory);
  });
});
clear.addEventListener("click", () => {
  search.value = "";
  filter();
  search.focus();
});
empty.querySelector("button").addEventListener("click", () => {
  search.value = "";
  selectCategory("all");
  search.focus();
});
previous.addEventListener("click", () => changePage(pages.selectedIndex - 1));
next.addEventListener("click", () => changePage(pages.selectedIndex + 1));
pages.addEventListener("change", () => changePage(pages.selectedIndex));

selectCategory(category.value);
market.querySelector(".market-preview").hidden = true;
market.querySelector(".market-tools").hidden = false;
market.querySelector(".market-body").hidden = false;
