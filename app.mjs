import {createNotes} from "./notes.mjs";
import {contributionURL, supporterURL} from "./community.mjs";
import {isPractisable, selectQuestions, scoreSession} from "./practice.mjs";

const nav = [
  ["Workspace", [["overview","Overview","◫"],["chapters","Chapter Intelligence","▥"],["topics","Micro-topic Intelligence","⊞"],["years","Year-wise Analysis","▦"],["pareto","Pareto Analysis","◔"]]],
  ["Reference", [["formulas","Formula Handbook","ƒ"],["patterns","Pattern Bank","◇"],["explorer","PYQ Explorer","⌕"]]],
  ["Preparation", [["notes","Study Notes","▤"],["practice","Practice Arena","◎"],["roadmap","Study Roadmap","≡"]]],
];
const labels = Object.fromEntries(nav.flatMap(([, links]) => links.map(([id, name]) => [id, name])));
labels.support = "Support";
const main = document.querySelector("main");
const shell = document.querySelector(".shell");
const sidebar = document.querySelector("#sidebar");
const menu = document.querySelector("#menu");
let data, chapters, topics, rowsByID, session, timer, results;
const storage = {
  read(k, fallback) { try {return JSON.parse(localStorage.getItem(k)) ?? fallback;} catch {return fallback;} },
  write(k,v) {try {localStorage.setItem(k,JSON.stringify(v));} catch {}},
};
const progressPrefix = "jso:" + new URL(".", import.meta.url).pathname;
const profilesKey = progressPrefix + ":profiles";
let profile = storage.read(progressPrefix + ":active", "");
const revisionKey = () => progressPrefix + ":revision:" + profile;
const readRevision = () => new Set(storage.read(revisionKey(), profile ? [] : storage.read("jso-wrong", [])));
const esc = value => String(value ?? "").replace(/[&<>"']/g, s => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[s]));
const name = key => String(key ?? "Unclassified").replaceAll("_", " ").replace(/^\w/, x => x.toUpperCase());
const percent = (n, d) => d ? (100*n/d).toFixed(1).replace(/\.0$/,"") + "%" : "—";
const short = id => id.replace("SSC-CGL-JSO-", "");
const href = (page, params = {}) => "#" + page + (Object.keys(params).length ? "?" + new URLSearchParams(params) : "");
const pyq = id => '<a href="' + href("explorer",{id}) + '">' + esc(short(id)) + '</a>';
function refs(ids, max=4) {
  return ids?.length ? ids.slice(0,max).map(pyq).join(", ") +
    (ids.length > max ? '<details><summary>All ' + ids.length + ' references</summary>' + ids.slice(max).map(pyq).join(", ") + '</details>' : "") : "—";
}
const panel = (title, note, body) => '<section class="panel"><h2>' + esc(title) + '</h2>' + (note ? '<p class="muted small">' + esc(note) + '</p>' : "") + body + '</section>';
const head = (title, description) => '<div class="page-head"><h1>' + esc(title) + '</h1><p class="muted">' + esc(description) + '</p></div>';
const pill = (text, good=false) => '<span class="pill' + (good?" good":"") + '">' + esc(text) + '</span>';
const table = (headers, rows, cls="") => '<div class="table-wrap"><table class="' + cls + '"><thead><tr>' +
  headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join("") + '</tr></thead><tbody>' +
  (rows.length ? rows.map(row=>'<tr>'+row.map((cell,i)=> i===0 ? '<th scope="row">'+cell+'</th>' :
      (typeof cell === "object" ? '<td'+cell.attr+'>'+cell.html+'</td>' : '<td>'+cell+'</td>')).join("")+'</tr>').join("")
    : '<tr><td colspan="'+headers.length+'">No matching records.</td></tr>') + '</tbody></table></div>';
const select = (label, field, options, current="") => '<label>'+esc(label)+'<select name="'+field+'">'+
  options.map(([val,text])=>'<option value="'+esc(val)+'"'+(String(val)===String(current)?" selected":"")+'>'+esc(text)+'</option>').join("")+'</select></label>';
const search = (label,value="") => '<label>'+esc(label)+'<input name="query" type="search" value="'+esc(value)+'" placeholder="Search by name or reference"></label>';
const yearOptions = () => [["","All years"], ...data.years.map(y=>[y.year,y.year])];
const chapterOptions = () => [["","All chapters"], ...Object.entries(chapters)];
const topicOptions = cid => [["","All micro-topics"], ...Object.values(topics).filter(t=>!cid||t.chapter_id===cid).map(t=>[t.topic_id,t.micro_topic])];
const eligible = row => row.statistical_analysis_eligible === true;

function math(value) {
  const str = String(value ?? "");
  if (!str) return "—";
  if (str.includes("\\(")) {
    return str.split(/(\\\([\s\S]*?\\\))/).map(part => part.startsWith("\\(") && part.endsWith("\\)")
      ? '<span data-tex="'+esc(part.slice(2,-2))+'">'+esc(part.slice(2,-2))+'</span>' : esc(part)).join("");
  }
  // The corpus also contains Unicode and plain-text formulas. Preserve their original rendering.
  if (/\\[A-Za-z]+/.test(str) && !str.includes("\n"))
    return '<span data-tex="'+esc(str)+'">'+esc(str)+'</span>';
  return esc(str).replaceAll("\n","<br>");
}
let katexReady;
function loadKatexAsset(element, urlAttribute, filename, integrity) {
  return new Promise((resolve, reject) => {
    element[urlAttribute] = "https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/" + filename;
    element.integrity = "sha384-" + integrity;
    element.crossOrigin = "anonymous";
    element.onload = resolve;
    element.onerror = reject;
    document.head.append(element);
  });
}
function updateMathScrollFocus() {
  for (const el of main.querySelectorAll("[data-rendered]")) {
    if (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight) {
      el.tabIndex = 0;
    } else {
      el.removeAttribute("tabindex");
    }
  }
}
window.addEventListener("resize", updateMathScrollFocus);
main.addEventListener("toggle", updateMathScrollFocus, true);
async function typeset() {
  if (!main.querySelector("[data-tex]")) return;
  if (!katexReady) {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    katexReady = Promise.all([
      loadKatexAsset(css, "href", "katex.min.css", "5TcZemv2l/9On385z///+d7MSYlvIEw9FuZTIdZ14vJLqWphw7e7ZPuOiCHJcFCP"),
      loadKatexAsset(document.createElement("script"), "src", "katex.min.js", "cMkvdD8LoxVzGF/RPUKAcvmm49FQ0oxwDF3BGKtDXcEc+T1b2N+teh/OJfpU0jr6"),
    ]).then(() => window.katex, () => null);
  }
  const katex = await katexReady;
  if (!katex) {
    for (const el of main.querySelectorAll("[data-note-math]")) el.textContent = "Equation unavailable";
    return;
  }
  for (const el of main.querySelectorAll("[data-tex]:not([data-rendered])")) {
    const noteMath = el.hasAttribute("data-note-math");
    try {
      katex.render(el.dataset.tex, el, {displayMode:el.hasAttribute("data-display"),
        throwOnError:noteMath, trust:false, output:"htmlAndMathml"});
    } catch (error) {
      if (!(error instanceof katex.ParseError)) throw error;
      el.textContent = "Equation needs review";
    }
    el.dataset.rendered = "";
  }
  updateMathScrollFocus();
  document.fonts.ready.then(updateMathScrollFocus);
}
function bars(rows, link) {
  const max = Math.max(1, ...rows.map(r=>r.count));
  return rows.map(r=>'<div class="bar-row"><a href="'+link(r)+'">'+esc(r.label)+'</a><div class="track" aria-hidden="true"><span style="width:'+100*r.count/max+'%"></span></div><span class="num">'+r.count+'</span></div>').join("");
}
function grouped(rows, key, label) {
  const map = new Map();
  for (const row of rows) {
    const k=key(row);
    if (!map.has(k)) map.set(k,{key:k,label:label(row),count:0,question_ids:[]});
    const item=map.get(k); item.count++; item.question_ids.push(row.question_id);
  }
  return [...map.values()].sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));
}
function renderOverview() {
  const total=data.questions.length, reviewed=data.questions.filter(eligible).length;
  const scored=data.questions.filter(q=>q.scored_practice_eligible).length;
  const cleared=data.questions.filter(isPractisable).length;
  const complete=data.years.filter(y=>y.complete).length;
  const coverage=data.years.map(y=>'<div class="cover-row"><a href="'+href("years",{year:y.year})+'">'+y.year+'</a><div class="track" aria-hidden="true"><span style="width:'+100*y.reviewed_count/y.source_question_count+'%"></span></div><span class="num">'+y.reviewed_count+'/'+y.source_question_count+'</span>'+pill(y.complete?"Complete":"Partial",y.complete)+'</div>').join("");
  const metric=(value,label,note)=>'<div class="metric"><span class="label">'+label+'</span><strong>'+value+'</strong><small class="muted">'+note+'</small></div>';
  const top=data.chapters.reviewed_pool.filter(r=>r.count).slice(0,6);
  const priorities=data.study.chapter_priority.slice(0,4);
  const date = value => '<time datetime="'+esc(value)+'">'+esc(value)+'</time>';
  const dates = '<p class="small muted">Dataset last updated '+(data.dataset_updated ? date(data.dataset_updated) : 'date unavailable')+
    ' · Analytics generated '+date(data.analytics_generated)+' (UTC)</p>';
  return '<section class="hero"><div><div class="eyebrow">SSC CGL · Junior Statistical Officer</div><h1>Statistics Intelligence</h1><p class="muted">Explore previous-year papers, syllabus weightage, and what to study next.</p>'+dates+'</div><a class="button" href="#roadmap">Open study roadmap</a></section>'+
    '<div class="grid metrics">'+metric(total,"Indexed questions",data.years.length+" examination papers")+
    metric(reviewed,"Reviewed for analysis",percent(reviewed,total)+" of the corpus")+
    metric(scored,"Practice-eligible in dataset",cleared+" cleared for this site")+
    metric(complete,"Complete papers",(data.years.length-complete)+" partially reviewed")+'</div>'+
    '<div class="grid two">'+panel("Chapter weightage","Eligible appearances across the "+reviewed+" reviewed questions",bars(top,r=>href("explorer",{chapter:r.key,status:"reviewed"})))+
    panel("Year-wise coverage","Reviewed questions / source paper",coverage)+'</div>'+
    '<div class="grid two section-gap">'+panel("Preparation priorities","Ranked using the complete 2018 paper first",priorities.map(p=>'<div class="bar-row"><a href="'+href("chapters",{year:2018})+'">'+esc(p.chapter)+'</a><span class="muted">2018 count</span><span class="num">'+p.full_2018.count+'</span></div>').join(""))+
    panel("Verification progress","Pool summaries describe reviewed records.",'<p><strong>'+reviewed+'</strong> eligible for analysis · <strong>'+(total-reviewed)+'</strong> still outside the analysis pool</p><div class="track"><span style="width:'+100*reviewed/total+'%"></span></div><p class="section-gap small muted">Partial-year counts can reflect review order. Use complete papers when comparing full-paper weightage.</p><a href="#years">Inspect examination years</a>')+'</div>';
}
function filters(page, html, update) {
  main.innerHTML = html;
  const form=main.querySelector("form[data-filters]");
  const refresh=()=>{const values=Object.fromEntries(new FormData(form)); update(values); typeset();};
  form.addEventListener("submit",event=>{event.preventDefault();refresh();});
  form.addEventListener("input",refresh);
  refresh();
}
const scopeOptions=[["reviewed","Reviewed analysis records"],["provisional","Awaiting analysis review"],["all","All indexed metadata"]];
const matchesStatus=(row,status)=>status==="reviewed"?eligible(row):status==="provisional"?!eligible(row):true;

function renderChapters(p) {
  filters("chapters",head("Chapter Intelligence","Rank syllabus chapters using reviewed appearances or inspect the verification inventory.")+
    '<section class="panel"><form data-filters class="controls">'+select("Examination year","year",yearOptions(),p.get("year"))+
    select("Scope","status",scopeOptions,p.get("status")??"reviewed")+'</form><div id="output"></div></section>',f=>{
    const rows=data.questions.filter(q=>(!f.year||q.examination_year===Number(f.year))&&matchesStatus(q,f.status));
    const confirmed=f.status==="reviewed";
    const denominator=rows.length;
    const yr=data.years.find(y=>String(y.year)===f.year);
    const ranks=grouped(rows,q=>q.chapter_id??"",q=>q.syllabus_chapter??"Unclassified");
    const context=confirmed?(yr&&yr.complete?"Complete paper. "+denominator+"/"+yr.source_question_count+" reviewed." :
      denominator+" reviewed appearances. Shares describe this reviewed subset.") :
      denominator+" records in this inventory. Provisional classifications do not enter confirmed weightage.";
    document.querySelector("#output").innerHTML='<div class="callout">'+esc(context)+'</div>'+
      bars(ranks.slice(0,7),r=>href("explorer",{chapter:r.key,year:f.year,status:f.status}))+'<div class="section-gap">'+
      table(["Chapter","Count","Reviewed share","Difficulty estimates","PYQ references"],ranks.map(r=>{
        const ds=grouped(r.question_ids.map(id=>rowsByID[id]),q=>q.estimated_difficulty??"Unestimated",q=>q.estimated_difficulty??"Unestimated");
        return [esc(r.label),r.count,confirmed?percent(r.count,denominator):"—",esc(ds.map(d=>d.label+" "+d.count).join(" · ")),refs(r.question_ids)];
      }))+'</div>';
  });
}
function heatmap(entries, years, topicMode=false) {
  const maximum=Math.max(1,...entries.flatMap(row=>row.cells.map(c=>c.count)));
  return table([topicMode?"Micro-topic":"Chapter",...years.map(y=>y.year+" ("+y.reviewed_count+"/"+y.source_question_count+")")],
    entries.map(row=>[esc(row.label),...row.cells.map((cell,i)=>{
      const y=years[i], absent=!cell.count&&!y.complete;
      return {attr:' style="--strength:'+Math.round(cell.count/maximum*40)+'%"',
        html:absent?'<span title="Not observed in the reviewed subset">—</span>':
          '<a href="'+href("explorer",{[topicMode?"topic":"chapter"]:row.key,year:y.year,status:"reviewed"})+
          '" title="'+cell.count+' of '+y.reviewed_count+' reviewed">'+cell.count+'/'+y.reviewed_count+'</a>'};
    })]),"heat");
}
function renderTopics() {
  filters("topics",head("Micro-topic Intelligence","Search syllabus topics, compare reviewed frequencies, and inspect supporting formulas.")+
    '<section class="panel"><form data-filters class="controls">'+search("Search topics")+
    select("Chapter","chapter",chapterOptions())+select("Group by","level",[["micro_topic","Micro-topic"],["subtopic","Subtopic"]])+
    select("Order","order",[["frequency","Highest frequency"],["name","Name A–Z"]])+'</form><div id="output"></div></section>',f=>{
    let ranks=data.topics[f.level].filter(r=>r.count&&(!f.chapter||
      (f.level==="micro_topic"?topics[r.key]?.chapter_id:r.key.split(" / ")[0])===f.chapter)&&
      r.label.toLowerCase().includes(f.query.toLowerCase().trim()));
    if(f.order==="name") ranks=[...ranks].sort((a,b)=>a.label.localeCompare(b.label));
    const key=f.level==="micro_topic"?"topic":"chapter";
    const chartLink=r=>href("explorer",{[key]:key==="topic"?r.key:r.key.split(" / ")[0],status:"reviewed"});
    const tableRows=ranks.map(r=>{const ids=new Set(r.question_ids); const ff=data.formulas.filter(x=>x.question_ids.some(q=>ids.has(q)));
      return [esc(r.label),r.count,percent(r.count,r.denominator),ff.length?ff.slice(0,2).map(x=>math(x.label)).join("<br>"):"—",refs(r.question_ids)];});
    const heat=ranks.slice(0,8).map(r=>({...r,cells:data.years.map(y=>({count:r.question_ids.filter(id=>rowsByID[id].examination_year===y.year).length}))}));
    document.querySelector("#output").innerHTML=bars(ranks.slice(0,8),chartLink)+
      '<div class="section-gap">'+table(["Topic","Count","Reviewed share","Related formulas","PYQ references"],tableRows)+'</div>'+
      (f.level==="micro_topic"&&heat.length?'<h2 class="section-gap">Topic heatmap</h2><p class="small muted">Observed counts by reviewed denominator. Dash indicates no observation in a partial paper.</p>'+heatmap(heat,data.years,true):"");
  });
}
function renderYears(p) {
  filters("years",head("Year-wise Analysis","Explore complete and partial papers using the reviewed denominator for each year.")+
    '<section class="panel"><form data-filters class="controls">'+select("Distribution year","year",yearOptions().slice(1),p.get("year")??data.years[0].year)+
    '</form><div id="output"></div></section>'+
    panel("Chapter heatmap","Count / reviewed denominator. Dash indicates no observation in a partial paper.",
      heatmap(Object.entries(chapters).map(([key,label])=>({key,label,cells:data.years.map(y=>y.distribution.find(r=>r.key===key))})),data.years)),f=>{
    const y=data.years.find(v=>v.year===Number(f.year))??data.years[0];
    document.querySelector("#output").innerHTML='<div class="panel-head"><h2>'+y.year+' distribution</h2>'+pill(y.complete?"Complete paper":"Partial review",y.complete)+'</div><p class="muted">'+y.reviewed_count+'/'+y.source_question_count+' reviewed · '+(y.complete?"Full-paper counts":"Reviewed subset counts")+'</p>'+
      bars(y.distribution.filter(r=>r.count),r=>href("explorer",{chapter:r.key,year:y.year,status:"reviewed"}));
  });
}
function renderPareto() {
  filters("pareto",head("Pareto Analysis","Find the smallest frequency-ranked set of micro-topics reaching your target share.")+
    '<section class="panel"><form data-filters class="controls">'+select("Scope","scope",[["pool","Reviewed pool"],...Object.keys(data.pareto.complete_papers).map(y=>[y,y+" complete paper"])])+
    '<label>Target coverage<input type="range" name="target" min="1" max="100" value="80"></label></form><div id="output"></div></section>',f=>{
    const scope=f.scope==="pool"?data.pareto.reviewed_pool:data.pareto.complete_papers[f.scope];
    const ordered=[...scope.micro_topic.at(-1).topic_ids,...data.topics.micro_topic.filter(r=>r.count).map(r=>r.key)];
    const relevant=data.questions.filter(q=>eligible(q)&&(f.scope==="pool"||q.examination_year===Number(f.scope)));
    const ranks=grouped(relevant,q=>q.topic_id,q=>q.micro_topic);
    ranks.sort((a,b)=>b.count-a.count||ordered.indexOf(a.key)-ordered.indexOf(b.key));
    let cumulative=0;
    const points=ranks.map(r=>cumulative+=r.count);
    const target=Number(f.target);
    const first=points.findIndex(n=>100*n>=target*relevant.length);
    const n=first+1;
    const x=i=>49+i*656/ranks.length;
    const y=i=>224-(i/relevant.length)*193;
    const line=["49,224",...points.map((value,i)=>x(i+1)+","+y(value))].join(" ");
    const targetY=224-193*target/100;
    const svg='<svg class="chart-svg" viewBox="0 0 740 252" role="img" aria-label="Cumulative reviewed coverage by micro-topic count">'+
      '<path d="M49 31V224H705" fill="none" stroke="var(--line)"/>'+
      [0,25,50,75,100].map(t=>'<text x="40" y="'+(228-t*1.93)+'" text-anchor="end">'+t+'%</text>').join("")+
      '<line x1="49" y1="'+targetY+'" x2="705" y2="'+targetY+'" stroke="var(--muted)" stroke-dasharray="5 6"/>'+
      '<polyline points="'+line+'" stroke="var(--bar)" stroke-width="3" fill="none"/>'+
      '<circle cx="'+x(n)+'" cy="'+y(points[first])+'" r="6" fill="var(--accent)"/>'+
      '<text x="49" y="245">0</text><text x="705" y="245" text-anchor="end">'+ranks.length+' micro-topics</text></svg>';
    document.querySelector("#output").innerHTML='<div class="panel-head"><h2>'+n+' micro-topics for '+target+'% coverage</h2>'+pill(relevant.length+" reviewed")+'</div>'+
      '<p class="muted">'+points[first]+'/'+relevant.length+' questions ('+percent(points[first],relevant.length)+') in this scope.</p>'+svg+
      table(["Micro-topic","Count","Cumulative","PYQ references"],ranks.slice(0,n).map((r,i)=>[esc(r.label),r.count,percent(points[i],relevant.length),refs(r.question_ids,2)]));
  });
}
function renderFormulas(p) {
  filters("formulas",head("Formula Handbook","Browse recorded formulas and theorems by syllabus chapter.")+
    '<section class="panel"><form data-filters class="controls">'+select("Chapter","chapter",chapterOptions(),p.get("chapter"))+search("Search formulas and concepts")+
    '</form><div id="output"></div></section>',f=>{
    const query=f.query.toLowerCase().trim();
    const groups=Object.entries(chapters).filter(([cid])=>!f.chapter||cid===f.chapter).map(([cid,title])=>{
      const entries=data.formulas.map(formula=>({...formula,members:formula.question_ids.filter(id=>rowsByID[id].chapter_id===cid)}))
        .filter(r=>r.members.length).map(r=>({...r,topicList:[...new Set(r.members.map(id=>rowsByID[id].topic_id))].map(id=>topics[id]).filter(Boolean)}))
        .filter(r=>[r.label,...r.topicList.map(t=>t.micro_topic)].join(" ").toLowerCase().includes(query));
      return {title,entries};
    }).filter(g=>g.entries.length);
    document.querySelector("#output").innerHTML=groups.map(g=>'<h2 class="section-gap">'+esc(g.title)+'</h2>'+
      g.entries.map(f=>'<details><summary>'+math(f.label)+' <span class="pill">'+f.members.length+' references</span></summary>'+
        '<div class="formula">'+f.topicList.map(t=>'<p><strong>'+esc(t.micro_topic)+'</strong><br>'+esc(t.shortest_reliable_solution_method)+
          '<br><span class="muted">Use with '+esc(t.required_prerequisite_knowledge)+' · Trap: '+esc(t.common_conceptual_trap)+'</span></p>').join("")+
        '<p>PYQ references · '+refs(f.members)+'</p></div></details>').join("")).join("")||'<p>No matching formula annotations.</p>';
  });
}
const patternNames={exact_repetition:"Exact repetition",numerical_variation:"Numerical variation",structurally_identical_model:"Structural model"};
function renderPatterns() {
  filters("patterns",head("Pattern Bank","Compare source-reviewed repetitions and the statistical methods they share.")+
    '<section class="panel"><form data-filters class="controls">'+select("Pattern type","type",[["","All types"],...Object.entries(patternNames)])+
    search("Search patterns")+'</form><div id="output"></div></section>',f=>{
    const query=f.query.toLowerCase().trim();
    const ranks=data.patterns.filter(p=>(!f.type||p.category===f.type)&&[p.pattern_id,p.model,...p.question_ids].join(" ").toLowerCase().includes(query));
    document.querySelector("#output").innerHTML=table(["Pattern","Type","Common approach","Related questions"],ranks.map(p=>{
      const linked=p.question_ids.map(id=>topics[rowsByID[id]?.topic_id]).filter(Boolean);
      const methods=[...new Set(linked.map(t=>t.shortest_reliable_solution_method))];
      return [esc(p.pattern_id),pill(patternNames[p.category]),'<strong>'+esc(p.model??linked[0]?.micro_topic??"Shared source item")+
        '</strong><br>'+esc(methods.slice(0,2).join(" ")),refs(p.question_ids,10)];
    }));
  });
}
function provenance(q) {
  return '<ul><li>RBE highlight: '+esc(q.rbe_highlighted_answer??"Unavailable")+
    '</li><li>Independent option: '+esc(q.independently_derived_answer??"Unavailable")+
    '</li><li>Official SSC option: '+esc(q.official_ssc_answer??"Unavailable")+
    (q.official_ssc_source?' · '+esc(q.official_ssc_source):"")+
    '</li><li>Answer review: '+esc(name(q.answer_verification_status))+'</li></ul>'+
    (q.public_issue?'<p class="callout">'+esc(q.public_issue)+'</p>':"");
}
function questionDetail(q) {
  return panel(short(q.question_id),q.syllabus_chapter+" · "+q.micro_topic,
    '<p class="small muted">RBE English compilation · PDF '+(q.source_pages.length===1?"page ":"pages ")+esc(q.source_pages.join(", "))+'</p>'+
    '<p>'+pill(name(q.classification_status))+' '+pill(name(q.transcription_status),eligible(q))+'</p>'+
    (q.content_publishable?'<p>'+math(q.question_text)+'</p><ol>'+q.options.map(o=>'<li>'+math(o)+'</li>').join("")+'</ol>':
     '<p class="callout">Reference only. Redistribution clearance for the question content is unavailable.</p>')+provenance(q));
}
function renderExplorer(p) {
  const selected=rowsByID[p.get("id")];
  const state={page:0,chapter:p.get("chapter")??""};
  const unique=k=>[...new Set(data.questions.map(q=>q[k]).filter(Boolean))].sort().map(v=>[v,name(v)]);
  filters("explorer",head("PYQ Explorer","Filter original references and inspect source and answer provenance.")+
    (selected?questionDetail(selected):"")+
    '<section class="panel"><form data-filters class="controls">'+search("Search questions",p.get("query")??"")+
    select("Year","year",yearOptions(),p.get("year"))+select("Chapter","chapter",chapterOptions(),state.chapter)+
    select("Micro-topic","topic",topicOptions(state.chapter),p.get("topic"))+
    select("Difficulty","difficulty",[["","All difficulty levels"],...unique("estimated_difficulty")])+
    select("Question type","type",[["","All types"],...unique("question_type")])+
    select("Review scope","status",[scopeOptions[2],scopeOptions[0],scopeOptions[1]],p.get("status")??"all")+
    select("Verification","verification",[["","All verification states"],...unique("verification_status")])+
    select("Sort","sort",[["new","Newest first"],["old","Oldest first"],["topic","Micro-topic A–Z"]])+
    '</form><div id="output"></div></section>',f=>{
    if (state.chapter!==f.chapter) {
      const topicSelect=main.querySelector('select[name="topic"]');
      topicSelect.innerHTML=topicOptions(f.chapter).map(([v,label])=>'<option value="'+esc(v)+'">'+esc(label)+'</option>').join("");
      f.topic=""; state.chapter=f.chapter;
    }
    const query=f.query.toLowerCase().trim();
    const matches=data.questions.filter(q=>(!f.year||q.examination_year===Number(f.year))&&(!f.chapter||q.chapter_id===f.chapter)&&
      (!f.topic||q.topic_id===f.topic)&&(!f.difficulty||q.estimated_difficulty===f.difficulty)&&(!f.type||q.question_type===f.type)&&
      matchesStatus(q,f.status)&&(!f.verification||q.verification_status===f.verification)&&
      [q.question_id,q.syllabus_chapter,q.micro_topic,q.content_publishable?q.question_text:""].join(" ").toLowerCase().includes(query));
    matches.sort((a,b)=>f.sort==="topic"?(a.micro_topic??"").localeCompare(b.micro_topic??"")||a.question_id.localeCompare(b.question_id):
      (f.sort==="new"?b.examination_year-a.examination_year:a.examination_year-b.examination_year)||a.question_number-b.question_number);
    const result=main.querySelector("#output");
    function draw() {
      const pages=Math.max(1,Math.ceil(matches.length/20));
      state.page=Math.min(state.page,pages-1);
      result.innerHTML='<p class="small muted" aria-live="polite">'+matches.length+' matching references</p>'+
        table(["Reference","Chapter / micro-topic","Difficulty","PDF pages","Status"],matches.slice(state.page*20,state.page*20+20).map(q=>[
          '<a href="'+href("explorer",{...f,id:q.question_id})+'">'+esc(short(q.question_id))+'</a>',
          esc(q.syllabus_chapter??"Unclassified")+'<br><span class="muted">'+esc(q.micro_topic??"")+'</span>',
          esc(q.estimated_difficulty??"—"),esc(q.source_pages.join(", ")),pill(eligible(q)?"Reviewed":"Pending",eligible(q))
        ]))+'<div class="pagination"><button class="button secondary" id="previous" '+(state.page===0?"disabled":"")+
        '>Previous</button><span class="small">Page '+(state.page+1)+' of '+pages+'</span><button class="button secondary" id="next" '+
        (state.page+1>=pages?"disabled":"")+'>Next</button></div>';
      result.querySelector("#previous").onclick=()=>{state.page--;draw();};
      result.querySelector("#next").onclick=()=>{state.page++;draw();};
    }
    state.page=0;draw();
  });
}
function completeSession() {
  if (!session) return;
  const current=session;
  session=null;
  clearInterval(timer);
  results=scoreSession(current.rows,current.answers,current.points,current.penalty);
  const revision=readRevision();
  for (const item of results.results) {
    if (item.status==="wrong") revision.add(item.row.question_id);
    if (item.status==="correct") revision.delete(item.row.question_id);
  }
  storage.write(revisionKey(),[...revision]);
  if (location.hash.startsWith("#practice")) renderPractice();
}
function renderPractice() {
  const title=head("Practice Arena","Configure a timed session using verified questions cleared for this site.");
  if (session) {
    const q=session.rows[session.index];
    main.innerHTML=title+'<section class="panel"><div class="panel-head"><h2>Question '+(session.index+1)+' of '+session.rows.length+
      '</h2><span class="pill" id="clock" role="timer"></span></div><p class="muted">'+esc(short(q.question_id))+' · '+esc(q.micro_topic)+'</p><p>'+math(q.question_text)+
      '</p><fieldset><legend>Choose one option</legend>'+q.options.map((option,i)=>'<label class="answer-option"><input type="radio" name="answer" value="'+(i+1)+'"'+
      (session.answers[q.question_id]===i+1?" checked":"")+'><span>'+math(option)+'</span></label>').join("")+
      '</fieldset><div class="pagination"><button id="prev-q" class="button secondary" '+(session.index===0?"disabled":"")+'>Previous</button><button id="clear-q" class="button secondary">Clear answer</button>'+
      '<button id="next-q" class="button secondary" '+(session.index+1===session.rows.length?"disabled":"")+'>Next</button><button id="finish" class="button">Finish session</button></div></section>';
    for(const input of main.querySelectorAll('[name="answer"]')) input.onchange=()=>{session.answers[q.question_id]=Number(input.value);};
    main.querySelector("#prev-q").onclick=()=>{session.index--;renderPractice();};
    main.querySelector("#next-q").onclick=()=>{session.index++;renderPractice();};
    main.querySelector("#clear-q").onclick=()=>{delete session.answers[q.question_id];renderPractice();};
    main.querySelector("#finish").onclick=completeSession;
    tick();
    typeset();
    return;
  }
  if (results) {
    main.innerHTML=title+panel("Session results","Accuracy is correct answers divided by attempted answers.",
      '<div class="controls">'+pill("Score "+Number(results.points.toFixed(2)),true)+pill(results.correct+" correct")+
      pill(results.wrong+" wrong")+pill(results.unanswered+" unanswered")+pill("Accuracy "+(results.accuracy===null?"—":percent(results.accuracy,1)))+
      '</div>'+results.results.map(({row,selected,correct,status})=>'<details><summary>'+esc(short(row.question_id))+' · '+esc(name(status))+'</summary><p>'+
        math(row.question_text)+'</p><p>Selected: '+esc(selected??"—")+' · Correct option: '+correct+'</p>'+
        '<p>'+math(row.independent_solution??"No explanation is recorded for this question.")+'</p>'+provenance(row)+'</details>').join("")+
      '<p class="section-gap"><button class="button" id="again">Set up another session</button></p>');
    main.querySelector("#again").onclick=()=>{results=null;renderPractice();};
    typeset();
    return;
  }
  const cleared=data.questions.filter(isPractisable);
  const scored=data.questions.filter(q=>q.scored_practice_eligible).length;
  const profiles=storage.read(profilesKey,[]);
  const revision=readRevision();
  const availableRevision=cleared.filter(q=>revision.has(q.question_id)).length;
  main.innerHTML=title+panel("Study profile","Revision progress stays in this browser. Use a separate profile for each learner on a shared browser.",
    '<div class="controls">'+select("Study profile","profile",[["","Default profile"],...profiles.map(name=>[name,name])],profile)+'</div>'+
    '<form id="add-profile" class="controls"><label>New profile name<input name="profileName" maxlength="40" required></label>'+
    '<button class="button secondary">Add profile</button></form>')+
    panel("Session setup",cleared.length+" publishable scored items · "+scored+" scored items in the source dataset",
    (!cleared.length?'<div class="callout">Scored sessions are unavailable because no question content has documented redistribution clearance. PYQ references and study analytics are available.</div>':"")+
    '<form id="setup" class="controls">'+select("Mode","mode",[["mixed","Mixed topics"],["chapter","Chapter practice"],["revision","Wrong-question revision ("+availableRevision+")"]])+
    select("Chapter","chapter",[["","Choose a chapter"],...Object.entries(chapters)])+
    '<label>Questions<input type="number" name="count" min="1" max="100" value="10" required></label><label>Minutes<input type="number" name="minutes" min="1" max="240" value="15" required></label>'+
    '<label>Correct points<input type="number" name="points" min="0.01" max="100" step="0.01" value="2" required></label><label>Wrong penalty<input type="number" name="penalty" min="0" max="100" step="0.01" value="0.50" required></label>'+
    '<button class="button" '+(!cleared.length?"disabled":"")+'>Start session</button></form><p id="setup-status" class="muted small" aria-live="polite"></p>');
  function switchProfile(value) {
    profile=value;
    storage.write(progressPrefix + ":active",profile);
    renderPractice();
    main.querySelector('[name="profile"]').focus();
  }
  const profileSelect=main.querySelector('[name="profile"]');
  profileSelect.onchange=()=>switchProfile(profileSelect.value);
  const addProfile=main.querySelector("#add-profile");
  addProfile.onsubmit=event=>{
    event.preventDefault();
    const input=addProfile.elements.profileName;
    const value=input.value.trim();
    if (!value) {
      input.setCustomValidity("Enter a profile name.");
      input.reportValidity();
      return;
    }
    const saved=storage.read(profilesKey,[]);
    if (!saved.includes(value)) storage.write(profilesKey,[...saved,value]);
    switchProfile(value);
  };
  addProfile.elements.profileName.oninput=event=>event.target.setCustomValidity("");
  const form=main.querySelector("#setup");
  const label=form.elements.chapter.closest("label");
  function updateSetup() {
    const mode=form.elements.mode.value;
    label.hidden=mode!=="chapter";
    label.style.display=mode==="chapter"?"grid":"none";
    const cid=form.elements.chapter.value;
    const count=cleared.filter(q=>mode==="revision"?revision.has(q.question_id):mode==="chapter"?q.chapter_id===cid:true).length;
    main.querySelector("#setup-status").textContent=count+" questions available in this mode.";
    form.querySelector("button").disabled=count===0;
  }
  form.oninput=updateSetup;
  updateSetup();
  form.onsubmit=event=>{
    event.preventDefault();
    const f=Object.fromEntries(new FormData(form));
    const selected=selectQuestions(cleared,Number(f.count),{
      chapter:f.mode==="chapter"?f.chapter:"", revision:f.mode==="revision"?revision:null,
    });
    if(selected.length!==Number(f.count)) {
      main.querySelector("#setup-status").textContent="Choose a question count of "+selected.length+" or fewer for this mode.";
      return;
    }
    session={rows:selected,answers:{},index:0,points:Number(f.points),penalty:Number(f.penalty),
      deadline:Date.now()+Number(f.minutes)*60000};
    timer=setInterval(tick,250);
    renderPractice();
  };
}
function tick() {
  if (!session) return;
  const seconds=Math.max(0,Math.ceil((session.deadline-Date.now())/1000));
  if(seconds===0){completeSession();return;}
  const clock=main.querySelector("#clock");
  if(clock) clock.textContent=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")+" remaining";
}
function renderRoadmap() {
  const priority=data.study.chapter_priority;
  return head("Study Roadmap","Follow prerequisite order, then practise the highest-yield topics within each chapter.")+
    panel("Recommended study sequence","Priority uses the complete 2018 paper first. Pooled frequencies describe reviewed records.",
      '<ol class="progress-list">'+data.study.recommended_study_sequence.map(s=>{
        const p=priority.find(x=>x.chapter_id===s.chapter_id);
        const prereqs=data.study.prerequisite_edges.filter(e=>e.target_chapter_id===s.chapter_id).map(e=>chapters[e.prerequisite_chapter_id]);
        return '<li><a href="'+href("formulas",{chapter:s.chapter_id})+'"><strong>'+esc(s.chapter)+'</strong></a>'+
          ' <span class="pill">Priority '+p.rank+'</span>'+
          '<br><span class="small muted">'+(prereqs.length?'Prerequisites: '+esc(prereqs.join(", "))+' · ':"")+
          esc(p.leading_micro_topics.map(t=>t.label).join(", "))+'</span><br>'+
          '<span class="small">Start with '+refs(p.leading_micro_topics[0]?.question_ids??s.question_ids,3)+'</span></li>';
      }).join("")+'</ol>')+
    '<div class="grid two">'+panel("High-yield micro-topics","By occurrence in the reviewed pool",
      bars(data.study.high_yield_micro_topics.slice(0,8),r=>href("explorer",{topic:r.key,status:"reviewed"})))+
    panel("Plan your practice","Use published topic evidence and reference links.",
      '<p><a href="#formulas">Review essential formulas and assumptions</a></p><p><a href="#patterns">Compare repeated question models</a></p><p><a href="#practice">Configure a practice session</a></p>')+'</div>';
}
const supportButton = supporterURL ? '<a class="button secondary" href="' + esc(supporterURL) + '">Buy Me a Coffee</a>' : "";
const contribute = '<a href="' + esc(contributionURL) + '">Contribute</a>';
document.querySelector("#community-links").innerHTML = contribute + (supportButton ? " " + supportButton : "");
const renderers={support:()=>head("Support JSO Intelligence","The site is free and donations are completely voluntary.") +
    (supportButton || '<p class="muted">The Buy Me a Coffee link is disabled until a supporter profile is supplied.</p>'),overview:renderOverview,chapters:renderChapters,topics:renderTopics,years:renderYears,
  pareto:renderPareto,formulas:renderFormulas,patterns:renderPatterns,explorer:renderExplorer,
  practice:renderPractice,roadmap:renderRoadmap};
function toggleMenu(open) {
  sidebar.classList.toggle("open",open);
  menu.setAttribute("aria-expanded",String(open));
  shell.inert=open;
}
matchMedia("(max-width:760px)").addEventListener("change",event=>{if(!event.matches)toggleMenu(false);});
menu.onclick=()=>{
  toggleMenu(true);
  document.querySelector("#menu-close").focus();
};
document.querySelector("#menu-close").onclick=()=>{toggleMenu(false);menu.focus();};
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&sidebar.classList.contains("open")){toggleMenu(false);menu.focus();}});
document.querySelector(".skip").onclick=event=>{event.preventDefault();main.focus();};
const themeButton=document.querySelector("#theme");
function theme(value){
  document.documentElement.dataset.theme=value;
  themeButton.textContent=value==="dark"?"☀":"☾";
  themeButton.setAttribute("aria-label",value==="dark"?"Switch to light theme":"Switch to dark theme");
}
theme(storage.read("jso-theme",matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"));
themeButton.onclick=()=>{
  const value=document.documentElement.dataset.theme==="dark"?"light":"dark";
  theme(value);storage.write("jso-theme",value);
};
function route(focus=false){
  if(!data)return;
  const [key,query=""]=location.hash.slice(1).split("?");
  const page=Object.hasOwn(renderers,key)?key:"overview";
  document.querySelector("#crumb").textContent=labels[page];
  document.title=page==="overview"?"SSC CGL JSO Statistics · JSO Intelligence":labels[page]+" · JSO Intelligence";
  document.querySelector("#navigation").innerHTML=nav.map(([group,links])=>'<div class="nav-heading">'+esc(group)+'</div>'+
    links.map(([id,label,icon])=>'<a href="#'+id+'" class="nav-link"'+(page===id?' aria-current="page"':"")+ 
      '><span class="nav-icon" aria-hidden="true">'+icon+'</span>'+esc(label)+'</a>').join("")).join("") +
    '<div class="nav-heading">Community</div><a class="nav-link" href="' + esc(contributionURL) + '">Contribute</a>' +
    (supportButton ? '<div class="nav-support">' + supportButton + '</div>' : '');
  toggleMenu(false);
  const html=renderers[page](new URLSearchParams(query));
  if(typeof html==="string") main.innerHTML=html;
  typeset();
  if(focus){window.scrollTo(0,0);main.focus({preventScroll:true});}
}
window.addEventListener("hashchange",()=>route(true));
try {
  const response=await fetch(new URL("./dataset.json",import.meta.url));
  if(!response.ok)throw new Error("Dataset request failed");
  data=await response.json();
  chapters=Object.fromEntries(data.taxonomy.chapters.map(c=>[c.chapter_id,c.name]));
  topics=Object.fromEntries(data.taxonomy.chapters.flatMap(c=>c.topics.map(t=>[t.topic_id,{...t,chapter_id:c.chapter_id}])));
  rowsByID=Object.fromEntries(data.questions.map(r=>[r.question_id,r]));
  renderers.notes = createNotes({main,data,storage,key:progressPrefix + ":notes",esc,href,head,panel,table,refs,typeset});
  route();
} catch(error) {
  console.error(error);
  main.innerHTML=panel("Dataset unavailable","Serve the built site over HTTP and reload this page.","");
}
