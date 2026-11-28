import {mountCharts} from "./notes-charts.mjs";

const blockLabels = {
  definition:"Definition", theorem:"Theorem", formula:"Formula", derivation:"Derivation",
  example:"Solved example", observation:"Important observation", gap:"Source gap",
};

export function createNotes({main, data, storage, key, esc, href, head, panel, table, refs, typeset}) {
  const manifest = data.notes;
  const cache = new Map();
  let active;
  const chapterURL = id => href("notes", {chapter:id});
  const equation = (tex, display = false) => '<span data-note-math data-tex="' + esc(tex) + '"' +
    (display ? ' data-display' : '') + '><span class="math-placeholder">Loading equation…</span></span>';
  const prose = value => value.split(/(\\\([\s\S]*?\\\))/).map(part =>
    part.startsWith("\\(") && part.endsWith("\\)") ? equation(part.slice(2,-2)) : esc(part)).join("");

  function blocks(items) {
    return items.map(block => {
      switch (block.type) {
        case "text": return '<p>' + prose(block.text) + '</p>';
        case "equation": return equation(block.tex, true);
        case "steps": return '<ol>' + block.items.map(step => '<li>' + blocks(step) + '</li>').join("") + '</ol>';
        case "table": return table(block.headers, block.rows.map(row => row.map(prose)));
        case "chart": return '<figure data-note-chart="' + esc(JSON.stringify(block)) + '"><figcaption>' +
          esc(block.caption) + ' <span class="muted">(' + (block.origin === "source" ?
            'Source example, p. ' + esc(block.page) : 'Illustrative data') + ')</span></figcaption></figure>';
        default: return '<section class="note-block' + (block.type === "gap" ? ' callout' : '') + '"><h3>' +
          esc(block.title || blockLabels[block.type]) + '</h3>' + blocks(block.blocks) + '</section>';
      }
    }).join("");
  }

  function evidence(ids) {
    if (!ids?.length) return "";
    const matches = data.questions.filter(q => q.statistical_analysis_eligible && ids.includes(q.topic_id));
    const questionIDs = new Set(matches.map(q => q.question_id));
    if (!questionIDs.size) return '<p class="muted">No reviewed PYQs for the mapped topics.</p>';
    const related = item => item.question_ids.some(id => questionIDs.has(id));
    const concepts = data.topics.micro_topic.filter(t => ids.includes(t.key) && t.count).sort((a,b) => b.count-a.count);
    const list = (title, items) => items.length ? '<h3>' + title + '</h3><ul>' +
      items.map(item => '<li>' + item + '</li>').join("") + '</ul>' : "";
    return '<details class="note-evidence"><summary>PYQ evidence · ' + matches.length + ' reviewed questions</summary>' +
      '<p class="muted small">Counts use reviewed records. Coverage varies by year. <a href="#years">View coverage and data quality</a>.</p>' +
      table(["Year", "Reviewed matches"], data.years.map(y => [esc(y.year),
        matches.filter(q => q.examination_year === y.year).length + (y.complete ? "" : " (partial paper)")])) +
      '<p>' + refs([...questionIDs], 6) + '</p>' +
      list("Concepts by frequency", concepts.map(t => '<a href="' + href("explorer", {topic:t.key,status:"reviewed"}) +
        '">' + esc(t.label) + '</a> · ' + t.count)) +
      list("Related formulas", data.formulas.filter(related).map(f => prose(f.label || f.key))) +
      list("Repeated question models", data.patterns.filter(related).map(p =>
        esc(p.model || p.category.replaceAll("_", " ")) + ' · ' + refs(p.question_ids))) + '</details>';
  }

  function index(message = "") {
    const status = {complete:"Published", pending:"Pending", blocked:"Blocked"};
    const sourceIssues = manifest.source_issues.map(issue => '<p>' + esc(issue) + '</p>').join("");
    return head("Study Notes", "Browse chapters in source order.") +
      (message ? '<p class="callout">' + esc(message) + '</p>' : '') +
      (manifest.chapters.length ? table(["Chapter", "Source pages", "Status", "Last updated"], manifest.chapters.map(c => [
        c.status === "complete" ? '<a href="' + chapterURL(c.id) + '">' + esc(c.title) + '</a>' : esc(c.title),
        esc(c.source_pages.join("–")), status[c.status], esc(c.last_updated),
      ])) : panel("Chapter index pending", "", "")) +
      (sourceIssues ? panel("Source pagination and scan gaps", "", sourceIssues) : "");
  }

  function jump(id) {
    const target = document.getElementById("note-" + id);
    if (target) {
      target.focus({preventScroll:true});
      target.scrollIntoView();
    }
  }

  function show(chapter, content) {
    const published = manifest.chapters.filter(c => c.status === "complete");
    const position = published.indexOf(chapter);
    const topicURL = id => href("notes", {chapter:chapter.id,topic:id});
    const chapterLink = (item, label) => item ?
      '<a href="' + chapterURL(item.id) + '">' + label + ' · ' + esc(item.title) + '</a>' : '';
    const savedKey = key + ":" + chapter.id;
    const saved = storage.read(savedKey, {read:[],bookmarks:[]});
    const read = new Set(saved.read);
    const bookmarks = new Set(saved.bookmarks);
    const topicLinks = items => items.map(t => '<li><a href="' + topicURL(t.id) + '">' + esc(t.title) + '</a></li>').join("");
    main.innerHTML = '<div class="notes-reader"><p><a href="#notes">All chapters</a></p>' +
      head(chapter.title, manifest.source + ' · pp. ' + chapter.source_pages.join("–")) +
      '<p class="small muted">' + esc(content.attribution) + '</p>' +
      '<div class="notes-layout"><aside class="notes-toc panel"><nav aria-label="Chapter contents"><h2>Contents</h2>' +
      '<label class="notes-search">Find a topic<input type="search" placeholder="Topic name"></label>' +
      '<p class="small muted" data-no-topics hidden>No matching topics.</p><ol data-topics>' + topicLinks(content.topics) + '</ol></nav>' +
      '<label>Reading progress <progress max="' + content.topics.length + '"></progress></label>' +
      '<p class="small" data-progress role="status"></p><div data-bookmarks></div></aside><article>' +
      content.topics.map(t => '<section class="panel note-topic" id="note-' + esc(t.id) + '" tabindex="-1">' +
        '<h2>' + esc(t.title) + '</h2>' + blocks(t.blocks) + evidence(t.pyq_topic_ids) +
        '<div class="note-actions"><button class="button secondary" type="button" data-read="' + esc(t.id) + '">Mark as read</button>' +
        '<button class="button secondary" type="button" data-bookmark="' + esc(t.id) + '">Bookmark</button></div></section>').join("") +
      '<nav class="pagination" aria-label="Adjacent chapters">' + chapterLink(published[position-1], "Previous") +
      chapterLink(published[position+1], "Next") + '</nav></article></div></div>';
    const root = main.firstElementChild;
    function update() {
      const count = content.topics.filter(t => read.has(t.id)).length;
      root.querySelector("progress").value = count;
      root.querySelector("[data-progress]").textContent = count + " of " + content.topics.length + " topics read";
      for (const button of root.querySelectorAll("[data-read], [data-bookmark]")) {
        const isRead = Boolean(button.dataset.read);
        button.setAttribute("aria-pressed", String(isRead ? read.has(button.dataset.read) : bookmarks.has(button.dataset.bookmark)));
      }
      const savedTopics = content.topics.filter(t => bookmarks.has(t.id));
      root.querySelector("[data-bookmarks]").innerHTML = savedTopics.length ? '<h3>Bookmarks</h3><ul>' +
        topicLinks(savedTopics) + '</ul>' : '';
    }
    root.querySelector("input").addEventListener("input", event => {
      const query = event.target.value.trim().toLowerCase();
      const items = [...root.querySelectorAll("[data-topics] li")];
      items.forEach(item => {item.hidden = !item.textContent.toLowerCase().includes(query);});
      root.querySelector("[data-no-topics]").hidden = items.some(item => !item.hidden);
    });
    root.addEventListener("click", event => {
      const {read:id, bookmark} = event.target.dataset;
      if (!id && !bookmark) return;
      const list = id ? read : bookmarks;
      const value = id || bookmark;
      if (list.has(value)) list.delete(value);
      else list.add(value);
      storage.write(savedKey, {read:[...read],bookmarks:[...bookmarks]});
      update();
    });
    active = {chapter,root};
    update();
    mountCharts(root);
  }

  return function render(params) {
    const id = params.get("chapter"), topic = params.get("topic");
    const chapter = manifest.chapters.find(c => c.id === id && c.status === "complete");
    if (!chapter) return index(id ? "This chapter is awaiting publication." : "");
    if (active?.chapter === chapter && main.contains(active.root)) {
      if (topic) requestAnimationFrame(() => jump(topic));
      return;
    }
    main.innerHTML = '<p class="panel" role="status">Loading chapter…</p>';
    const route = location.hash;
    if (!cache.has(id)) {
      cache.set(id, fetch(new URL("./notes-" + id + ".json", import.meta.url)).then(response => {
        if (!response.ok) throw new Error("Chapter request failed");
        return response.json();
      }).catch(error => {
        cache.delete(id);
        throw error;
      }));
    }
    cache.get(id).then(async content => {
      if (location.hash !== route) return;
      show(chapter, content);
      if (topic) jump(topic);
      await typeset();
      if (location.hash === route && topic) jump(topic);
    }).catch(error => {
      if (location.hash !== route) return;
      console.error(error);
      main.innerHTML = index("This chapter could not be loaded. Choose the chapter again to retry.");
    });
  };
}
