import {createNotes} from "./notes.mjs";
import {contributionURL, supporterURL} from "./community.mjs";

const nav = [
  ["Textbook", [["notes","Study Notes","▤"],["formulas","Formula Handbook","ƒ"],["roadmap","Study Roadmap","≡"]]],
  ["PYQ analytics", [["overview","Overview","◫"],["chapters","Chapter Intelligence","▥"],["topics","Micro-topic Intelligence","⊞"],["years","Year-wise Analysis","▦"],["pareto","Pareto Analysis","◔"],["patterns","Pattern Bank","◇"],["explorer","PYQ Explorer","⌕"],["quality","Data Quality","ⓘ"]]],
];
const labels = Object.fromEntries(nav.flatMap(([, links]) => links.map(([id, name]) => [id, name])));
labels.support = "Support";
const main = document.querySelector("main");
const shell = document.querySelector(".shell");
const sidebar = document.querySelector("#sidebar");
const menu = document.querySelector("#menu");
let data, chapters, topics, rowsByID, notesByChapter, handbook;
const esc = value => String(value ?? "").replace(/[&<>"']/g, s => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[s]));
const name = key => String(key ?? "Unclassified").replaceAll("_", " ").replace(/^\w/, x => x.toUpperCase());
const percent = (n, d) => d ? (100*n/d).toFixed(1).replace(/\.0$/,"") + "%" : "—";
const short = id => id.replace("SSC-CGL-JSO-", "");
const href = (page, params = {}) => "#" + page + (Object.keys(params).length ? "?" + new URLSearchParams(params) : "");
const pyq = id => '<a href="' + href("explorer",{id}) + '">' + esc(short(id)) + '</a>';
function textbookLink(chapterId, label, topicId) {
  const chapter = notesByChapter.get(chapterId);
  if (!chapter) return esc(label);
  const params = {chapter:chapter.id};
  if (topicId) params.mapping = topicId;
  return '<a href="' + href("notes", params) + '">' + esc(label) + '</a>';
}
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

// Typesetting equivalents for legacy annotations that encode scripts in plain text.
const annotationTeX = new Map([
  ["P(X=k)=C(n,k)p^k(1−p)^(n−k)", String.raw`P(X=k)=\binom nk p^k(1-p)^{n-k}`],
  ["F=MS_between/MS_error", String.raw`F=\frac{\mathrm{MS}_{\mathrm{between}}}{\mathrm{MS}_{\mathrm{error}}}`],
  ["b_yx=rσ_y/σ_x", String.raw`b_{yx}=r\frac{\sigma_y}{\sigma_x}`],
  ["b_yx=Cov(X,Y)/Var(X)", String.raw`b_{yx}=\frac{\operatorname{Cov}(X,Y)}{\operatorname{Var}(X)}`],
  ["r=Cov(X,Y)/(σ_Xσ_Y)", String.raw`r=\frac{\operatorname{Cov}(X,Y)}{\sigma_X\sigma_Y}`],
  ["σ²_combined=Σnᵢ[σᵢ²+(x̄ᵢ−x̄)²]/Σnᵢ", String.raw`\sigma^2_{\mathrm{combined}}=\frac{\sum_i n_i[\sigma_i^2+(\bar x_i-\bar x)^2]}{\sum_i n_i}`],
  ["(Q_3-M_d)-(M_d-Q_1)=Q_3+Q_1-2M_d", String.raw`(Q_3-M_d)-(M_d-Q_1)=Q_3+Q_1-2M_d`],
  ["E(MSE)=σ² and E(MSA)=σ²+Σnⱼ(μⱼ−μ̄_w)²/(k−1)", String.raw`E(\mathrm{MSE})=\sigma^2,\quad E(\mathrm{MSA})=\sigma^2+\frac{\sum_j n_j(\mu_j-\bar\mu_w)^2}{k-1}`],
  ["E[X^r]=θ^r/(r+1)", String.raw`E[X^r]=\frac{\theta^r}{r+1}`],
  ["F_observed=s₁²/s₂²", String.raw`F_{\mathrm{observed}}=\frac{s_1^2}{s_2^2}`],
  ["I=100P_R/P_B", String.raw`I=100\frac{P_R}{P_B}`],
  ["MS=SS/df and F=MS_between/MS_error", String.raw`\mathrm{MS}=\frac{\mathrm{SS}}{\mathrm{df}},\quad F=\frac{\mathrm{MS}_{\mathrm{between}}}{\mathrm{MS}_{\mathrm{error}}}`],
  ["MS_error=SSE/(N−k)", String.raw`\mathrm{MS}_{\mathrm{error}}=\frac{\mathrm{SSE}}{N-k}`],
  ["Mode=L+h(f_m−f_prev)/(2f_m−f_prev−f_next)", String.raw`\mathrm{Mode}=L+h\frac{f_m-f_{\mathrm{prev}}}{2f_m-f_{\mathrm{prev}}-f_{\mathrm{next}}}`],
  ["P(T>t)=e^(−λt)", String.raw`P(T>t)=e^{-\lambda t}`],
  ["P(X=k)=e^(−λ)λ^k/k!", String.raw`P(X=k)=e^{-\lambda}\frac{\lambda^k}{k!}`],
  ["P_ME=Σp₁(q₀+q₁)/Σp₀(q₀+q₁)", String.raw`P_{\mathrm{ME}}=\frac{\sum p_1(q_0+q_1)}{\sum p_0(q_0+q_1)}`],
  ["Q₁=L+h(N/4−C_previous)/f", String.raw`Q_1=L+h\frac{N/4-C_{\mathrm{previous}}}{f}`],
  ["Q₂=(x_(n/2)+x_(n/2+1))/2 for even n", String.raw`Q_2=\frac{x_{(n/2)}+x_{(n/2+1)}}{2}\quad(n\text{ even})`],
  ["X̄±t_(n−1,α/2)s/√n", String.raw`\bar X\pm t_{n-1,\alpha/2}\frac{s}{\sqrt n}`],
  ["X̄±z_(α/2)σ/√n", String.raw`\bar X\pm z_{\alpha/2}\frac{\sigma}{\sqrt n}`],
  ["b_yx b_xy=r²", String.raw`b_{yx}b_{xy}=r^2`],
  ["p_X(x)=Σ_y p(X=x,Y=y)", String.raw`p_X(x)=\sum_y p(X=x,Y=y)`],
  ["r=sign(b_yx)√(b_yx b_xy)", String.raw`r=\operatorname{sign}(b_{yx})\sqrt{b_{yx}b_{xy}}`],
  ["x̄_new=x̄_old+(Σcorrect−Σincorrect)/n", String.raw`\bar x_{\mathrm{new}}=\bar x_{\mathrm{old}}+\frac{\sum\text{correct}-\sum\text{incorrect}}{n}`],
  ["xₙ=n x̄ₙ−(n−1)x̄_(n−1)", String.raw`x_n=n\bar x_n-(n-1)\bar x_{n-1}`],
  ["μ²_(2j+1)≤μ_(2j)μ_(2j+2)", String.raw`\mu_{2j+1}^2\le\mu_{2j}\mu_{2j+2}`],
  ["μᵣ=E[(X−μ)^r]", String.raw`\mu_r=E[(X-\mu)^r]`],
]);
function math(value) {
  const str = annotationTeX.get(value) ?? String(value ?? "");
  if (!str) return "—";
  if (str.includes("\\(")) {
    return str.split(/(\\\([\s\S]*?\\\))/).map(part => part.startsWith("\\(") && part.endsWith("\\)")
      ? '<span data-tex="'+esc(part.slice(2,-2))+'">Loading equation…</span>' : esc(part)).join("");
  }
  // The corpus also contains Unicode and plain-text formulas. Preserve their original rendering.
  if (annotationTeX.has(value) || /\\[A-Za-z]+/.test(str))
    return '<span data-tex="'+esc(str)+'">Loading equation…</span>';
  return esc(str).replaceAll("\n","<br>");
}
let katexReady;
function loadKatexAsset(element, urlAttribute, filename, integrity) {
  return new Promise((resolve, reject) => {
    element[urlAttribute] = new URL("./katex/" + filename, import.meta.url).href;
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
    for (const el of main.querySelectorAll("[data-tex]")) el.textContent = "Equation unavailable";
    return;
  }
  for (const el of main.querySelectorAll("[data-tex]:not([data-rendered])")) {
    try {
      katex.render(el.dataset.tex, el, {displayMode:el.hasAttribute("data-display"),
        throwOnError:true, trust:false, output:"htmlAndMathml"});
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
  const published=data.notes.chapters.filter(c=>c.status==="complete").length;
  const complete=data.years.filter(y=>y.complete).length;
  const coverage=data.years.map(y=>'<div class="cover-row"><a href="'+href("years",{year:y.year})+'">'+y.year+'</a><div class="track" aria-hidden="true"><span style="width:'+100*y.reviewed_count/y.source_question_count+'%"></span></div><span class="num">'+y.reviewed_count+'/'+y.source_question_count+'</span>'+pill(y.complete?"Complete":"Partial",y.complete)+'</div>').join("");
  const metric=(value,label,note)=>'<div class="metric"><span class="label">'+label+'</span><strong>'+value+'</strong><small class="muted">'+note+'</small></div>';
  const top=data.chapters.reviewed_pool.filter(r=>r.count).slice(0,6);
  const priorities=data.study.chapter_priority.slice(0,4);
  const date = value => '<time datetime="'+esc(value)+'">'+esc(value)+'</time>';
  const dates = '<p class="small muted">Dataset last updated '+(data.dataset_updated ? date(data.dataset_updated) : 'date unavailable')+
    ' · Analytics generated '+date(data.analytics_generated)+' (UTC)</p>';
  return '<section class="hero"><div><div class="eyebrow">SSC CGL · Junior Statistical Officer</div><h1>Statistics for the JSO examination</h1><p class="muted">Read the textbook, explore worked examples, and trace syllabus topics to previous-year questions.</p>'+dates+'</div><a class="button" href="#notes">Browse study notes</a></section>'+
    '<div class="grid metrics">'+metric(published,"Textbook chapters","English study notes")+metric(total,"Indexed questions",data.years.length+" examination papers")+
    metric(reviewed,"Reviewed for analysis",percent(reviewed,total)+" of the corpus")+
    metric(complete,"Complete papers",(data.years.length-complete)+" partially reviewed")+'</div>'+
    '<div class="grid two">'+panel("Chapter weightage","Eligible appearances across the "+reviewed+" reviewed questions",bars(top,r=>href("explorer",{chapter:r.key,status:"reviewed"})))+
    panel("Year-wise coverage","Reviewed questions / source paper",coverage)+'</div>'+
    '<div class="grid two section-gap">'+panel("Preparation priorities","Ranked using the complete 2018 paper first",priorities.map(p=>'<div class="bar-row"><a href="'+href("chapters",{year:2018})+'">'+esc(p.chapter)+'</a><span class="muted">2018 count</span><span class="num">'+p.full_2018.count+'</span></div>').join(""))+
    panel("Review coverage","Pool summaries describe reviewed records.",'<p><strong>'+reviewed+'</strong> eligible for analysis · <strong>'+(total-reviewed)+'</strong> still outside the analysis pool</p><div class="track"><span style="width:'+100*reviewed/total+'%"></span></div><p class="section-gap small muted">Partial-year counts can reflect review order. Use complete papers when comparing full-paper weightage.</p><a href="#quality">Read the data-quality notes</a>')+'</div>';
}
function filters(html, update) {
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
  filters(head("Chapter Intelligence","Rank syllabus chapters using reviewed appearances or inspect the verification inventory.")+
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
        return [textbookLink(r.key, r.label),r.count,confirmed?percent(r.count,denominator):"—",esc(ds.map(d=>d.label+" "+d.count).join(" · ")),refs(r.question_ids)];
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
function renderTopics(p) {
  filters(head("Micro-topic Intelligence","Search syllabus topics, compare reviewed frequencies, and inspect supporting formulas.")+
    '<section class="panel"><form data-filters class="controls">'+search("Search topics",p.get("query"))+
    select("Chapter","chapter",chapterOptions(),p.get("chapter"))+select("Group by","level",[["micro_topic","Micro-topic"],["subtopic","Subtopic"]])+
    select("Order","order",[["frequency","Highest frequency"],["name","Name A–Z"]])+'</form><div id="output"></div></section>',f=>{
    let ranks=data.topics[f.level].filter(r=>r.count&&(!f.chapter||
      (f.level==="micro_topic"?topics[r.key]?.chapter_id:r.key.split(" / ")[0])===f.chapter)&&
      r.label.toLowerCase().includes(f.query.toLowerCase().trim()));
    if(f.order==="name") ranks=[...ranks].sort((a,b)=>a.label.localeCompare(b.label));
    const key=f.level==="micro_topic"?"topic":"chapter";
    const chartLink=r=>href("explorer",{[key]:key==="topic"?r.key:r.key.split(" / ")[0],status:"reviewed"});
    const tableRows=ranks.map(r=>{const ids=new Set(r.question_ids); const ff=data.formulas.filter(x=>x.question_ids.some(q=>ids.has(q)));
      const chapterId = key==="topic" ? topics[r.key].chapter_id : r.key.split(" / ")[0];
      return [textbookLink(chapterId, r.label, key==="topic" ? r.key : null),r.count,percent(r.count,r.denominator),ff.length?ff.slice(0,2).map(x=>math(x.label)).join("<br>"):"—",refs(r.question_ids)];});
    const heat=ranks.slice(0,8).map(r=>({...r,cells:data.years.map(y=>({count:r.question_ids.filter(id=>rowsByID[id].examination_year===y.year).length}))}));
    document.querySelector("#output").innerHTML=bars(ranks.slice(0,8),chartLink)+
      '<div class="section-gap">'+table(["Topic","Count","Reviewed share","Related formulas","PYQ references"],tableRows)+'</div>'+
      (f.level==="micro_topic"&&heat.length?'<h2 class="section-gap">Topic heatmap</h2><p class="small muted">Observed counts by reviewed denominator. Dash indicates no observation in a partial paper.</p>'+heatmap(heat,data.years,true):"");
  });
}
function renderYears(p) {
  filters(head("Year-wise Analysis","Explore complete and partial papers using the reviewed denominator for each year.")+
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
  filters(head("Pareto Analysis","Find the smallest frequency-ranked set of micro-topics reaching your target share.")+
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
function handbookProse(value) {
  return String(value ?? "").split(/(\\\([\s\S]*?\\\))/).map(part =>
    part.startsWith("\\(") && part.endsWith("\\)")
      ? '<span data-tex="'+esc(part.slice(2,-2))+'"></span>' : esc(part)).join("");
}
const handbookMath = tex => '<span data-tex="'+esc(tex)+'" data-display></span>';
function renderFormulas(p) {
  const chapterOptions=[["","All nine chapters"],...handbook.chapters.map(c=>[c.id,c.title])];
  const chapterNav='<nav class="handbook-nav" aria-label="Formula chapters">'+
    handbook.chapters.map((c,i)=>'<a href="'+href("formulas",{chapter:c.id})+'"'+
      (p.get("chapter")===c.id?' aria-current="page"':"")+'>'+(i+1)+'. '+esc(c.title)+'</a>').join("")+'</nav>';
  filters('<div class="handbook-reader">'+head("Formula Handbook","A concise chapter-wise reference for the complete Statistics course.")+
    chapterNav+'<form data-filters class="handbook-controls">'+
    select("Chapter","chapter",chapterOptions,p.get("chapter"))+
    '<label>Search formulas, concepts or distributions<input name="query" type="search" value="'+esc(p.get("query")??"")+'" placeholder="e.g. Poisson, skewness, Fisher"></label>'+
    '</form><div id="output"></div></div>',f=>{
    const query=f.query.toLowerCase().trim();
    for(const link of main.querySelectorAll(".handbook-nav a")){
      const selected=new URLSearchParams(link.hash.split("?")[1]??"").get("chapter");
      if(selected===f.chapter)link.setAttribute("aria-current","page");
      else link.removeAttribute("aria-current");
    }
    const groups=handbook.chapters.filter(c=>!f.chapter||c.id===f.chapter).map(chapter=>{
      const topicNames=Object.fromEntries(chapter.topics.map(t=>[t.id,t.title]));
      const matches=entry=>!query||[entry.name,entry.symbols,entry.conditions,entry.keywords,
        topicNames[entry.topic_id],chapter.title].join(" ").toLowerCase().includes(query);
      const entries=handbook.entries.filter(e=>e.chapter_id===chapter.id&&matches(e));
      const comparisons=handbook.comparisons.filter(t=>t.chapter_id===chapter.id).map(t=>({
        ...t,rows:t.rows.filter(row=>!query||[t.title,...row,topicNames[row.at(-1)]].join(" ").toLowerCase().includes(query))
      })).filter(t=>t.rows.length);
      if(!entries.length&&!comparisons.length)return "";
      const grouped=new Map();
      for(const entry of entries){
        if(!grouped.has(entry.topic_id))grouped.set(entry.topic_id,[]);
        grouped.get(entry.topic_id).push(entry);
      }
      const topicLink=id=>href("notes",{chapter:chapter.id,topic:id});
      const body=chapter.topics.filter(t=>grouped.has(t.id)).map(t=>{
        const topicId=t.id,items=grouped.get(topicId);
        return (
        '<section class="handbook-topic"><h3><a href="'+topicLink(topicId)+'">'+
        esc(topicNames[topicId]??topicId)+'</a></h3>'+
        items.map(entry=>'<div class="handbook-entry"><h4>'+handbookProse(entry.name)+'</h4>'+
          '<div class="handbook-equation">'+handbookMath(entry.tex)+'</div>'+
          (entry.symbols?'<p><strong>Symbols:</strong> '+handbookProse(entry.symbols)+'</p>':"")+
          (entry.conditions?'<p><strong>Use:</strong> '+handbookProse(entry.conditions)+'</p>':"")+
          '</div>').join("")+'</section>');
      }).join("");
      const tables=comparisons.map(comp=>'<section class="handbook-comparison"><h3>'+esc(comp.title)+'</h3>'+
        '<div class="table-wrap"><table><thead><tr>'+comp.headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+
        comp.rows.map(row=>'<tr><th scope="row"><a href="'+topicLink(row.at(-1))+'">'+handbookProse(row[0])+'</a></th>'+
          row.slice(1,-1).map(cell=>'<td>'+(cell==="Undefined"||cell.startsWith("No ")||cell.startsWith("Any ")||cell.startsWith("MGF ")
            ?handbookProse(cell):'<span data-tex="'+esc(cell)+'"></span>')+'</td>').join("")+'</tr>').join("")+
        '</tbody></table></div></section>').join("");
      return '<section class="handbook-chapter"><h2>'+(handbook.chapters.indexOf(chapter)+1)+'. '+
        esc(chapter.title)+'</h2>'+body+tables+'</section>';
    }).filter(Boolean);
    document.querySelector("#output").innerHTML=groups.join("")||'<p>No matching formulas.</p>';
  });
}
const patternNames={exact_repetition:"Exact repetition",numerical_variation:"Numerical variation",structurally_identical_model:"Structural model"};
function renderPatterns() {
  filters(head("Pattern Bank","Compare source-reviewed repetitions and the statistical methods they share.")+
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
  return panel(short(q.question_id), q.syllabus_chapter ?? "Unclassified",
    (q.micro_topic ? '<p>'+textbookLink(q.chapter_id, q.micro_topic, q.topic_id)+'</p>' : '')+
    '<p class="small muted">RBE English compilation · PDF '+(q.source_pages.length===1?"page ":"pages ")+esc(q.source_pages.join(", "))+'</p>'+
    '<p>'+pill(name(q.classification_status))+' '+pill(name(q.transcription_status),eligible(q))+'</p>'+
    (q.content_publishable?'<p>'+math(q.question_text)+'</p><ol>'+q.options.map(o=>'<li>'+math(o)+'</li>').join("")+'</ol>':
     '<p class="callout">Reference only. Redistribution clearance for the question content is unavailable.</p>')+provenance(q));
}
function renderExplorer(p) {
  const selected=rowsByID[p.get("id")];
  const state={page:0,chapter:p.get("chapter")??""};
  const unique=k=>[...new Set(data.questions.map(q=>q[k]).filter(Boolean))].sort().map(v=>[v,name(v)]);
  filters(head("PYQ Explorer","Filter original references and inspect source and answer provenance.")+
    (selected?questionDetail(selected):"")+
    '<section class="panel"><form data-filters class="controls">'+search("Search questions",p.get("query")??"")+
    select("Year","year",yearOptions(),p.get("year"))+select("Chapter","chapter",chapterOptions(),state.chapter)+
    select("Micro-topic","topic",topicOptions(state.chapter),p.get("topic"))+
    select("Difficulty","difficulty",[["","All difficulty levels"],...unique("estimated_difficulty")],p.get("difficulty"))+
    select("Question type","type",[["","All types"],...unique("question_type")],p.get("type"))+
    select("Review scope","status",[scopeOptions[2],scopeOptions[0],scopeOptions[1]],p.get("status")??"all")+
    select("Verification","verification",[["","All verification states"],...unique("verification_status")],p.get("verification"))+
    select("Sort","sort",[["new","Newest first"],["old","Oldest first"],["topic","Micro-topic A–Z"]],p.get("sort"))+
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
          esc(q.syllabus_chapter??"Unclassified")+'<br>'+textbookLink(q.chapter_id, q.micro_topic??"", q.topic_id),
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
function renderRoadmap() {
  const priority=data.study.chapter_priority;
  return head("Study Roadmap","Follow prerequisite order, then practise the highest-yield topics within each chapter.")+
    panel("Recommended study sequence","Priority uses the complete 2018 paper first. Pooled frequencies describe reviewed records.",
      '<ol class="roadmap-list">'+data.study.recommended_study_sequence.map(s=>{
        const p=priority.find(x=>x.chapter_id===s.chapter_id);
        const prereqs=data.study.prerequisite_edges.filter(e=>e.target_chapter_id===s.chapter_id).map(e=>chapters[e.prerequisite_chapter_id]);
        return '<li><strong>'+textbookLink(s.chapter_id,s.chapter)+'</strong>'+
          ' <span class="pill">Priority '+p.rank+'</span>'+
          '<br><span class="small muted">'+(prereqs.length?'Prerequisites: '+esc(prereqs.join(", "))+' · ':"")+
          esc(p.leading_micro_topics.map(t=>t.label).join(", "))+'</span><br>'+
          '<span class="small">Start with '+refs(p.leading_micro_topics[0]?.question_ids??s.question_ids,3)+'</span></li>';
      }).join("")+'</ol>')+
    '<div class="grid two">'+panel("High-yield micro-topics","By occurrence in the reviewed pool",
      bars(data.study.high_yield_micro_topics.slice(0,8),r=>href("explorer",{topic:r.key,status:"reviewed"})))+
    panel("Reference material","",
      '<p><a href="#formulas">Review essential formulas and assumptions</a></p><p><a href="#patterns">Compare repeated question models</a></p><p><a href="#notes">Browse textbook chapters</a></p>')+'</div>';
}
function renderQuality() {
  const reviewed = data.questions.filter(eligible);
  return head("Data Quality", "Coverage and counting rules for the indexed examination papers.") +
    panel("Coverage by paper", "Each reference identifies one examination year and question number.",
      table(["Examination year","Indexed questions","Reviewed questions","Coverage"],data.years.map(y=>[
        '<a href="'+href("years",{year:y.year})+'">'+y.year+'</a>',y.indexed_count,
        y.reviewed_count+' / '+y.source_question_count,pill(y.complete?"Full paper":"Partial review",y.complete)
      ])) +
      '<p class="section-gap">'+reviewed.length+' of '+data.questions.length+' indexed questions have both a source-checked transcription and a reviewed classification. The compilation has no 2019 paper.</p>') +
    panel("Reading counts and percentages", "",
      '<p>Each eligible appearance contributes once to its primary chapter and micro-topic. A repeat in another paper contributes another appearance. Yearly shares divide by the reviewed count for that year. Pooled shares divide by all reviewed appearances.</p>' +
      '<p>Review order varies across papers. A dash in a partial-year heatmap means that the reviewed subset contains no observed appearance. Only a complete paper supports a full-paper percentage.</p>' +
      '<p>Formula counts follow the primary annotation for each reviewed question. Equivalent expressions can have different annotations. Repetition groups can overlap. Difficulty and prerequisites are editorial judgments. Topics tied at a Pareto cutoff contribute equally to coverage.</p>') +
    panel("Questions and answers", "",
      '<p>Transcription, topic classification and answer verification are separate checks. A question can count towards topic frequency while its answer is disputed. The PYQ Explorer records the publisher highlight, independent answer and official-source field separately. Question text and options appear only with documented redistribution clearance.</p>' +
      '<a href="#explorer">Inspect question references</a>');
}
const supportButton = "";
const contribute = '<a href="' + esc(contributionURL) + '">Contribute</a>';
document.querySelector("#community-links").innerHTML = contribute + (supportButton ? " " + supportButton : "");
const renderers={overview:renderOverview,chapters:renderChapters,topics:renderTopics,years:renderYears,
  pareto:renderPareto,formulas:renderFormulas,patterns:renderPatterns,explorer:renderExplorer,
  quality:renderQuality,roadmap:renderRoadmap};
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
sidebar.addEventListener("click", event=>{
  const link = event.target.closest('a[href^="#"]');
  if (link && link.hash === location.hash && sidebar.classList.contains("open")) {
    toggleMenu(false);
    main.focus();
  }
});
document.querySelector(".skip").onclick=event=>{event.preventDefault();main.focus();};
const themeButton=document.querySelector("#theme");
function theme(value){
  document.documentElement.dataset.theme=value;
  themeButton.textContent=value==="dark"?"☀":"☾";
  themeButton.setAttribute("aria-label",value==="dark"?"Switch to light theme":"Switch to dark theme");
}
theme(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");
themeButton.onclick=()=>{
  const value=document.documentElement.dataset.theme==="dark"?"light":"dark";
  theme(value);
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
  const [datasetResponse,handbookResponse]=await Promise.all([
    fetch(new URL("./dataset.json",import.meta.url)),
    fetch(new URL("./formula-handbook.json",import.meta.url)),
  ]);
  if(!datasetResponse.ok||!handbookResponse.ok)throw new Error("Site data request failed");
  [data,handbook]=await Promise.all([datasetResponse.json(),handbookResponse.json()]);
  chapters=Object.fromEntries(data.taxonomy.chapters.map(c=>[c.chapter_id,c.name]));
  topics=Object.fromEntries(data.taxonomy.chapters.flatMap(c=>c.topics.map(t=>[t.topic_id,{...t,chapter_id:c.chapter_id}])));
  rowsByID=Object.fromEntries(data.questions.map(r=>[r.question_id,r]));
  notesByChapter = new Map(data.notes.chapters.filter(c=>c.status==="complete")
    .flatMap(c=>(c.analytics_chapters ?? []).map(id=>[id,c])));
  renderers.notes = createNotes({main,data,esc,href,head,panel,table,refs,typeset,math});
  route();
} catch(error) {
  console.error(error);
  main.innerHTML=panel("Dataset unavailable","Serve the built site over HTTP and reload this page.","");
}
