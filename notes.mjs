import {mountCharts} from "./notes-charts.mjs";

const blockLabels = {
  definition:"Definition", theorem:"Theorem", formula:"Formula", derivation:"Derivation",
  example:"Solved example", observation:"Important observation", gap:"Source gap",
};

export function createNotes({main, data, esc, href, head, panel, table, refs, typeset, math}) {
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
      list("Related formulas", data.formulas.filter(related).map(f => math(f.label || f.key))) +
      list("Repeated question models", data.patterns.filter(related).map(p =>
        esc(p.model || p.category.replaceAll("_", " ")) + ' · ' + refs(p.question_ids))) + '</details>';
  }

  function index(message = "") {
    const status = {complete:"Available", pending:"Pending", blocked:"Blocked"};
    const sourceIssues = manifest.source_issues.map(issue => '<p>' + esc(issue) + '</p>').join("");
    return head("Study Notes", "Browse chapters in source order.") +
      (message ? '<p class="callout">' + esc(message) + '</p>' : '') +
      (manifest.chapters.length ? table(["Chapter", "PDF viewer pages", "Local edition", "Last updated"], manifest.chapters.map(c => [
        c.status === "complete" ? '<a href="' + chapterURL(c.id) + '">' + esc(c.title) + '</a>' : esc(c.title),
        esc(c.viewer_pages.join("–")), status[c.status], esc(c.last_updated),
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
    const topicLinks = items => items.map(t => '<li><a href="' + topicURL(t.id) + '">' + esc(t.title) + '</a></li>').join("");
    main.innerHTML = '<div class="notes-reader"><p><a href="#notes">All chapters</a></p>' +
      head(chapter.title, manifest.source + ' · PDF viewer pp. ' + chapter.viewer_pages.join("–")) +
      '<p class="small muted">' + esc(content.attribution) + '</p>' +
      '<div class="notes-layout"><aside class="notes-toc panel"><nav aria-label="Chapter contents"><h2>Contents</h2>' +
      '<label class="notes-search">Find a topic<input type="search" placeholder="Topic name"></label>' +
      '<p class="small muted" data-no-topics hidden>No matching topics.</p><ol data-topics>' + topicLinks(content.topics) + '</ol></nav>' +
      '</aside><article>' +
      content.topics.map(t => '<section class="panel note-topic" id="note-' + esc(t.id) + '" tabindex="-1">' +
        '<h2>' + esc(t.title) + '</h2>' + (t.source_ref ? '<p class="muted small">' + esc(t.source_ref) + '</p>' : '') +
        blocks(t.blocks) + evidence(t.pyq_topic_ids) + '</section>').join("") +
      '<nav class="pagination" aria-label="Adjacent chapters">' + chapterLink(published[position-1], "Previous") +
      chapterLink(published[position+1], "Next") + '</nav></article></div></div>';
    const root = main.firstElementChild;
    root.querySelector("input").addEventListener("input", event => {
      const query = event.target.value.trim().toLowerCase();
      const items = [...root.querySelectorAll("[data-topics] li")];
      items.forEach(item => {item.hidden = !item.textContent.toLowerCase().includes(query);});
      root.querySelector("[data-no-topics]").hidden = items.some(item => !item.hidden);
    });
    active = {chapter,root,content};
    mountCharts(root);
  }

  return function render(params) {
    const id = params.get("chapter"), topic = params.get("topic");
    const chapter = manifest.chapters.find(c => c.id === id && c.status === "complete");
    if (!chapter) return index(id ? "This chapter is awaiting publication." : "");
    const mappedTopic = content => topic || content.topics.find(t =>
      t.pyq_topic_ids?.includes(params.get("mapping")))?.id;
    if (active?.chapter === chapter && main.contains(active.root)) {
      const target = mappedTopic(active.content);
      if (target) requestAnimationFrame(() => jump(target));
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
      const target = mappedTopic(content);
      if (target) jump(target);
      await typeset();
      if (location.hash === route && target) jump(target);
    }).catch(error => {
      if (location.hash !== route) return;
      console.error(error);
      main.innerHTML = index("This chapter could not be loaded. Choose the chapter again to retry.");
    });
  };
}
