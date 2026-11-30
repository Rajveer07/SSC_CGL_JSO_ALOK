const NS = "http://www.w3.org/2000/svg";
const colors = ["var(--bar)", "var(--positive)", "#b56c39", "#976dc2", "#568091"];
const number = value => Number(value.toPrecision(4)).toString();
const coordinates = (x, y) => (Math.round(x * 100) / 100) + "," + (Math.round(y * 100) / 100);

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
  for (const [yv, label] of chart.y_ticks ?? ticks(chart.y)) {
    axis(61,y(yv),65,y(yv));
    svgNode(svg,"text",{x:57,y:y(yv)+4,"text-anchor":"end"},label);
  }
  svgNode(svg,"text",{x:255,y:250,"text-anchor":"middle"},chart.x_label);
  svgNode(svg,"text",{x:10,y:15},chart.y_label);
  chart.series.forEach(({kind, values, label, colorIndex, dash}, i) => {
    const color = colors[(colorIndex ?? i) % colors.length];
    const group = svgNode(svg,"g",{fill:color,stroke:color});
    if (label) svgNode(group,"title",{},label);
    if (kind === "area") svgNode(group,"polygon",{points:values.map(([a,b]) => coordinates(x(a),y(b))).join(" "),
      stroke:"none","fill-opacity":0.28});
    if (kind === "line") svgNode(group,"polyline",{points:values.map(([a,b]) => coordinates(x(a),y(b))).join(" "),
      fill:"none","stroke-dasharray":dash || "none","stroke-width":2,"vector-effect":"non-scaling-stroke"});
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
    if (chart.kind.startsWith("probability-") && chart.kind !== "probability-bayes") {
      probabilityDiagram(svg, chart.kind, description || caption);
      continue;
    }
    if (chart.kind === "grouped-frequency") {
      groupedFrequency(svg,chart,draw);
      continue;
    }
    if (Object.hasOwn(models, chart.kind)) {
      mountModel(figure, svg, models[chart.kind], draw, caption);
    } else {
      draw(chart, description || caption);
    }
  }
}
function probabilityDiagram(svg, kind, label) {
  svg.setAttribute("aria-label",label);
  const box = (x,y,w,h,value,fill) => {
    svgNode(svg,"rect",{x,y,width:w,height:h,rx:5,fill,stroke:"currentColor","stroke-opacity":0.45});
    svgNode(svg,"text",{x:x+w/2,y:y+h/2+5,"text-anchor":"middle"},value);
  };
  const branch = (x1,y1,x2,y2,value) => {
    svgNode(svg,"line",{x1,y1,x2,y2,stroke:"currentColor","stroke-width":1.4});
    svgNode(svg,"text",{x:(x1+x2)/2,y:(y1+y2)/2-5,"text-anchor":"middle"},value);
  };
  if (kind === "probability-sample-space") {
    svgNode(svg,"text",{x:235,y:26,"text-anchor":"middle"},"Two ordered fair coin tosses");
    [["HH",true],["HT",true],["TH",false],["TT",false]].forEach(([outcome,hit],i)=>
      box(35+i*105,65,88,85,outcome,hit?"var(--soft)":"var(--card)"));
    svgNode(svg,"text",{x:235,y:195,"text-anchor":"middle"},"First toss heads: {HH, HT} = 2 of 4 outcomes");
  } else if (kind === "probability-venn") {
    svgNode(svg,"rect",{x:20,y:20,width:430,height:210,fill:"var(--card)",stroke:"currentColor","stroke-opacity":0.4});
    svgNode(svg,"circle",{cx:193,cy:125,r:75,fill:"var(--soft)",stroke:"currentColor","fill-opacity":0.8});
    svgNode(svg,"circle",{cx:277,cy:125,r:75,fill:"var(--soft)",stroke:"currentColor","fill-opacity":0.6});
    [[145,125,"A only: 4"],[235,125,"Both: 2"],[325,125,"B only: 2"],[60,205,"Neither: 4"]].forEach(([x,y,value])=>
      svgNode(svg,"text",{x,y,"text-anchor":"middle"},value));
    svgNode(svg,"text",{x:165,y:55},"A");svgNode(svg,"text",{x:305,y:55},"B");
  } else if (kind === "probability-conditional") {
    svgNode(svg,"text",{x:235,y:30,"text-anchor":"middle"},"Condition on A: retain six of twelve outcomes");
    for(let i=0;i<12;i++) box(30+(i%6)*70,55+Math.floor(i/6)*65,55,48,
      i<6?(i<2?"A, B":"A"):"not A",i<2?"var(--soft)":"var(--card)");
    svgNode(svg,"text",{x:235,y:220,"text-anchor":"middle"},"Within A, two of six satisfy B: P(B | A) = 2/6");
  } else if (kind === "probability-tree" || kind === "probability-comparison") {
    const replacement = kind === "probability-comparison";
    svgNode(svg,"text",{x:235,y:20,"text-anchor":"middle"},replacement?"Second red: replacement versus no replacement":"Three red, two blue; no replacement");
    branch(35,125,170,65,"R: 3/5");branch(35,125,170,185,replacement?"R: 3/5":"B: 2/5");
    if(replacement){
      branch(170,65,360,65,"R: 3/5");branch(170,185,360,185,"R: 2/4");
      svgNode(svg,"text",{x:300,y:108,"text-anchor":"middle"},"With replacement: 9/25");
      svgNode(svg,"text",{x:300,y:228,"text-anchor":"middle"},"Without replacement: 3/10");
    }else{
      branch(170,65,350,45,"R: 2/4");branch(170,65,350,90,"B: 2/4");
      branch(170,185,350,160,"R: 3/4");branch(170,185,350,215,"B: 1/4");
      [[45,"RR: 3/10"],[90,"RB: 3/10"],[160,"BR: 3/10"],[215,"BB: 1/10"]].forEach(([y,value])=>
        svgNode(svg,"text",{x:355,y:y+5},value));
    }
  }
}
// A model returns ordinary graph coordinates, a legend and a numerical interpretation.
// Recompute from the controls on every change so the graphic and reading always agree.
function mountModel(figure, svg, model, draw, caption) {
  const form = document.createElement("div");
  form.className = "controls note-chart-controls";
  const controls = model.controls.map(([label, min, max, step, initial, unitLabels]) => {
    const wrapper = document.createElement("label");
    const input = document.createElement("input");
    const readout = document.createElement("span");
    input.type = "range";
    input.min = min;
    input.max = max;
    input.step = step;
    input.value = initial;
    input.setAttribute("aria-label", label);
    wrapper.append(readout, input);
    form.append(wrapper);
    return {label, input, readout, unitLabels};
  });
  const legend = document.createElement("div");
  const reading = document.createElement("p");
  reading.setAttribute("aria-live", "polite");
  reading.setAttribute("aria-atomic", "true");
  legend.className = "small";
  reading.className = "small";
  svg.before(form);
  figure.append(legend, reading);
  function update() {
    const params = controls.map(({label, input, readout, unitLabels}) => {
      const valueText = unitLabels?.[input.value] ?? input.value;
      readout.textContent = label + " · " + valueText;
      input.setAttribute("aria-valuetext",valueText);
      return Number(input.value);
    });
    const graph = model.graph(...params);
    const labels = [];
    legend.replaceChildren();
    for (const [index, item] of graph.series.entries()) {
      if (!item.label || labels.includes(item.label)) continue;
      labels.push(item.label);
      const entry = document.createElement("span");
      entry.style.cssText = "display:inline-flex;align-items:center;gap:.4em;margin-inline-end:1em";
      const key = document.createElement("span");
      key.style.width = "1.4em";
      key.style.borderTop = (item.kind === "area" || item.kind === "bars" ? "7px" : "3px") +
        (item.dash ? " dashed " : " solid ") + colors[(item.colorIndex ?? index) % colors.length];
      entry.append(key, item.label);
      legend.append(entry);
    }
    reading.textContent = graph.reading;
    draw(graph, caption + ". " + graph.reading);
  }
  form.addEventListener("input", update);
  update();
}

const seq = (count, fn) => Array.from({length: count}, (_, i) => fn(i));
const sum = values => values.reduce((total, value) => total + value, 0);
const average = values => sum(values) / values.length;
const pair = values => values.map((value, i) => [i + 1, value]);
const norm = (x, mean = 0, sd = 1) =>
  Math.exp(-0.5 * ((x - mean) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
function curve(lo, hi, evaluate, count = 240) {
  return seq(count + 1, i => {
    const x = lo + (hi - lo) * i / count;
    return [x, evaluate(x)];
  });
}
const line = (values, label, colorIndex = 0, dash) => ({kind:"line", values, label, colorIndex, dash});
const points = (values, label, colorIndex = 0) => ({kind:"points", values, label, colorIndex});
const bars = (values, label) => ({kind:"bars", values, label});
const box = (values, label, colorIndex) => ({kind:"box", values, label, colorIndex});
const shaded = (lo, hi, fn, label, colorIndex) => ({kind:"area", label, colorIndex,
  values:[[lo,0], ...curve(lo, hi, fn), [hi,0]]});
const ticksAt = values => values.map(value => [value, number(value)]);
function massGraph(probabilities, label, reading) {
  const last = probabilities.length - 1;
  const stride = Math.max(1, Math.ceil(last / 6));
  const ticks = seq(Math.floor(last / stride) + 1, i => i * stride);
  return {
    x:[-0.5, last + 0.5], y:[0, Math.max(...probabilities) * 1.1], x_ticks:ticksAt(ticks),
    x_label:label, y_label:"Probability mass",
    series:[bars(probabilities.map((p, k) => [k - 0.34, k + 0.34, p]))], reading,
  };
}

function centreGraph(high) {
  const data = [2, 2, 3, 4, 5, 7, high];
  const mean = average(data);
  const counts = [...new Set(data)].map(v => [v - 0.27, v + 0.27, data.filter(x => x === v).length]);
  return {
    x:[0, Math.max(12, high + 1)], y:[0, 2.5], x_label:"Observation", y_label:"Frequency",
    y_ticks:ticksAt([0,1,2]), series:[
      bars(counts, "Counts"),
      line([[mean,0],[mean,2.35]], "Mean", 1),
      line([[4,0],[4,2.35]], "Median", 2, "6 3"),
      line([[2,0],[2,2.35]], "Mode", 3, "2 3"),
    ],
    reading:"Observations " + data.join(", ") + ". The mean is " + number(mean) +
      ". The fourth observation stays at 4, and 2 occurs twice.",
  };
}

function spreadGraph(scale) {
  // For seven sorted observations, use medians of the lower and upper three.
  const five = (factor, level) => [-3,-2,0,2,3].map(d => 10 + d * factor).concat(level);
  return {
    x:[0,20], y:[0,3], x_label:"Observation", y_label:"Sample",
    y_ticks:[[1,"A"],[2,"B"]], series:[box([five(1,1)], "A · reference", 0), box([five(scale,2)], "B · rescaled", 1)],
    reading:"A contains 7 through 13. B multiplies each deviation from 10 by " + scale +
      ". Both medians are 10. In B the range is " + number(6 * scale) + ", IQR is " + number(4 * scale) +
      ", and population SD is " + number(2 * scale) +
      ". Quartiles exclude the sample median. Whiskers reach the smallest and largest observations.",
  };
}

function factorial(n) {
  let value = 1;
  for (let k = 2; k <= n; k++) value *= k;
  return value;
}
function skewGraph(a) {
  const b = 12 - a;
  const weight = factorial(11) / (factorial(a - 1) * factorial(b - 1));
  const density = x => weight * x ** (a - 1) * (1 - x) ** (b - 1);
  const skew = 2 * (b - a) * Math.sqrt(13) / (14 * Math.sqrt(a * b));
  return {
    x:[0,1], y:[0,4.5], x_label:"Value", y_label:"Probability density",
    series:[line(curve(0,1,density), "Beta density")],
    reading:"Beta shape parameters are " + a + " and " + b + ". The mean is " + number(a / 12) +
      " and moment skewness is " + number(skew) + ". " +
      (skew === 0 ? "The curve is symmetric." :
        "The longer tail points " + (skew > 0 ? "right." : "left.")),
  };
}
function kurtosisGraph(ratio) {
  const variance = 0.9 + 0.1 * ratio ** 2;
  const narrow = 1 / Math.sqrt(variance);
  const broad = narrow * ratio;
  const mixture = x => 0.9 * norm(x,0,narrow) + 0.1 * norm(x,0,broad);
  const kurtosis = 3 * (0.9 + 0.1 * ratio ** 4) / variance ** 2;
  return {
    x:[-5,5], y:[0,0.7], x_label:"Standardised value", y_label:"Probability density",
    series:[line(curve(-5,5,mixture), "Normal mixture"),
      line(curve(-5,5,x => norm(x)), "Standard normal", 1, "6 3")],
    reading:"Both distributions have mean 0 and variance 1. The mixture draws 90% from the narrower component " +
      "and 10% from the second component. Its kurtosis is " + number(kurtosis) + " and its excess kurtosis is " +
      number(kurtosis - 3) + ". The standard normal has excess kurtosis 0.",
  };
}
function regressionGraph(endpoint) {
  const observations = [[1,2],[2,2],[3,4],[4,3],[5,5],[6,endpoint]];
  const mx = average(observations.map(([x]) => x));
  const my = average(observations.map(([,y]) => y));
  const sxx = sum(observations.map(([x]) => (x-mx)**2));
  const syy = sum(observations.map(([,y]) => (y-my)**2));
  const sxy = sum(observations.map(([x,y]) => (x-mx)*(y-my)));
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  return {
    x:[0,7], y:[-3,12], x_label:"Predictor x", y_label:"Response y", x_ticks:ticksAt([1,2,3,4,5,6]),
    series:[line([1,6].map(x => [x, intercept+slope*x]),"Least-squares fit"),
      points(observations,"Observations",1), points([[mx,my]],"Centroid",2)],
    reading:"The final point is (6, " + endpoint + "). The fitted slope is " + number(slope) +
      ", the intercept is " + number(intercept) + ", and Pearson’s r is " + number(sxy / Math.sqrt(sxx * syy)) +
      ". The line passes through the centroid (" + number(mx) + ", " + number(my) + ").",
  };
}

function binomialGraph(n,p) {
  let choose = 1;
  const mass = seq(n + 1,k => {
    const probability = choose * p ** k * (1-p) ** (n-k);
    choose *= (n-k)/(k+1);
    return probability;
  });
  return massGraph(mass,"Successes", "For " + n + " independent trials with success probability " + p +
    ", the mean is " + number(n*p) + " and the variance is " + number(n*p*(1-p)) + ".");
}
function poissonGraph(rate) {
  const last = Math.ceil(rate + 5 * Math.sqrt(rate));
  let mass = Math.exp(-rate);
  const probabilities = seq(last + 1, k => {
    if (k) mass *= rate / k;
    return mass;
  });
  return massGraph(probabilities,"Events in one interval","Mean and variance both equal " + rate +
    ". The probability of zero events is " + number(probabilities[0]) + ". Counts above " + last +
    " have total probability " + number(Math.max(0,1 - sum(probabilities))) + ".");
}
function normalGraph(mean,variance) {
  const sd = Math.sqrt(variance);
  return {
    x:[-22,22], y:[0,0.85], x_label:"Value", y_label:"Probability density",
    series:[line(curve(-22,22,x => norm(x,mean,sd),440))],
    reading:"The density is centred at " + mean + " with standard deviation " + number(sd) +
      ". Its maximum density is " + number(norm(mean,mean,sd)) + ".",
  };
}
function samplingGraph(n) {
  const se = 3 / Math.sqrt(n);
  return {
    x:[-10,10], y:[0,0.85], x_label:"Value", y_label:"Probability density",
    series:[line(curve(-10,10,x => norm(x,0,3)),"Individual observation"),
      line(curve(-10,10,x => norm(x,0,se)), "Sample mean", 1, "6 3")],
    reading:"With " + n + " independent draws from a normal population of SD 3, the sample mean has mean 0 " +
      "and standard error " + number(se) + ".",
  };
}
function confidenceGraph(n,levelIndex) {
  // Fixed example means show nesting at different confidence levels and widths at different n.
  const critical = [1.64485362695147, 1.95996398454005, 2.57582930354890][levelIndex];
  const level = [90,95,99][levelIndex];
  const means = [-1.1,-0.35,0.1,0.65,1.15];
  const margin = critical * 2 / Math.sqrt(n);
  const series = [line([[0,0.5],[0,5.5]],"Population mean",1,"5 3")];
  means.forEach((mean, i) => {
    series.push(line([[mean-margin,i+1],[mean+margin,i+1]],"Confidence interval",0));
  });
  series.push(points(means.map((mean,i) => [mean,i+1]), "Sample mean", 2));
  return {
    x:[-5,5], y:[0.5,5.5], y_ticks:ticksAt([1,2,3,4,5]), x_label:"Population mean scale", y_label:"Illustrative sample",
    series, reading:"These five fixed example means use known population SD 2 and sample size " + n +
      ". Each two-sided " + level + "% interval extends " + number(margin) + " on either side of its mean. " +
      means.filter(mean => Math.abs(mean) <= margin).length +
      " of these five intervals include 0. The confidence level describes coverage over repeated random sampling.",
  };
}
function normalCDF(z) {
  // Simpson quadrature on the standard-normal density; all inputs within ±4.
  const h = z/80;
  let integral = norm(0) + norm(z);
  for (let i=1; i<80; i++) integral += (i%2 ? 4 : 2) * norm(i*h);
  return 0.5 + h*integral/3;
}
function testingGraph(delta) {
  const c = 1.64485362695147;
  const nullDensity = x => norm(x);
  const altDensity = x => norm(x,delta);
  const beta = normalCDF(c - delta);
  return {
    x:[-4,8], y:[0,0.45], x_label:"Standardised test statistic", y_label:"Probability density",
    series:[shaded(c,8,nullDensity,"Type I area",0),shaded(-4,c,altDensity,"Type II area",1),
      line(curve(-4,8,nullDensity),"Null density",0),line(curve(-4,8,altDensity),"Alternative density",1,"6 3"),
      line([[c,0],[c,0.43]],"Critical value",2,"2 3")],
    reading:"Reject H₀ above 1.645. The null distribution is standard normal, giving α = 0.05. " +
      "At alternative mean " + delta + " with unit variance, β = " + number(beta) +
      " and power = " + number(1-beta) + ". Shading shows each error area within the displayed range.",
  };
}

// Here every gamma argument is positive and is either an integer or a half-integer.
function gammaHalf(z) {
  let product = 1;
  while (z > 1) { z -= 1; product *= z; }
  return product * (z === 0.5 ? Math.sqrt(Math.PI) : 1);
}
function chiGraph(df) {
  const shape = df/2;
  const density = x => x ** (shape-1) * Math.exp(-x/2) / (2**shape * gammaHalf(shape));
  return {
    x:[0,42], y:[0,0.52], x_label:"Chi-square value", y_label:"Probability density",
    series:[line(curve(0,42,density))],
    reading:"The sum of squares of " + df + " independent standard normal variables has mean " + df +
      ", variance " + 2*df + " and mode " + Math.max(0,df-2) + ".",
  };
}
function studentGraph(df) {
  const factor = gammaHalf((df+1)/2)/(Math.sqrt(df*Math.PI)*gammaHalf(df/2));
  const density = x => factor * (1 + x*x/df)**(-(df+1)/2);
  return {
    x:[-5,5], y:[0,0.43], x_label:"Standardised value", y_label:"Probability density",
    series:[line(curve(-5,5,density),"Student’s t"), line(curve(-5,5,x => norm(x)),"Standard normal",1,"6 3")],
    reading:"At " + df + (df === 1 ? " degree" : " degrees") + " of freedom the t density is symmetric. " +
      (df === 1 ? "Its mean and variance are undefined." : df === 2 ?
        "Its mean is 0 and its variance is infinite." : "Its mean is 0 and its variance is " + number(df/(df-2)) + "."),
  };
}
function fisherGraph(num,den) {
  const a = num/2;
  const b = den/2;
  const beta = gammaHalf(a)*gammaHalf(b)/gammaHalf(a+b);
  const density = x => (num/den)**a * x**(a-1) / (beta * (1+num*x/den)**(a+b));
  const mode = (num-2)/num * den/(den+2);
  return {
    x:[0,6], y:[0,1.1*density(mode)], x_label:"Variance ratio", y_label:"Probability density",
    series:[line(curve(0,6,density))],
    reading:"For independent chi-square variables divided by their respective degrees of freedom (" + num +
      " and " + den + "), the ratio has mean " + number(den/(den-2)) + " and mode " + number(mode) + ".",
  };
}
function anovaGraph(gap) {
  const means = [10-gap,10,10+gap];
  const series = [line([[0.5,10],[3.5,10]],"Grand mean",1,"6 3")];
  const observations = [];
  means.forEach((mean,i) => {
    series.push(line([[i+0.75,mean],[i+1.25,mean]],"Group mean",2));
    for (const residual of [-1,0,1]) observations.push([i+1, mean+residual]);
  });
  series.push(points(observations,"Observations",0));
  return {
    x:[0.5,3.5], y:[4,16], x_ticks:[[1,"A"],[2,"B"],[3,"C"]], x_label:"Group", y_label:"Observation", series,
    reading:"Each group has three observations one unit apart. Grand mean = 10. Between-group SS = " +
      number(6*gap*gap) + " (2 df), within-group SS = 6 (6 df), total SS = " + number(6*gap*gap+6) +
      ". F = " + number(3*gap*gap) + ".",
  };
}

const seasonalPattern = [-2,1,3,-2];
const disturbances = [0,1,-0.5,0.5,-1,0,0.5,-0.5,1,-0.5,0,-1,0.5,1,-0.5,0];
const trend = seq(16, i => 20 + 0.5 * i);
const season = amplitude => seq(16,i => amplitude * seasonalPattern[i%4]);
const seriesAt = amplitude => season(amplitude).map((s,i) => trend[i]+s+disturbances[i]);
function componentsGraph(amplitude) {
  return {
    x:[1,16], y:[-8,44], x_ticks:ticksAt([1,4,8,12,16]), x_label:"Quarter", y_label:"Series units",
    series:[line(pair(seriesAt(amplitude)), "Observed"),
      line(pair(trend),"Trend",1,"6 3"),line(pair(season(amplitude)),"Seasonal",2,"3 3"),
      line(pair(disturbances),"Irregular",3,"8 3 2 3")],
    reading:"In quarter 3, trend 21 plus seasonal " + number(3*amplitude) + " and irregular −0.5 gives " +
      number(20.5+3*amplitude) + ". Each four-quarter seasonal cycle sums to zero.",
  };
}
function movingGraph(k) {
  const raw = seriesAt(2);
  const rolling = seq(raw.length-k+1,i => average(raw.slice(i,i+k)));
  const smooth = k%2 ?
    rolling.map((v,i) => [i+(k+1)/2,v]) :
    seq(rolling.length-1,i => [i+1+k/2,(rolling[i]+rolling[i+1])/2]);
  return {
    x:[1,16], y:[12,36], x_ticks:ticksAt([1,4,8,12,16]), x_label:"Quarter", y_label:"Series units",
    series:[line(pair(raw),"Observed"),line(smooth,"Centred moving average",1,"6 3")],
    reading:"The " + k + "-term average " + (k%2 ? "is centred on its middle quarter." :
      "is centred by averaging pairs of adjacent moving averages.") + " Its first plotted value is " +
      number(smooth[0][1]) + " in quarter " + smooth[0][0] + ". End quarters lack a full centred window.",
  };
}
function indicesGraph(quantity) {
  const laspeyres = 100*(15*6 + 16*4)/(10*6 + 20*4);
  const paasche = 100*(15*quantity + 16*5)/(10*quantity + 20*5);
  const fisher = Math.sqrt(laspeyres*paasche);
  return {
    x:[0.5,3.5], y:[0,150], x_ticks:[[1,"Laspeyres"],[2,"Paasche"],[3,"Fisher"]],
    x_label:"Price index method", y_label:"Index (base = 100)",
    series:[bars([laspeyres,paasche,fisher].map((value,i) => [i+0.7,i+1.3,value])),
      line([[0.5,100],[3.5,100]],"Base period",1,"6 3")],
    reading:"A and B cost 10 and 20 in the base period, then 15 and 16 in the current period. " +
      "Basket quantities change from (6, 4) to (" + quantity + ", 5). Laspeyres = " + number(laspeyres) +
      ", Paasche = " + number(paasche) + ", and Fisher = " + number(fisher) + ".",
  };
}

function correlationLabGraph(slope, scatter) {
  const xs = [-2,-1,0,1,2];
  const noise = [1,-1,0,-1,1];
  const ys = xs.map((x,i) => slope*x + scatter*noise[i]);
  const meanY = average(ys);
  const sxx = 10;
  const sxy = xs.reduce((total,x,i) => total+x*(ys[i]-meanY),0);
  const syy = ys.reduce((total,y) => total+(y-meanY)**2,0);
  const r = syy ? sxy/Math.sqrt(sxx*syy) : null;
  const fitSlope = sxy/sxx;
  return {
    x:[-2.5,2.5], y:[-8,8], x_label:"Illustrative X", y_label:"Illustrative Y",
    series:[points(xs.map((x,i)=>[x,ys[i]]),"Paired observations"),
      line([[-2,meanY-2*fitSlope],[2,meanY+2*fitSlope]],"Least-squares line",1)],
    reading:"Five illustrative pairs. Pearson r = " + (r === null ? "undefined (constant Y)" : number(r)) +
      "; fitted Y-on-X slope = " + number(fitSlope) + ". A zero value of r can coexist with a curved pattern.",
  };
}
function regressionLabGraph(lastY) {
  const xs = [1,2,3,4,5], ys = [2,3,5,6,lastY];
  const meanX = 3, meanY = average(ys);
  const sxx = 10, sxy = xs.reduce((total,x,i)=>total+(x-meanX)*(ys[i]-meanY),0);
  const b = sxy/sxx, a = meanY-b*meanX;
  const residuals = xs.map((x,i)=>ys[i]-(a+b*x));
  const sse = sum(residuals.map(e=>e*e));
  return {
    x:[0.5,5.5], y:[0,12], x_label:"Illustrative X", y_label:"Illustrative Y",
    series:[points(xs.map((x,i)=>[x,ys[i]]),"Observations"),
      line([[1,a+b],[5,a+5*b]],"Least-squares fit",1),
      ...xs.map((x,i)=>line([[x,a+b*x],[x,ys[i]]],"Vertical residual",2,"4 3"))],
    reading:"Five illustrative pairs. Fitted line: Y = " + number(a) + " + " + number(b) + "X; residual sum of squares = " + number(sse) +
      ". Dashed vertical segments show observed minus fitted response.",
  };
}
export {correlationLabGraph, regressionLabGraph};
function bayesLabGraph(prevalence,sensitivity,falsePositive) {
  const prior=prevalence/100, trueMass=prior*sensitivity/100;
  const falseMass=(1-prior)*falsePositive/100;
  const positive=trueMass+falseMass;
  const top=Math.max(10,Math.ceil(Math.max(1000*trueMass,1000*falseMass)*1.2/10)*10);
  return {
    x:[0.5,2.5],y:[0,top],x_ticks:[[1,"True +"],[2,"False +"]],
    x_label:"Positive-result sources",y_label:"Expected count per 1000",
    series:[{kind:"bars",values:[[0.8,1.2,1000*trueMass],[1.8,2.2,1000*falseMass]],label:"Expected count per 1000"}],
    reading:"In an illustrative population of 1000, expected true positives = " + number(1000*trueMass) +
      ", false positives = " + number(1000*falseMass) + ". Among positive results, condition probability = " +
      (positive?number(100*trueMass/positive)+"%":"undefined because no positives occur") + ".",
  };
}
export {bayesLabGraph};

function rvPmfGraph(p) {
  const masses=[(1-p)**2,2*p*(1-p),p*p];
  return {x:[-.5,2.5],y:[0,1],x_ticks:ticksAt([0,1,2]),
    x_label:"Number of heads",y_label:"Probability mass",
    series:[bars(masses.map((v,i)=>[i-.28,i+.28,v]),"PMF")],
    reading:"Illustrative independent tosses with head probability "+number(p)+
      ". Masses for 0, 1, 2 heads: "+masses.map(number).join(", ")+
      "; total 1."};
}
function rvDensityAreaGraph(a,b) {
  const lo=Math.min(a,b),hi=Math.max(a,b);
  return {x:[0,1],y:[0,2],x_label:"x",y_label:"Density",
    series:[shaded(lo,hi,x=>2*x,"Probability area",1),
      line(curve(0,1,x=>2*x),"f(x) = 2x",0)],
    reading:"Illustrative density f(x)=2x on [0,1]. Shaded interval "+
      number(lo)+" to "+number(hi)+" has exact probability "+
      number(hi*hi-lo*lo)+"; density height is not point probability."};
}
function rvCdfGraph(x) {
  return {x:[0,1],y:[0,2],x_label:"x",y_label:"Value",
    series:[line(curve(0,1,u=>2*u),"Density f(x)=2x",0),
      line(curve(0,1,u=>u*u),"CDF F(x)=x²",1),
      points([[x,x*x]],"Accumulated probability",2)],
    reading:"At x="+number(x)+", the density height is "+number(2*x)+
      " and accumulated area F(x) is "+number(x*x)+
      ". The slope of F at this x is f(x)."};
}
function rvBalanceGraph(tail) {
  const masses=[tail/2,1-tail,tail/2];
  return {x:[0,6],y:[0,1],x_ticks:ticksAt([1,3,5]),
    x_label:"Value x",y_label:"Probability mass",
    series:[bars([1,3,5].map((x,i)=>[x-.23,x+.23,masses[i]]),"PMF"),
      line([[3,0],[3,1]],"Mean = 3",1,"4 3")],
    reading:"Illustrative masses at 1, 3, 5 are "+masses.map(number).join(", ")+
      ". Mean 3; variance "+number(4*tail)+
      ". More tail mass increases spread without moving the balance point."};
}
function rvTransformGraph(b) {
  const mass=new Map();
  [0,1,2].forEach((x,i)=>{const y=1+b*x;mass.set(y,(mass.get(y)||0)+[.2,.5,.3][i]);});
  const values=[...mass.entries()].sort((a,c)=>a[0]-c[0]);
  return {x:[-4,6],y:[0,1],x_label:"Transformed value y = 1 + bx",
    y_label:"Probability mass",series:[bars(values.map(([y,p])=>[y-.18,y+.18,p]),"Transformed PMF")],
    reading:"Illustrative X masses 0.2, 0.5, 0.3 at 0, 1, 2. With b="+b+
      ", E[Y]="+number(1+1.1*b)+" and Var(Y)="+number(.49*b*b)+
      ". Equal mapped values have combined mass."};
}
function rvJointGraph(d) {
  const mass=[.15+d,.35-d,.15-d,.35+d];
  return {x:[-.5,3.5],y:[0,.55],x_ticks:[[0,"0,0"],[1,"0,1"],[2,"1,0"],[3,"1,1"]],
    x_label:"Joint cell (X,Y)",y_label:"Joint probability",
    series:[bars(mass.map((p,i)=>[i-.29,i+.29,p]),"Joint PMF")],
    reading:"Illustrative marginals P(X=1)=0.5 and P(Y=1)=0.7 remain fixed. Cell masses: "+
      mass.map(number).join(", ")+". Cov(X,Y)="+number(d)+
      (Math.abs(d)<1e-9?"; X and Y are independent.":"; X and Y are dependent.")};
}

// Chapter 6C model charts use probability mass or integrated density, never arbitrary heights.
function chooseCount(n,k) {
  if (k<0 || k>n || !Number.isInteger(k)) return 0;
  k=Math.min(k,n-k);
  let out=1;
  for(let i=1;i<=k;i++)out*= (n-k+i)/i;
  return out;
}
function binomialMasses(n,p) {
  if(p===0)return [1,...seq(n,()=>0)];
  if(p===1)return [...seq(n,()=>0),1];
  let v=(1-p)**n;
  return seq(n+1,k=>{if(k)v*=((n-k+1)/k)*p/(1-p);return v;});
}
function poissonMasses(rate,last) {
  let v=Math.exp(-rate);
  return seq(last+1,k=>{if(k)v*=rate/k;return v;});
}
function normalArea(z) {
  if(z<=-8)return 0;
  if(z>=8)return 1;
  return Math.max(0,Math.min(1,normalCDF(z)));
}
function distTypeGraph(type) {
  if(type===0)return {x:[-.5,2.5],y:[0,.6],x_ticks:ticksAt([0,1,2]),
    x_label:"Discrete value",y_label:"Probability mass",
    series:[bars([.25,.5,.25].map((v,i)=>[i-.28,i+.28,v]),"PMF")],
    reading:"Illustrative discrete law: masses 0.25, 0.50, 0.25 at 0, 1, 2; they sum to 1."};
  const density=x=>Math.max(0,1-Math.abs(x-1));
  return {x:[0,2],y:[0,1.1],x_label:"Continuous value",y_label:"Probability density",
    series:[line(curve(0,2,density),"Triangular PDF")],
    reading:"Illustrative continuous triangular density: area 1 on [0,2]; each individual point has probability 0."};
}
function distBinomialShapeGraph(p) {
  const n=12,m=binomialMasses(n,p),mode=(n+1)*p;
  const modes=Number.isInteger(mode)?[mode-1,mode]:[Math.floor(mode)];
  const skew=(1-2*p)/Math.sqrt(n*p*(1-p));
  return {x:[-.5,n+.5],y:[0,Math.max(...m)*1.12],x_ticks:ticksAt([0,3,6,9,12]),
    x_label:"Successes in 12 trials",y_label:"Probability mass",
    series:[bars(m.map((v,k)=>[k-.34,k+.34,v]),"Binomial PMF")],
    reading:"Illustrative Bin(12,"+number(p)+"): mean "+number(n*p)+
      ", skewness "+number(skew)+", mode"+(modes.length>1?"s ":" ")+modes.join(" and ")+
      ". Masses sum to "+number(sum(m))+"."};
}
function distHypergeomGraph(n) {
  const N=20,K=6,p=K/N,exact=seq(n+1,k=>chooseCount(K,k)*chooseCount(N-K,n-k)/chooseCount(N,n));
  const approx=binomialMasses(n,p);
  const top=Math.max(...exact,...approx)*1.16;
  const stride=Math.max(1,Math.ceil(n/5));
  return {x:[-.5,n+.5],y:[0,top],x_ticks:ticksAt(seq(Math.floor(n/stride)+1,i=>i*stride)),
    x_label:"Marked objects in sample",y_label:"Probability mass",
    series:[bars(exact.map((v,k)=>[k-.31,k-.03,v]),"Exact hypergeometric"),
      bars(approx.map((v,k)=>[k+.03,k+.31,v]),"Binomial approximation")],
    reading:"Illustrative finite box: 6 marked of 20, sample "+n+
      " without replacement. Exact mean "+number(n*p)+
      ", exact variance "+number(n*p*(1-p)*(N-n)/(N-1))+
      "; binomial variance "+number(n*p*(1-p))+"."};
}
function distBinomialPoissonGraph(n,lambda) {
  const p=lambda/n,last=Math.min(n,Math.ceil(lambda+5*Math.sqrt(lambda)));
  const exact=binomialMasses(n,p).slice(0,last+1),approx=poissonMasses(lambda,last);
  const top=Math.max(...exact,...approx)*1.16;
  const stride=Math.max(1,Math.ceil(last/6));
  return {x:[-.5,last+.5],y:[0,top],x_ticks:ticksAt(seq(Math.floor(last/stride)+1,i=>i*stride)),
    x_label:"Event count k",y_label:"Probability mass",
    series:[bars(exact.map((v,k)=>[k-.31,k-.03,v]),"Exact binomial"),
      bars(approx.map((v,k)=>[k+.03,k+.31,v]),"Poisson approximation")],
    reading:"Illustrative n="+n+", p="+number(p)+", matched mean λ="+lambda+
      ". P(X=0) exact "+number(exact[0])+" versus Poisson "+number(approx[0])+
      ". Displayed count tail is truncated; each model is normalized on its full support."};
}
function distNormalSDGraph(mean,sd) {
  const lo=mean-4*sd,hi=mean+4*sd;
  return {x:[lo,hi],y:[0,norm(mean,mean,sd)*1.12],
    x_label:"Measurement",y_label:"Probability density",
    series:[line(curve(lo,hi,x=>norm(x,mean,sd),320),"Normal density"),
      line([[mean,0],[mean,norm(mean,mean,sd)]],"Mean",1,"4 3")],
    reading:"Illustrative N("+number(mean)+","+number(sd*sd)+"): mean "+number(mean)+
      ", SD "+number(sd)+", peak height "+number(norm(mean,mean,sd))+
      ". The full density integrates to 1; tails beyond the display are omitted."};
}
function distStandardNormalRegionGraph(a,b) {
  const lo=Math.min(a,b),hi=Math.max(a,b);
  return {x:[-4,4],y:[0,.44],x_label:"Standard normal z",y_label:"Probability density",
    series:[shaded(lo,hi,x=>norm(x),"Selected probability",1),
      line(curve(-4,4,x=>norm(x)),"Standard normal density")],
    reading:"Illustrative standard normal interval "+number(lo)+" to "+number(hi)+
      ": exact CDF area "+number(normalArea(hi)-normalArea(lo))+
      ". Endpoint order is normalized; point endpoints have zero mass."};
}
function distNormalBinomialGraph(n,p) {
  const mean=n*p,sd=Math.sqrt(n*p*(1-p)),exact=binomialMasses(n,p);
  const approx=seq(n+1,k=>normalArea((k+.5-mean)/sd)-normalArea((k-.5-mean)/sd));
  const top=Math.max(...exact,...approx)*1.16,step=Math.max(1,Math.ceil(n/5));
  const k=Math.floor(mean);
  return {x:[-.5,n+.5],y:[0,top],x_ticks:ticksAt(seq(Math.floor(n/step)+1,i=>i*step)),
    x_label:"Success count k",y_label:"Probability per integer",
    series:[bars(exact.map((v,i)=>[i-.31,i-.03,v]),"Exact binomial mass"),
      bars(approx.map((v,i)=>[i+.03,i+.31,v]),"Normal unit-bin area")],
    reading:"Illustrative Bin("+n+","+number(p)+"): np="+number(mean)+
      ", nq="+number(n*(1-p))+". For X≤"+k+", exact cumulative probability "+
      number(sum(exact.slice(0,k+1)))+"; continuity-corrected normal area "+
      number(normalArea((k+.5-mean)/sd))+"."};
}
function distNormalPoissonGraph(lambda) {
  const last=Math.ceil(lambda+4*Math.sqrt(lambda)),sd=Math.sqrt(lambda);
  const exact=poissonMasses(lambda,last);
  const approx=seq(last+1,k=>normalArea((k+.5-lambda)/sd)-normalArea((k-.5-lambda)/sd));
  const top=Math.max(...exact,...approx)*1.16,step=Math.max(1,Math.ceil(last/5)),k=Math.floor(lambda);
  return {x:[-.5,last+.5],y:[0,top],x_ticks:ticksAt(seq(Math.floor(last/step)+1,i=>i*step)),
    x_label:"Event count k",y_label:"Probability per integer",
    series:[bars(exact.map((v,i)=>[i-.31,i-.03,v]),"Exact Poisson mass"),
      bars(approx.map((v,i)=>[i+.03,i+.31,v]),"Normal unit-bin area")],
    reading:"Illustrative Pois("+lambda+"): for X≤"+k+
      ", exact cumulative probability "+number(sum(exact.slice(0,k+1)))+
      "; continuity-corrected normal area "+number(normalArea((k+.5-lambda)/sd))+
      ". Displayed upper tail is truncated."};
}
function distUniformGraph(a,width,first,second) {
  const b=a+width,lo=a+width*Math.min(first,second),hi=a+width*Math.max(first,second);
  const density=1/width;
  return {x:[a-1,b+1],y:[0,density*1.2],x_label:"Value x",y_label:"Probability density",
    series:[shaded(lo,hi,()=>density,"Selected probability",1),
      line([[a,0],[a,density],[b,density],[b,0]],"Uniform density")],
    reading:"Illustrative U("+number(a)+","+number(b)+"): density "+number(density)+
      ", selected interval "+number(lo)+" to "+number(hi)+
      ", exact probability "+number((hi-lo)/width)+"."};
}
function distExponentialGraph(rate,elapsed) {
  const hi=Math.max(elapsed+10/rate,6/rate);
  const density=x=>rate*Math.exp(-rate*x);
  return {x:[0,hi],y:[0,rate*1.12],x_label:"Waiting time",y_label:"Probability density",
    series:[shaded(elapsed,hi,density,"Visible survival tail",1),
      line(curve(0,hi,density),"Exponential density")],
    reading:"Illustrative Exp("+number(rate)+"): exact P(T>"+number(elapsed)+")="+
      number(Math.exp(-rate*elapsed))+
      ". The shaded visible tail ends at the plot boundary; omitted area is below "+
      number(Math.exp(-rate*hi))+"."};
}
function distGeometricGraph(p) {
  const q=1-p,last=Math.min(35,Math.ceil(Math.log(.001)/Math.log(q)));
  const mass=seq(last,k=>p*q**k);
  const step=Math.max(1,Math.ceil(last/6));
  return {x:[.5,last+.5],y:[0,p*1.12],
    x_ticks:ticksAt(seq(Math.floor((last-1)/step)+1,i=>i*step+1)),
    x_label:"First successful trial",y_label:"Probability mass",
    series:[bars(mass.map((v,k)=>[k+1-.31,k+1+.31,v]),"Geometric PMF")],
    reading:"Illustrative first-success count with p="+number(p)+
      ": mean "+number(1/p)+", variance "+number(q/(p*p))+
      ", skewness "+number((2-p)/Math.sqrt(q))+
      ". Probability beyond displayed trial "+last+" is "+number(q**last)+"."};
}

function distNegativeBinomialGraph(r,p) {
  const q=1-p,mean=r/p,sd=Math.sqrt(r*q)/p;
  const last=Math.min(60,Math.ceil(mean+5*sd));
  let v=p**r;
  const masses=seq(last-r+1,k=>{if(k)v*=((k+r-1)/k)*q;return v;});
  const step=Math.max(1,Math.ceil((last-r)/5));
  return {x:[r-.5,last+.5],y:[0,Math.max(...masses)*1.12],
    x_ticks:ticksAt(seq(Math.floor((last-r)/step)+1,i=>r+i*step)),
    x_label:"Trial of rth success",y_label:"Probability mass",
    series:[bars(masses.map((mass,k)=>[r+k-.32,r+k+.32,mass]),"Negative binomial PMF")],
    reading:"Illustrative wait for "+r+" successes, p="+number(p)+
      ": mean "+number(mean)+", variance "+number(r*q/(p*p))+
      ". Probability beyond displayed trial "+last+" is "+number(Math.max(0,1-sum(masses)))+"."};
}
function distGammaGraph(shape,rate) {
  const mean=shape/rate,sd=Math.sqrt(shape)/rate,hi=mean+5*sd;
  const density=x=>x===0&&shape>1?0:
    rate**shape*x**(shape-1)*Math.exp(-rate*x)/gammaHalf(shape);
  const mode=shape===1?0:(shape-1)/rate;
  return {x:[0,hi],y:[0,density(mode)*1.12],
    x_label:"Waiting time",y_label:"Probability density",
    series:[line(curve(0,hi,density),"Gamma density")],
    reading:"Illustrative Gamma(shape "+shape+", rate "+number(rate)+
      "): mean "+number(mean)+", variance "+number(shape/(rate*rate))+
      ", mode "+number(mode)+". Full density area is 1; the displayed right tail is truncated."};
}
const models = {
  "dist-negative-binomial-lab":{controls:[["Required successes",1,5,1,2],["Success probability",.2,.8,.1,.5]],graph:distNegativeBinomialGraph},
  "dist-gamma-lab":{controls:[["Shape",1,6,1,2],["Rate",.5,3,.5,1]],graph:distGammaGraph},
  "dist-type-lab":{controls:[["Model",0,1,1,0,["Discrete PMF","Continuous density"]]],graph:distTypeGraph},
  "dist-binomial-shape":{controls:[["Success probability",.05,.95,.05,.5]],graph:distBinomialShapeGraph},
  "dist-hypergeom-lab":{controls:[["Sample size",1,12,1,5]],graph:distHypergeomGraph},
  "dist-binomial-poisson":{controls:[["Trials",20,100,10,50],["Matched mean",1,5,.5,2]],graph:distBinomialPoissonGraph},
  "dist-normal-sd":{controls:[["Mean",-4,4,.5,0],["Standard deviation",.5,3,.25,1]],graph:distNormalSDGraph},
  "dist-standard-normal-region":{controls:[["First endpoint",-3,3,.25,-1],["Second endpoint",-3,3,.25,1]],graph:distStandardNormalRegionGraph},
  "dist-normal-binomial":{controls:[["Trials",20,100,10,50],["Success probability",.2,.8,.1,.5]],graph:distNormalBinomialGraph},
  "dist-normal-poisson":{controls:[["Poisson mean",5,40,5,25]],graph:distNormalPoissonGraph},
  "dist-uniform-lab":{controls:[["Left endpoint",-2,2,.5,0],["Interval width",1,5,.5,2],["First fraction",0,1,.1,.2],["Second fraction",0,1,.1,.8]],graph:distUniformGraph},
  "dist-exponential-lab":{controls:[["Rate",.5,4,.5,2],["Elapsed time",0,5,.25,1]],graph:distExponentialGraph},
  "dist-geometric-lab":{controls:[["Success probability",.1,.9,.05,.3]],graph:distGeometricGraph},
  "rv-pmf-lab":{controls:[["Head probability",0,1,.05,.5]],graph:rvPmfGraph},
  "rv-density-area":{controls:[["First endpoint",0,1,.05,.2],["Second endpoint",0,1,.05,.8]],graph:rvDensityAreaGraph},
  "rv-cdf-lab":{controls:[["x",0,1,.05,.5]],graph:rvCdfGraph},
  "rv-balance-lab":{controls:[["Total tail mass",0,1,.05,.5]],graph:rvBalanceGraph},
  "rv-transform-lab":{controls:[["Slope b",-2,2,1,1]],graph:rvTransformGraph},
  "rv-joint-lab":{controls:[["Association",-0.15,0.15,.05,0]],graph:rvJointGraph},
  "bayes-lab":{controls:[["Prevalence (%)",0.5,20,0.5,1],["Sensitivity (%)",50,100,1,90],["False-positive rate (%)",0,20,0.5,5]],graph:bayesLabGraph},
  "correlation-lab":{controls:[["Linear slope",-2,2,0.25,1],["Curved scatter",0,3,0.25,1]],graph:correlationLabGraph},
  "regression-lab":{controls:[["Response at X = 5",1,11,0.25,8]],graph:regressionLabGraph},
  centre:{controls:[["Largest observation",8,30,1,12]],graph:centreGraph},
  spread:{controls:[["Scale for group B",0.25,3,0.25,1.5]],graph:spreadGraph},
  skewness:{controls:[["First beta shape",2,10,1,3]],graph:skewGraph},
  kurtosis:{controls:[["Component SD ratio",1,4,0.25,2.5]],graph:kurtosisGraph},
  regression:{controls:[["Response at x = 6",-2,10,1,7]],graph:regressionGraph},
  binomial:{controls:[["Trials",1,30,1,10],["Success probability",0,1,0.01,0.5]],graph:binomialGraph},
  poisson:{controls:[["Mean event count",0.5,12,0.5,3]],graph:poissonGraph},
  normal:{controls:[["Mean",-10,10,0.25,0],["Variance",0.25,9,0.25,1]],graph:normalGraph},
  sampling:{controls:[["Sample size",1,36,1,9]],graph:samplingGraph},
  confidence:{controls:[["Sample size",2,64,1,16],["Confidence level",0,2,1,1,["90%","95%","99%"]]],graph:confidenceGraph},
  testing:{controls:[["Alternative mean",0.5,4,0.25,2]],graph:testingGraph},
  "chi-square":{controls:[["Degrees of freedom",2,20,1,5]],graph:chiGraph},
  "student-t":{controls:[["Degrees of freedom",1,30,1,4]],graph:studentGraph},
  "fisher-f":{controls:[["Numerator df",3,16,1,5],["Denominator df",3,24,1,10]],graph:fisherGraph},
  anova:{controls:[["Distance between adjacent group means",0,4,0.25,2]],graph:anovaGraph},
  components:{controls:[["Seasonal amplitude",0,4,0.25,2]],graph:componentsGraph},
  "moving-average":{controls:[["Window in quarters",2,7,1,4]],graph:movingGraph},
  "price-indices":{controls:[["Current quantity of A",1,18,1,8]],graph:indicesGraph},
};
export {rvPmfGraph, rvDensityAreaGraph, rvCdfGraph, rvBalanceGraph, rvTransformGraph, rvJointGraph};

export {distTypeGraph,distBinomialShapeGraph,distHypergeomGraph,distBinomialPoissonGraph,distNormalSDGraph,distStandardNormalRegionGraph,distNormalBinomialGraph,distNormalPoissonGraph,distUniformGraph,distExponentialGraph,distGeometricGraph};
export {binomialGraph, poissonGraph};

export {distNegativeBinomialGraph,distGammaGraph};
export {samplingGraph,confidenceGraph,testingGraph,studentGraph,chiGraph,fisherGraph,anovaGraph};
export {componentsGraph,movingGraph,indicesGraph};
