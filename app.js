const GNEWS_BASE = "https://news.google.com/rss";
const GNEWS_PARAMS = "hl=zh-CN&gl=CN&ceid=CN:zh-Hans";
const gnewsUrl = (topic) =>
  topic
    ? `${GNEWS_BASE}/headlines/section/topic/${topic}?${GNEWS_PARAMS}`
    : `${GNEWS_BASE}?${GNEWS_PARAMS}`;

const FEEDS = [
  { name: "要聞", url: gnewsUrl(), category: "要聞", gnews: true },
  { name: "國際", url: gnewsUrl("WORLD"), category: "國際", gnews: true },
  { name: "財經", url: gnewsUrl("BUSINESS"), category: "財經", gnews: true },
  { name: "科技", url: gnewsUrl("TECHNOLOGY"), category: "科技", gnews: true },
  { name: "體育", url: gnewsUrl("SPORTS"), category: "體育", gnews: true },
  { name: "娛樂", url: gnewsUrl("ENTERTAINMENT"), category: "娛樂", gnews: true },
  {
    name: "BBC 中文",
    url: "https://feeds.bbci.co.uk/zhongwen/simp/rss.xml",
    category: "國際",
  },
  {
    name: "FT 中文網",
    url: "https://www.ftchinese.com/rss/news",
    category: "財經",
  },
  {
    name: "IT之家",
    url: "https://www.ithome.com/rss/",
    category: "科技",
  },
];

const CATEGORY_ORDER = ["全部", "要聞", "國際", "財經", "科技", "體育", "娛樂"];

const PROXY_CHANNELS = [
  {
    name: "corseuorg",
    run: async (feed) => {
      const res = await fetchWithTimeout(`https://cors.eu.org/${feed.url}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseXmlFeed(await res.text(), feed);
    },
  },
  {
    name: "corsproxy-org",
    run: async (feed) => {
      const res = await fetchWithTimeout(
        `https://corsproxy.org/?url=${encodeURIComponent(feed.url)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseXmlFeed(await res.text(), feed);
    },
  },
  {
    name: "allorigins-raw",
    run: async (feed) => {
      const res = await fetchWithTimeout(
        `https://api.allorigins.win/raw?url=${encodeURIComponent(feed.url)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseXmlFeed(await res.text(), feed);
    },
  },
  {
    name: "corsproxy",
    run: async (feed) => {
      const res = await fetchWithTimeout(
        `https://corsproxy.io/?url=${encodeURIComponent(feed.url)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseXmlFeed(await res.text(), feed);
    },
  },
  {
    name: "allorigins-get",
    run: async (feed) => {
      const res = await fetchWithTimeout(
        `https://api.allorigins.win/get?url=${encodeURIComponent(feed.url)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json.contents) throw new Error("allorigins 無傳回內容");
      return parseXmlFeed(json.contents, feed);
    },
  },
  {
    name: "codetabs",
    run: async (feed) => {
      const res = await fetchWithTimeout(
        `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(feed.url)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseXmlFeed(await res.text(), feed);
    },
  },
];

const FETCH_TIMEOUT = 15000;
const MAX_CONCURRENT = 3;
const FEED_ATTEMPTS = 3;
const RETRY_DELAY = 800;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithConcurrency(tasks, limit) {
  const results = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next++;
      try {
        results[i] = { status: "fulfilled", value: await tasks[i]() };
      } catch (err) {
        results[i] = { status: "rejected", reason: err };
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, tasks.length) }, worker)
  );
  return results;
}

const FALLBACK_NEWS = [
  {
    title: "環球市場焦點：央行利率決策牽動股市走向",
    desc: "多國央行本週陸續公布利率決策，市場密切關注貨幣政策走向對環球股市及匯市的影響，分析師預期波動將持續。",
    link: "https://example.com/news/finance-1",
    category: "財經",
    source: "示範來源",
    pubDate: new Date(Date.now() - 1 * 3600e3).toISOString(),
  },
  {
    title: "國際峰會閉幕 多國領袖就氣候議題達成共識",
    desc: "為期三日的國際峰會閉幕，與會領袖就減排目標及能源轉型達成多項共識，但落實細節仍有待後續談判。",
    link: "https://example.com/news/world-1",
    category: "國際",
    source: "示範來源",
    pubDate: new Date(Date.now() - 2 * 3600e3).toISOString(),
  },
  {
    title: "人工智能新突破 新一代大模型性能再提升",
    desc: "研究團隊發布新一代大語言模型，在推理及中文理解能力上顯著提升，業界認為將加速人工智能應用落地。",
    link: "https://example.com/news/tech-1",
    category: "科技",
    source: "示範來源",
    pubDate: new Date(Date.now() - 3 * 3600e3).toISOString(),
  },
  {
    title: "亞洲經濟展望：機構上調區內增長預測",
    desc: "國際金融機構最新報告上調亞洲區內經濟增長預測，指出消費復甦及出口回穩是主要動力。",
    link: "https://example.com/news/finance-2",
    category: "財經",
    source: "示範來源",
    pubDate: new Date(Date.now() - 5 * 3600e3).toISOString(),
  },
  {
    title: "極端天氣襲多國 當局呼籲民眾提高警覺",
    desc: "多地出現極端天氣，政府部門啟動應急機制，呼籲民眾減少外出並留意最新天氣預報。",
    link: "https://example.com/news/world-2",
    category: "要聞",
    source: "示範來源",
    pubDate: new Date(Date.now() - 6 * 3600e3).toISOString(),
  },
  {
    title: "焦點賽事落幕 主隊奪冠引爆全場",
    desc: "決賽昨晚上演，主隊在補時階段絕殺對手奪冠，球迷湧上街頭慶祝。",
    link: "https://example.com/news/sports-1",
    category: "體育",
    source: "示範來源",
    pubDate: new Date(Date.now() - 8 * 3600e3).toISOString(),
  },
];

const state = {
  news: [],
  category: "全部",
  keyword: "",
  usingFallback: false,
};

const els = {
  tabs: document.getElementById("category-tabs"),
  list: document.getElementById("news-list"),
  empty: document.getElementById("empty-state"),
  loading: document.getElementById("loading-state"),
  resultInfo: document.getElementById("result-info"),
  banner: document.getElementById("status-banner"),
  search: document.getElementById("search-input"),
  clearBtn: document.getElementById("clear-search"),
  refreshBtn: document.getElementById("refresh-btn"),
  footerSources: document.getElementById("footer-sources"),
};

function stripHtml(html) {
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return (tmp.textContent || "").replace(/\s+/g, " ").trim();
}

function fetchWithTimeout(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT);
  return fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

function normalizeGnewsTitle(title) {
  const idx = title.lastIndexOf(" - ");
  if (idx > 0) {
    return {
      title: title.slice(0, idx).trim(),
      source: title.slice(idx + 3).trim(),
    };
  }
  return { title, source: "Google 新聞" };
}

function parseJsonFeed(json, feed) {
  const items = Array.isArray(json.items) ? json.items : [];
  return items.map((item) => {
    let title = stripHtml(item.title || "");
    let source = feed.gnews ? "" : feed.name;
    if (feed.gnews) {
      const parts = normalizeGnewsTitle(title);
      title = parts.title;
      source = parts.source;
    }
    return {
      title,
      link: item.link || "",
      desc: feed.gnews ? "" : stripHtml(item.description || "").slice(0, 220),
      pubDate: item.pubDate || "",
      category: feed.category,
      source,
    };
  });
}

function parseXmlFeed(xmlText, feed) {
  const doc = new DOMParser().parseFromString(xmlText, "text/xml");
  const items = Array.from(doc.querySelectorAll("item"));
  const entries = items.length
    ? items
    : Array.from(doc.querySelectorAll("entry"));
  return entries.map((item) => {
    const get = (tag) => item.querySelector(tag)?.textContent?.trim() || "";
    const linkEl =
      item.querySelector('link[rel="alternate"]') || item.querySelector("link");
    let title = stripHtml(get("title"));
    let source = feed.gnews ? "" : feed.name;
    if (feed.gnews) {
      const parts = normalizeGnewsTitle(title);
      title = parts.title;
      source = parts.source;
    }
    return {
      title,
      link: get("link") || linkEl?.getAttribute("href") || "",
      desc: feed.gnews
        ? ""
        : stripHtml(get("description") || get("summary") || get("content")).slice(0, 220),
      pubDate: get("pubDate") || get("published") || get("updated"),
      category: feed.category,
      source,
    };
  });
}

async function fetchViaRss2Json(feed) {
  const url = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.url)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`rss2json HTTP ${res.status}`);
  const json = await res.json();
  if (json.status !== "ok") throw new Error("rss2json 傳回錯誤");
  return parseJsonFeed(json, feed);
}

async function fetchDirect(feed) {
  const res = await fetchWithTimeout(feed.url);
  if (!res.ok) throw new Error(`直接連線 HTTP ${res.status}`);
  const text = await res.text();
  return parseXmlFeed(text, feed);
}

async function fetchViaProxies(feed) {
  for (const channel of PROXY_CHANNELS) {
    try {
      const items = await channel.run(feed);
      if (items.length) return items;
    } catch {
      continue;
    }
  }
  throw new Error("所有備用代理均無法取得新聞");
}

async function fetchFeed(feed) {
  const strategies = feed.gnews
    ? [fetchDirect, fetchViaProxies]
    : [fetchViaRss2Json, fetchDirect, fetchViaProxies];
  for (let attempt = 1; attempt <= FEED_ATTEMPTS; attempt++) {
    for (const strategy of strategies) {
      try {
        const items = await strategy(feed);
        if (items.length) return items;
      } catch {
        // 試下一個方法
      }
    }
    if (attempt < FEED_ATTEMPTS) await delay(RETRY_DELAY);
  }
  throw new Error("所有方法均無法取得新聞");
}

function dedupe(items) {
  const seen = new Set();
  return items.filter((n) => {
    if (!n.title || !n.link) return false;
    const key = n.title;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function loadNews() {
  setLoading(true);
  hideBanner();
  state.usingFallback = false;

  const results = await runWithConcurrency(
    FEEDS.map((feed) => () => fetchFeed(feed)),
    MAX_CONCURRENT
  );

  let all = [];
  const okFeeds = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled" && r.value.length) {
      all = all.concat(r.value);
      okFeeds.push(FEEDS[i]);
    }
  });

  if (!all.length) {
    all = FALLBACK_NEWS;
    state.usingFallback = true;
  }

  all = dedupe(all);
  all.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));
  state.news = all;

  if (location.protocol === "file:") {
    showBanner(
      "注意：你正以 file:// 直接開啟網頁，瀏覽器會封鎖大部分跨域來源。請改用本地伺服器開啟（例如 http://localhost:8080，可喺資料夾執行 python -m http.server 8080）。",
      true
    );
  } else if (state.usingFallback) {
    showBanner(
      "無法連線到新聞來源（可能被網絡限制），現正顯示示範新聞。請稍後按「重新整理」再試。",
      true
    );
  } else {
    const counts = {};
    all.forEach((n) => {
      counts[n.category] = (counts[n.category] || 0) + 1;
    });
    const emptyCats = CATEGORY_ORDER.filter((c) => c !== "全部" && !counts[c]);
    if (emptyCats.length) {
      showBanner(
        `以下分類暫時無新聞（相關來源載入失敗）：${emptyCats.join("、")}，請按「重新整理」再試。`,
        false
      );
    }
  }

  const okNames = [...new Set(okFeeds.map((f) => f.name))];
  els.footerSources.textContent = state.usingFallback
    ? "現正顯示示範內容"
    : `新聞來源：${okNames.join(" · ")}`;
  setLoading(false);
  renderTabs();
  renderList();
}

function getFiltered() {
  const kw = state.keyword.trim().toLowerCase();
  return state.news.filter((n) => {
    const matchCat = state.category === "全部" || n.category === state.category;
    if (!matchCat) return false;
    if (!kw) return true;
    return (
      n.title.toLowerCase().includes(kw) ||
      n.desc.toLowerCase().includes(kw) ||
      n.source.toLowerCase().includes(kw)
    );
  });
}

function highlight(text, kw) {
  const safe = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  if (!kw) return safe;
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return safe.replace(new RegExp(escaped, "gi"), (m) => `<mark>${m}</mark>`);
}

function relativeTime(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d)) return "";
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "剛剛";
  if (diff < 3600) return `${Math.floor(diff / 60)} 分鐘前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小時前`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} 日前`;
  return d.toLocaleDateString("zh-Hant", { month: "long", day: "numeric" });
}

function renderTabs() {
  const present = new Set(state.news.map((n) => n.category));
  const cats = CATEGORY_ORDER.filter((c) => c === "全部" || present.has(c));
  els.tabs.innerHTML = "";
  cats.forEach((cat) => {
    const count =
      cat === "全部"
        ? state.news.length
        : state.news.filter((n) => n.category === cat).length;
    const btn = document.createElement("button");
    btn.className = "tab-btn" + (cat === state.category ? " active" : "");
    btn.innerHTML = `${cat}<span class="count">(${count})</span>`;
    btn.addEventListener("click", () => {
      state.category = cat;
      renderTabs();
      renderList();
    });
    els.tabs.appendChild(btn);
  });
}

function renderList() {
  const filtered = getFiltered();
  const kw = state.keyword.trim();

  els.list.innerHTML = "";
  filtered.forEach((n) => {
    const card = document.createElement("article");
    card.className = "news-card";
    card.innerHTML = `
      <div class="news-meta">
        <span class="badge badge-cat">${n.category}</span>
        <span class="news-time">${relativeTime(n.pubDate)}</span>
      </div>
      <h2 class="news-title"><a href="${n.link}" target="_blank" rel="noopener">${highlight(n.title, kw)}</a></h2>
      ${n.desc ? `<p class="news-desc">${highlight(n.desc, kw)}</p>` : ""}
      <div class="news-source"><span>來源：${n.source}</span><a href="${n.link}" target="_blank" rel="noopener">閱讀原文 →</a></div>
    `;
    els.list.appendChild(card);
  });

  const info = [];
  if (state.category !== "全部") info.push(`分類「${state.category}」`);
  if (kw) info.push(`關鍵字「${kw}」`);
  els.resultInfo.innerHTML = info.length
    ? `篩選條件：${info.join(" + ")} — 共 <strong>${filtered.length}</strong> 則新聞`
    : `共 <strong>${filtered.length}</strong> 則新聞`;

  els.empty.hidden = filtered.length > 0;
}

function setLoading(on) {
  els.loading.hidden = !on;
  els.list.hidden = on;
  els.empty.hidden = true;
  els.resultInfo.textContent = "";
  els.refreshBtn.disabled = on;
}

function showBanner(msg, isError) {
  els.banner.textContent = msg;
  els.banner.classList.toggle("error", !!isError);
  els.banner.hidden = false;
}

function hideBanner() {
  els.banner.hidden = true;
}

let debounceTimer;
els.search.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    state.keyword = els.search.value;
    els.clearBtn.hidden = !els.search.value;
    renderList();
  }, 200);
});

els.clearBtn.addEventListener("click", () => {
  els.search.value = "";
  state.keyword = "";
  els.clearBtn.hidden = true;
  renderList();
  els.search.focus();
});

els.refreshBtn.addEventListener("click", loadNews);

loadNews();
