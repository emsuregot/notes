/* Dots and lines you can drag, zoom and click. Same drawing code as the blog. */
function createGraph(options) {
  const canvas = options.canvas;
  const ctx = canvas.getContext("2d");
  let nodes = [];
  let edges = [];
  let shown = [];
  let shownEdges = [];
  let view = { x: 0, y: 0, k: 1 };
  let hover = null;
  let drag = null;
  let pan = null;
  let heat = 1;
  let fitted = false;
  let width = 0;
  let height = 0;
  // Forces can be changed while it runs: graph.physics.repulsion / distance / pull / gravity.
  const phys = Object.assign({ repulsion: 1400, distance: 80, pull: 0.02, gravity: 0.004 }, options.physics || {});

  function radius(node) {
    return node.size || 5 + 2.2 * Math.sqrt(node.degree);
  }

  function query() {
    return options.search ? options.search.value.trim().toLowerCase() : "";
  }

  function refilter() {
    const keepLoose = options.loose ? options.loose.checked : true;

    shown = nodes.filter(function (node) { return keepLoose || node.degree > 0; });

    const keys = {};

    shown.forEach(function (node) { keys[node.key] = true; });
    shownEdges = edges.filter(function (edge) { return keys[edge.a.key] && keys[edge.b.key]; });
    heat = Math.max(heat, 0.5);
    wake();

    const loose = nodes.filter(function (node) { return node.degree === 0; }).length;

    if (options.info) options.info.textContent = shown.length + " shown, " + shownEdges.length + (shownEdges.length === 1 ? " link" : " links") + (keepLoose || !loose ? "" : ", " + loose + " with no links hidden");
  }

  function setData(data) {
    const old = {};

    nodes.forEach(function (node) { old[node.key] = node; });

    nodes = data.nodes.map(function (node, index) {
      const before = old[node.key];
      const angle = index * 2.399963;
      const spread = 40 + 18 * Math.sqrt(index);

      node.x = before ? before.x : Math.cos(angle) * spread;
      node.y = before ? before.y : Math.sin(angle) * spread;
      node.vx = 0;
      node.vy = 0;
      return node;
    });

    edges = data.edges;
    hover = drag = pan = null;
    canvas.removeAttribute("title");
    fitted = Boolean(Object.keys(old).length);
    heat = 1;
    refilter();
  }

  function tick() {
    if (heat < 0.01 && !drag) {
      return;
    }

    function push(a, b) {
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      let d2 = dx * dx + dy * dy;

      if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
      if (d2 > 90000) { return; }

      const force = phys.repulsion / d2;
      const d = Math.sqrt(d2);

      a.vx += dx / d * force; a.vy += dy / d * force;
      b.vx -= dx / d * force; b.vy -= dy / d * force;
    }

    if (shown.length > 250) {
      // Big graphs: only compare dots in neighbouring cells instead of every pair.
      const grid = {};

      shown.forEach(function (node, i) {
        node.gi = i;
        const key = Math.floor(node.x / 300) + "," + Math.floor(node.y / 300);

        (grid[key] = grid[key] || []).push(node);
      });

      shown.forEach(function (a) {
        const cx = Math.floor(a.x / 300);
        const cy = Math.floor(a.y / 300);

        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          for (let gy = cy - 1; gy <= cy + 1; gy++) {
            const cell = grid[gx + "," + gy];

            if (cell) { cell.forEach(function (b) { if (b.gi > a.gi) { push(a, b); } }); }
          }
        }
      });
    } else {
      for (let i = 0; i < shown.length; i++) {
        for (let j = i + 1; j < shown.length; j++) { push(shown[i], shown[j]); }
      }
    }

    shownEdges.forEach(function (edge) {
      const dx = edge.b.x - edge.a.x;
      const dy = edge.b.y - edge.a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const pull = (d - phys.distance) * phys.pull * (edge.w ? Math.min(2.5, 0.6 + edge.w) : 1);

      edge.a.vx += dx / d * pull; edge.a.vy += dy / d * pull;
      edge.b.vx -= dx / d * pull; edge.b.vy -= dy / d * pull;
    });

    shown.forEach(function (node) {
      node.vx -= node.x * phys.gravity;
      node.vy -= node.y * phys.gravity;

      if (drag && drag.node === node) {
        node.vx = 0; node.vy = 0;
        return;
      }

      node.x += node.vx * heat;
      node.y += node.vy * heat;
      node.vx *= 0.8;
      node.vy *= 0.8;
    });

    heat *= 0.992;
  }

  function fit() {
    if (!shown.length || !width) {
      return;
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    shown.forEach(function (node) {
      minX = Math.min(minX, node.x); maxX = Math.max(maxX, node.x);
      minY = Math.min(minY, node.y); maxY = Math.max(maxY, node.y);
    });

    const k = Math.min(1.6, Math.max(0.2, Math.min((width - 120) / Math.max(1, maxX - minX), (height - 120) / Math.max(1, maxY - minY))));

    view = { k: k, x: width / 2 - (minX + maxX) / 2 * k, y: height / 2 - (minY + maxY) / 2 * k };
  }

  function colors() {
    const css = getComputedStyle(canvas);
    const dark = document.documentElement.getAttribute("data-theme")==="dark" || (!document.documentElement.hasAttribute("data-theme") && systemTheme.matches);

    return {
      text: css.getPropertyValue("--text").trim() || "#222",
      muted: css.getPropertyValue("--muted").trim() || "#777",
      line: css.getPropertyValue("--border").trim() || "#ddd",
      bg: css.getPropertyValue("--bg").trim() || "#fff",
      note: css.getPropertyValue("--accent").trim() || (dark ? "#8fa58b" : "#526d50"),
      pointer: css.getPropertyValue("--p1-focus").trim() || (dark ? "#e3b56d" : "#b98434"),
      post: css.getPropertyValue("--text").trim() || "#222"
    };
  }

  function neighbours(node) {
    const set = {};

    set[node.key] = true;
    shownEdges.forEach(function (edge) {
      if (edge.a === node) { set[edge.b.key] = true; }
      if (edge.b === node) { set[edge.a.key] = true; }
    });

    return set;
  }

  function draw() {
    const ratio = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;

    if (!w || !h) {
      return;
    }

    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }

    width = w;
    height = h;

    if (!fitted && shown.length) {
      for (let i = 0; i < 120; i++) { tick(); }
      fit();
      fitted = true;
    }

    const c = colors();
    const q = query();
    const focus = hover ? neighbours(hover) : null;

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.translate(view.x, view.y);
    ctx.scale(view.k, view.k);

    shownEdges.forEach(function (edge) {
      const lit = focus && focus[edge.a.key] && focus[edge.b.key] && (edge.a === hover || edge.b === hover);

      ctx.globalAlpha = focus ? (lit ? 0.94 : 0.08) : 0.36;
      ctx.strokeStyle = lit ? c.note : c.muted;
      ctx.lineWidth = (lit ? 1.6 : 1) * (edge.w ? Math.min(3, 0.6 + edge.w) : 1) / view.k;
      ctx.setLineDash(edge.dashed ? [4 / view.k, 4 / view.k] : []);
      ctx.beginPath();
      ctx.moveTo(edge.a.x, edge.a.y);
      ctx.lineTo(edge.b.x, edge.b.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Optional arrowhead at the end an edge points to (edge.dir = "ab" or "ba", or "both").
      if (options.arrows && edge.dir) {
        const heads = edge.dir === "both" ? [[edge.a, edge.b], [edge.b, edge.a]] : edge.dir === "ba" ? [[edge.b, edge.a]] : [[edge.a, edge.b]];

        heads.forEach(function (pair) {
          const from = pair[0];
          const to = pair[1];
          const ang = Math.atan2(to.y - from.y, to.x - from.x);
          const tipX = to.x - Math.cos(ang) * (radius(to) + 2);
          const tipY = to.y - Math.sin(ang) * (radius(to) + 2);
          const s = 5 / Math.sqrt(view.k);

          ctx.fillStyle = lit ? c.note : c.muted;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX - Math.cos(ang - 0.45) * s * 1.6, tipY - Math.sin(ang - 0.45) * s * 1.6);
          ctx.lineTo(tipX - Math.cos(ang + 0.45) * s * 1.6, tipY - Math.sin(ang + 0.45) * s * 1.6);
          ctx.closePath();
          ctx.fill();
        });
      }
    });

    const labels=[];
    ctx.textAlign = "center";

    shown.forEach(function (node) {
      const match = q && node.label.toLowerCase().indexOf(q) !== -1;
      const dim = (focus && !focus[node.key]) || (q && !match);
      const r = radius(node);

      ctx.globalAlpha = dim ? 0.15 : (node.dist > 1 ? (node.dist > 2 ? 0.5 : 0.75) : 1);
      ctx.fillStyle = node.color || (node.kind === "post" ? c.post : node.kind === "here" ? c.text : c.note);
      ctx.beginPath();

      if (node.kind === "post") {
        ctx.rect(node.x - r, node.y - r, r * 2, r * 2);
      } else {
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      }

      ctx.fill();

      if (node.current || node.kind==="here" || node===hover) {
        ctx.strokeStyle = c.pointer;
        ctx.lineWidth = 1.5 / view.k;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      if(match || node===hover || node.current || node.kind==="here" || (focus && focus[node.key]) ||
          (view.k>(shown.length>300?1.6:0.7) && !dim)){
        const priority=node===hover?0:match?1:(node.current||node.kind==="here")?2:3;
        labels.push({node,r,priority,alpha:ctx.globalAlpha});
      }
    });

    // Place the hovered label first, then reserve ink for the current page.
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.font='12px Inter, system-ui, sans-serif';
    const used=[];
    const maxLabels=Math.min(110,Math.ceil(w*h/1400));
    const blocks=shown.length<=160?shown.map(n=>({x:n.x*view.k+view.x,y:n.y*view.k+view.y,r:radius(n)*view.k+2})):[];
    for(const {node,r,priority,alpha} of labels.sort((a,b)=>a.priority-b.priority)){
      if(used.length>=maxLabels)break;
      const x=node.x*view.k+view.x,y=node.y*view.k+view.y;
      if(x<0||x>w||y<0||y>h)continue;
      let text=String(node.label||'').slice(0,60);
      const limit=Math.max(20,Math.min(w-20,priority===0?310:170));
      while(text.length>1&&ctx.measureText(text+'…').width>limit)text=text.slice(0,-1);
      if(text!==node.label)text+='…';
      const half=ctx.measureText(text).width/2+3;
      const cx=Math.max(half+3,Math.min(x,w-half-3));
      const delta=r*view.k+13+(node.current?4:0);
      for(const cy of [y+delta,y-delta]){
        if(cy<9||cy>h-9)continue;
        if(used.some(b=>Math.abs(cx-b.x)<half+b.half+3&&Math.abs(cy-b.y)<17))continue;
        if(priority>0&&blocks.some(b=>Math.abs(cx-b.x)<half+b.r&&Math.abs(cy-b.y)<7+b.r))continue;
        ctx.globalAlpha=alpha;
        ctx.lineJoin='round';ctx.strokeStyle=c.bg;ctx.lineWidth=3;
        ctx.strokeText(text,cx,cy+4);ctx.fillStyle=c.text;ctx.fillText(text,cx,cy+4);
        used.push({x:cx,y:cy,half});break;
      }
    }
    ctx.globalAlpha = 1;

  }

  function point(event) {
    const box = canvas.getBoundingClientRect();

    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function nodeAt(p) {
    const x = (p.x - view.x) / view.k;
    const y = (p.y - view.y) / view.k;
    let best = null;

    shown.forEach(function (node) {
      const r = radius(node) + 4 / view.k;

      if ((node.x - x) * (node.x - x) + (node.y - y) * (node.y - y) <= r * r) {
        best = node;
      }
    });

    return best;
  }

  canvas.addEventListener("pointerdown", function (event) {
    const p = point(event);
    const node = nodeAt(p);

    canvas.setPointerCapture(event.pointerId);

    if (node) {
      drag = { node: node, moved: 0, start: p };
    } else {
      pan = { x: p.x, y: p.y, vx: view.x, vy: view.y };
    }
  });

  canvas.addEventListener("pointermove", function (event) {
    const p = point(event);

    if (drag) {
      drag.moved = Math.max(drag.moved, Math.abs(p.x - drag.start.x) + Math.abs(p.y - drag.start.y));
      drag.node.x = (p.x - view.x) / view.k;
      drag.node.y = (p.y - view.y) / view.k;
      heat = Math.max(heat, 0.4);
    } else if (pan) {
      view.x = pan.vx + p.x - pan.x;
      view.y = pan.vy + p.y - pan.y;
    } else {
      hover = nodeAt(p);
      canvas.title = hover ? hover.label : "";
      canvas.style.cursor = hover ? "pointer" : "grab";
    }
  });

  canvas.addEventListener("pointerup", function () {
    if (drag && drag.moved < 5) {
      options.open(drag.node);
    }

    drag = null;
    pan = null;
  });

  canvas.addEventListener("pointerleave", function () { hover = null; canvas.removeAttribute("title"); });

  // A finger that starts scrolling the page takes the pointer away: let go of whatever was held.
  canvas.addEventListener("pointercancel", function () { drag = null; pan = null; hover = null; });

  canvas.addEventListener("wheel", function (event) {
    // On a post page the wheel keeps scrolling the page. Hold Ctrl (or ⌘) to zoom.
    if (options.zoomWithKey && !(event.ctrlKey || event.metaKey)) {
      return;
    }

    event.preventDefault();

    const p = point(event);
    const next = Math.min(4, Math.max(0.15, view.k * (event.deltaY < 0 ? 1.12 : 1 / 1.12)));

    view.x = p.x - (p.x - view.x) * next / view.k;
    view.y = p.y - (p.y - view.y) * next / view.k;
    view.k = next;
  }, { passive: false });

  if (options.search) options.search.addEventListener("input", function () { heat = Math.max(heat, 0.1); wake(); });
  if (options.loose) options.loose.addEventListener("change", function () { refilter(); });
  if (options.fit) options.fit.addEventListener("click", function () { fit(); wake(); });

  // A sleeping graph resumes when its data, geometry, input or theme changes.
  let pending = 0, dead = false, visible = !('IntersectionObserver' in window);
  const life = new AbortController();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  const watch = (node,type,fn) => node?.addEventListener(type,fn,{signal:life.signal});
  function wake(){
    if(!pending && visible && !document.hidden && !dead) pending=requestAnimationFrame(frame);
  }
  function stop(){
    if(pending) cancelAnimationFrame(pending);
    pending=0;
  }
  function observerChange(){
    if(!canvas.isConnected) dispose();
    else wake();
  }
  const intersection = visible ? null : new IntersectionObserver(entries=>{
    visible=entries[entries.length-1].isIntersecting;
    if(visible) observerChange(); else stop();
  });
  intersection?.observe(canvas);
  const sizing = new ResizeObserver(()=>{
    if(canvas.clientWidth && canvas.clientHeight && (canvas.clientWidth!==width || canvas.clientHeight!==height)) fitted=false;
    observerChange();
  });
  sizing.observe(canvas);
  const changes = new MutationObserver(records=>{
    if(!canvas.isConnected){dispose();return}
    if(records.some(r=>r.type==='attributes'))wake();
  });
  changes.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','class','style']});
  changes.observe(document.body,{attributes:true,attributeFilter:['class','style']});
  const host=canvas.closest('#app')||canvas.parentElement;
  if(host)changes.observe(host,{childList:true,subtree:true});
  function dispose(){
    dead=true;stop();life.abort();intersection?.disconnect();sizing.disconnect();changes.disconnect();
  }
  for(const event of ['pointerdown','pointermove','pointerup','pointercancel','pointerleave','wheel'])watch(canvas,event,wake);
  watch(window,'resize',wake);
  watch(document,'visibilitychange',()=>{if(document.hidden)stop();else observerChange()});
  watch(document.fonts,'loadingdone',wake);
  watch(reduced,'change',wake);watch(systemTheme,'change',wake);
  function frame(){
    pending=0;
    if(!canvas.isConnected){dispose();return}
    if(!visible||document.hidden||!canvas.clientWidth||!canvas.clientHeight)return;
    if(!reduced.matches)tick();
    draw();
    if(!reduced.matches && heat>=0.01 && shown.length)wake();
  }
  wake();

  return { setData: setData, physics: phys, dispose: dispose, reheat: function () { heat = Math.max(heat, 0.8); wake(); }, refit: function () { fitted = false; wake(); }, fit: function(){ fit(); wake(); }, zoom: function (f) { wake(); view.x = width / 2 - (width / 2 - view.x) * Math.min(4, Math.max(0.15, view.k * f)) / view.k; view.y = height / 2 - (height / 2 - view.y) * Math.min(4, Math.max(0.15, view.k * f)) / view.k; view.k = Math.min(4, Math.max(0.15, view.k * f)); } };
}
