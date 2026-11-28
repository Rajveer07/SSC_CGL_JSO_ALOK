const NS = "http://www.w3.org/2000/svg";
const colors = ["var(--bar)", "var(--positive)", "#b56c39", "#976dc2", "#568091"];
const number = value => Number(value.toPrecision(4)).toString();

function svgNode(parent, tag, attrs, label) {
  const node = document.createElementNS(NS, tag);
  for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
  if (label !== undefined) node.textContent = label;
  parent.append(node);
  return node;
}
function plot(svg, chart) {
  const x = value => 65 + 380 * (value - chart.x[0]) / (chart.x[1] - chart.x[0]);
  const y = value => 210 - 185 * (value - chart.y[0]) / (chart.y[1] - chart.y[0]);
  const axis = (x1,y1,x2,y2) => svgNode(svg,"line",{x1,y1,x2,y2,stroke:"currentColor"});
  axis(65,25,65,210);
  axis(65,210,445,210);
  const ticks = domain => Array.from({length:5}, (_, i) => {
    const value = domain[0] + i*(domain[1]-domain[0])/4;
    return [value,number(value)];
  });
  for (const [xv, label] of chart.x_ticks ?? ticks(chart.x)) {
    axis(x(xv),210,x(xv),214);
    svgNode(svg,"text",{x:x(xv),y:228,"text-anchor":"middle"},label);
  }
  for (const [yv, label] of ticks(chart.y)) {
    axis(61,y(yv),65,y(yv));
    svgNode(svg,"text",{x:57,y:y(yv)+4,"text-anchor":"end"},label);
  }
  svgNode(svg,"text",{x:255,y:250,"text-anchor":"middle"},chart.x_label);
  svgNode(svg,"text",{x:10,y:15},chart.y_label);
  chart.series.forEach(({kind, values, label}, i) => {
    const color = colors[i % colors.length];
    const group = svgNode(svg,"g",{fill:color,stroke:color});
    if (label) svgNode(group,"title",{},label);
    if (kind === "line") svgNode(group,"polyline",{points:values.map(([a,b]) => x(a)+","+y(b)).join(" "),
      fill:"none","stroke-width":2,"vector-effect":"non-scaling-stroke"});
    if (kind === "points") values.forEach(([a,b]) => svgNode(group,"circle",{cx:x(a),cy:y(b),r:3}));
    if (kind === "bars") values.forEach(([left,right,value]) => svgNode(group,"rect",
      {x:x(left),y:y(Math.max(value,0)),width:x(right)-x(left),height:Math.abs(y(value)-y(0)),"fill-opacity":0.65}));
    if (kind === "box") values.forEach(([min,q1,median,q3,max,level]) => {
      svgNode(group,"line",{x1:x(min),x2:x(max),y1:y(level),y2:y(level)});
      svgNode(group,"rect",{x:x(q1),y:y(level)-9,width:x(q3)-x(q1),height:18,fill:"var(--card)"});
      for (const v of [min,median,max]) svgNode(group,"line",{x1:x(v),x2:x(v),y1:y(level)-9,y2:y(level)+9});
    });
  });
}
function pie(svg, values) {
  const total = values.reduce((sum,[,value]) => sum + value,0);
  let angle = -Math.PI/2;
  const point = a => [113+87*Math.cos(a),125+87*Math.sin(a)].join(" ");
  values.forEach(([label,value],i) => {
    const slice = value/total;
    const end = angle + 2*Math.PI*slice;
    const fill = colors[i % colors.length];
    if (slice === 1) svgNode(svg,"circle",{cx:113,cy:125,r:87,fill});
    else if (slice > 0) svgNode(svg,"path",{d:`M 113 125 L ${point(angle)} A 87 87 0 ${slice > .5 ? 1 : 0} 1 ${point(end)} Z`,fill});
    angle = end;
    svgNode(svg,"rect",{x:215,y:20+i*20,width:12,height:12,fill});
    svgNode(svg,"text",{x:234,y:30+i*20},label + " · " + number(100*slice) + "%");
  });
}
function distribution(kind, a, b) {
  if (kind === "normal") {
    const sd = Math.sqrt(b);
    const density = x => Math.exp(-0.5*((x-a)/sd)**2)/(sd*Math.sqrt(2*Math.PI));
    const x = [-25,25];
    return {x,y:[0,0.85],x_label:"Value",y_label:"Density",series:[
      {kind:"line",values:Array.from({length:401},(_,i) => {
        const v = x[0] + i*(x[1]-x[0])/400;
        return [v,density(v)];
      })},
    ]};
  }
  const values = [];
  let choose = 1;
  for (let k = 0; k <= a; k++) {
    values.push([k-0.34,k+0.34,choose*b**k*(1-b)**(a-k)]);
    choose *= (a-k)/(k+1);
  }
  return {x:[-0.5,a+0.5],y:[0,1],x_label:"Successes",y_label:"Probability",series:[{kind:"bars",values}]};
}

function groupedFrequency(svg, chart, draw) {
  const {edges, frequencies, x_label, density_label} = chart;
  const bins = frequencies.map((frequency,i) => [edges[i],edges[i+1],frequency/(edges[i+1]-edges[i])]);
  const cumulative = [0];
  for (const count of frequencies) cumulative.push(cumulative.at(-1)+count);
  const total = cumulative.at(-1);
  const densityMax = Math.max(...bins.map(([, , density]) => density));
  const views = [
    ["Density histogram",density_label,densityMax,{kind:"bars",values:bins}],
    ["Density polygon",density_label,densityMax,{kind:"line",
      values:bins.map(([left,right,density]) => [(left+right)/2,density])}],
    ["Less-than ogive","Cumulative count",total,{kind:"line",
      values:edges.map((edge,i) => [edge,cumulative[i]])}],
    ["At-or-above ogive","Cumulative count",total,{kind:"line",
      values:edges.map((edge,i) => [edge,total-cumulative[i]])}],
  ];
  const control = document.createElement("label");
  control.className = "controls note-chart-controls note-chart-select";
  control.textContent = "Chart view";
  const select = document.createElement("select");
  for (const [title] of views) select.add(new Option(title));
  control.append(select);
  svg.before(control);
  const update = () => {
    const [title, y_label, top, series] = views[select.selectedIndex];
    const values = series.values.map(([a,b,c]) => c === undefined ?
      number(a) + ": " + number(b) : number(a) + " to " + number(b) + ": " + number(c));
    draw({x:[edges[0],edges.at(-1)], x_ticks:edges.map(edge => [edge,number(edge)]),
      y:[0,top],x_label,y_label,series:[series]},
    title + ". " + x_label + " on the horizontal axis and " + y_label.toLowerCase() + " on the vertical axis. " +
      values.join("; "));
  };
  select.addEventListener("change",update);
  update();
}

export function mountCharts(root) {
  for (const figure of root.querySelectorAll("[data-note-chart]")) {
    const {chart, description, caption} = JSON.parse(figure.dataset.noteChart);
    const svg = svgNode(figure,"svg",{viewBox:"0 0 470 260",class:"chart-svg",role:"img"});
    const draw = (data, label) => {
      svg.replaceChildren();
      svg.setAttribute("aria-label",label);
      if (data.kind === "pie") pie(svg,data.values);
      else plot(svg,data);
    };
    if (chart.kind === "grouped-frequency") {
      groupedFrequency(svg,chart,draw);
      continue;
    }
    if (chart.kind !== "normal" && chart.kind !== "binomial") {
      draw(chart,description || caption);
      continue;
    }
    const normal = chart.kind === "normal";
    const form = document.createElement("div");
    form.className = "controls note-chart-controls";
    form.innerHTML = normal ?
      '<label>Mean<input type="range" min="-10" max="10" step=".25" value="0"><output></output></label>' +
      '<label>Variance<input type="range" min=".25" max="9" step=".25" value="1"><output></output></label>' :
      '<label>Trials<input type="range" min="1" max="30" value="10"><output></output></label>' +
      '<label>Success probability<input type="range" min="0" max="1" step=".01" value=".5"><output></output></label>';
    svg.before(form);
    const update = () => {
      const parameters = [...form.querySelectorAll("input")].map(input => {
        input.nextElementSibling.value = input.value;
        return Number(input.value);
      });
      draw(distribution(chart.kind,...parameters),caption + (normal ? ", mean " : ", trials ") + parameters[0] +
        (normal ? ", variance " : ", success probability ") + parameters[1]);
    };
    form.addEventListener("input",update);
    update();
  }
}
