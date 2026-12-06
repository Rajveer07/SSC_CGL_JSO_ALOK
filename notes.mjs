import {mountCharts} from "./notes-charts.mjs";

const blockLabels = {
  definition:"Definition", theorem:"Theorem", formula:"Formula", derivation:"Derivation",
  example:"Example", observation:"Important observation", gap:"Source gap",
};

export function createNotes({main, data, esc, href, head, panel, table, refs, typeset, math}) {
  window.addEventListener('beforeprint', () => {
    for (const detail of main.querySelectorAll('.notes-reader .note-solution:not([open])')) {
      detail.dataset.printOpened = '';
      detail.open = true;
    }
  });
  window.addEventListener('afterprint', () => {
    for (const detail of main.querySelectorAll('.notes-reader .note-solution[data-print-opened]')) {
      detail.open = false;
      delete detail.dataset.printOpened;
    }
  });
  const manifest = data.notes;
  const cache = new Map();
  let active;
  const chapterURL = id => href("notes", {chapter:id});
  const equation = (tex, display = false) => '<span data-note-math data-tex="' + esc(tex) + '"' +
    (display ? ' data-display' : '') + '></span>';
  const prose = value => value.split(/(\\\([\s\S]*?\\\))/).map(part =>
    part.startsWith("\\(") && part.endsWith("\\)") ? equation(part.slice(2,-2)) :
      esc(part).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")).join("");

  function blocks(items, level = 3) {
    return items.map(block => {
      switch (block.type) {
        case "text": return '<p>' + prose(block.text) + '</p>';
        case "bullets": return '<ul class="note-points">' + block.items.map(item => '<li>' + prose(item) + '</li>').join("") + '</ul>';
        case "equation": return equation(block.tex, true);
        case "steps": return '<ol>' + block.items.map(step => '<li>' + blocks(step, level) + '</li>').join("") + '</ol>';
        case "solution": return '<details class="note-solution"><summary>View solution</summary><div class="solution-body"><p class="solution-label">Solution</p>' + blocks(block.blocks, level) + '</div></details>';
        case "pyq-linkage": return linkage(block.pyq_topic_ids);
        case "references": return '<p>' + refs(block.question_ids, 6) + '</p>';
        case "table": return table(block.headers, block.rows.map(row => row.map(prose)));
        case "chart": return '<figure data-note-chart="' + esc(JSON.stringify(block)) + '"><figcaption>' +
          prose(block.caption) + (block.origin === "source" ? '' : ' <span class="muted">(Illustrative data)</span>') + '</figcaption></figure>';
        default: return '<section class="note-block note-' + esc(block.type) + (block.type === "gap" ? ' callout' : '') + '"><h' + level + '>' +
          prose(block.title || blockLabels[block.type]) + '</h' + level + '>' + blocks(block.blocks, level) + '</section>';
      }
    }).join("");
  }

  function linkage(ids) {
    const matches = data.questions.filter(q => q.statistical_analysis_eligible && ids.includes(q.topic_id));
    const denominator = data.chapters.reviewed_denominator;
    const counts = ids.map(id => {
      const topic = data.taxonomy.chapters.flatMap(c => c.topics).find(t => t.topic_id === id);
      return [esc(topic.micro_topic), matches.filter(q => q.topic_id === id).length,
        '<a href="' + href('explorer', {topic:id,status:'reviewed'}) + '">Browse reviewed references</a>'];
    });
    const years = data.years.map(year => {
      const count = matches.filter(q => q.examination_year === year.year).length;
      return [esc(year.year), count, year.reviewed_count,
        year.reviewed_count ? (100*count/year.reviewed_count).toFixed(1) + '%' : '—',
        year.complete ? 'Complete paper' : 'Partial review'];
    });
    return '<p>' + matches.length + ' reviewed appearances out of ' + denominator +
      ' reviewed questions across the dataset (' + (100*matches.length/denominator).toFixed(1) +
      '%). Historical frequencies describe the reviewed material; coverage varies by year.</p>' +
      table(['Micro-topic','Reviewed appearances','References'], counts) +
      table(['Examination year','Chapter appearances','Reviewed questions','Reviewed-year share','Coverage'], years) +
      '<p><a href="#quality">Read the statistical limitations</a> · <a href="' +
      href('chapters', {status:'reviewed'}) + '">Chapter analytics</a></p>' + evidence(ids, 4);
  }

  function evidence(ids, level = 3) {
    if (!ids?.length) return "";
    const matches = data.questions.filter(q => q.statistical_analysis_eligible && ids.includes(q.topic_id));
    const questionIDs = new Set(matches.map(q => q.question_id));
    if (!questionIDs.size) return '<p class="muted">No reviewed PYQs for the mapped topics.</p>';
    const related = item => item.question_ids.some(id => questionIDs.has(id));
    const concepts = data.topics.micro_topic.filter(t => ids.includes(t.key) && t.count).sort((a,b) => b.count-a.count);
    const list = (title, items) => items.length ? '<h' + level + '>' + title + '</h' + level + '><ul>' +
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
    return head("Study Notes", "Browse chapters in source order.") +
      (message ? '<p class="callout">' + esc(message) + '</p>' : '') +
      (manifest.chapters.length ? '<div class="notes-index">' + table(["Chapter", "Last updated"], manifest.chapters.map(c => [
        c.status === "complete" ? '<a href="' + chapterURL(c.id) + '">' + esc(c.title) + '</a>' : esc(c.title),
        esc(c.last_updated),
      ])) + '</div>' : panel("Chapter index pending", "", ""));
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
    const course = Array.isArray(content.sections);
    const partStatus = chapter.parts ? '<div class="note-part-status" aria-label="Chapter part availability">' + Object.entries(chapter.parts).map(([key, part]) => '<p><strong>' + esc(key) + ' — ' + esc(part.title) + '</strong>: ' + (part.status === "complete" ? "Available" : "Coming soon") + '</p>').join("") + '</div>' : "";
    const topicLinks = items => items.map(t => '<li><a href="' + topicURL(t.id) + '">' + esc(t.title) + '</a></li>').join("");
    const topicHTML = t => '<section class="panel note-topic" id="note-' + esc(t.id) + '" tabindex="-1">' +
      '<h' + (course ? '3' : '2') + '>' + prose(t.title) + '</h' + (course ? '3' : '2') + '>' +
      blocks(t.blocks, course ? 4 : 3) + (course ? '' : evidence(t.pyq_topic_ids)) + '</section>';
    const article = course ? content.sections.map(section => '<section class="course-section" id="note-' + esc(section.id) + '" tabindex="-1">' +
      '<h2>' + esc(section.title) + '</h2>' + section.topic_ids.map(id => topicHTML(content.topics.find(t => t.id === id))).join('') + '</section>').join('') :
      content.topics.map(topicHTML).join('');
    const compactContents = matchMedia('(max-width:900px)').matches;
    main.innerHTML = '<div class="notes-reader' + (compactContents ? ' contents-collapsed' : '') + '"><div class="notes-layout"><aside class="notes-toc" id="chapter-contents"><nav aria-label="Chapter contents"><h2>Contents</h2>' +
      '<label class="notes-search">Find a topic<input type="search" placeholder="Topic name"></label>' +
      '<p class="small muted" data-no-topics hidden>No matching topics.</p><ol data-topics>' + (course ?
        content.sections.map(section => '<li><a href="' + topicURL(section.id) + '">' + esc(section.title) + '</a><ol>' + topicLinks(content.topics.filter(t => section.topic_ids.includes(t.id))) + '</ol></li>').join('') : topicLinks(content.topics)) + '</ol></nav>' +
      '</aside><article class="notes-document"><div class="notes-document-head"><button class="notes-contents-toggle" type="button" aria-expanded="' + String(!compactContents) + '" aria-controls="chapter-contents">' + (compactContents ? 'Show contents' : 'Hide contents') + '</button><p><a href="#notes">All chapters</a></p>' +
      head(chapter.title, 'Lesson, reviewed PYQ linkage and practice with worked solutions.') + partStatus +
      '<p class="small muted">' + esc(content.attribution) + '</p></div>' +
      article +
      '<nav class="pagination" aria-label="Adjacent chapters">' + chapterLink(published[position-1], "Previous") +
      chapterLink(published[position+1], "Next") + '</nav></article></div></div>';
    const root = main.firstElementChild;
    const toggle = root.querySelector('.notes-contents-toggle');
    toggle.onclick = () => {
      const collapsed = root.classList.toggle('contents-collapsed');
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.textContent = collapsed ? 'Show contents' : 'Hide contents';
    };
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
