(function () {
  // Built-in skills: [label, icon file name in /icons]
  var base = [
    ["Programming", [["Java", "java"], ["Python", "python"], ["JavaScript", "javascript"], ["TypeScript", "typescript"]]],
    ["Frontend", [["HTML5", "html5"], ["CSS3", "css3"], ["React", "react"]]],
    ["Backend", [["Spring Boot", "spring"], ["Node.js", "nodejs"], ["RESTful APIs", "postman"]]],
    ["Databases", [["MySQL", "mysql"], ["PostgreSQL", "postgresql"], ["Firebase", "firebase"], ["SQL", "sql"], ["Database Design", "dbdesign"]]],
    ["AI & Data", [["Artificial Intelligence", "tensorflow"], ["Machine Learning", "scikitlearn"], ["Data Analysis", "pandas"], ["Data Visualization", "matplotlib"]]],
    ["Infrastructure & Security", [["Cloud Computing", "googlecloud"], ["Cybersecurity", "cybersecurity"], ["Computer Networking", "networking"], ["Operating Systems", "linux"]]],
    ["Engineering", [["Software Development", "softwaredev"], ["Software Testing", "jest"], ["Git", "git"], ["Systems Analysis", "sysanalysis"], ["API Development", "apidev"]]],
    ["Design", [["UI/UX Design", "figma"]]]
  ];
  var localIcons = {};
  base.forEach(function (g) { g[1].forEach(function (s) { localIcons[s[1]] = true; }); });

  var root = document.getElementById("skills-grid");

  function iconUrl(name) {
    name = String(name || "").toLowerCase().replace(/[^a-z0-9+\-]/g, "");
    if (!name) return "";
    if (localIcons[name]) return "icons/" + name + ".svg";
    return "https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/" + name + "/" + name + "-original.svg";
  }

  function letterBadge(label) {
    var b = document.createElement("div");
    b.className = "letter-badge";
    b.textContent = label.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "?";
    return b;
  }

  function tile(label, icon) {
    var t = document.createElement("div");
    t.className = "skill";
    var inner = document.createElement("div");
    inner.className = "skill-inner";
    var url = iconUrl(icon);
    if (url) {
      var img = document.createElement("img");
      img.src = url;
      img.alt = "";
      img.loading = "lazy";
      img.onerror = function () { inner.replaceChild(letterBadge(label), img); };
      inner.appendChild(img);
    } else {
      inner.appendChild(letterBadge(label));
    }
    var span = document.createElement("span");
    span.textContent = label;
    inner.appendChild(span);
    t.appendChild(inner);

    t.addEventListener("mousemove", function (e) {
      var r = t.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      inner.style.transform = "rotateY(" + x * 35 + "deg) rotateX(" + -y * 35 + "deg) translateZ(12px)";
    });
    t.addEventListener("mouseleave", function () { inner.style.transform = ""; });
    return t;
  }

  // extra: [{name, category, icon}] added by the owner. Returns the category names.
  function renderSkills(extra, useBase) {
    extra = extra || [];
    if (useBase === undefined) useBase = true;
    var groups = (useBase ? base : []).map(function (g) { return { name: g[0], items: g[1].map(function (s) { return { label: s[0], icon: s[1] }; }) }; });

    extra.forEach(function (x) {
      var key = String(x.category || "Other").trim().toLowerCase();
      var g = groups.filter(function (y) { return y.name.toLowerCase() === key; })[0];
      if (!g) {
        g = { name: String(x.category || "Other").trim(), items: [] };
        groups.push(g);
      }
      g.items.push({ label: x.name, icon: x.icon });
    });

    root.innerHTML = groups.length ? "" : '<p class="muted">No skills added yet.</p>';
    groups.forEach(function (g) {
      var wrap = document.createElement("div");
      wrap.className = "skill-group";
      var h = document.createElement("h3");
      h.textContent = g.name;
      var grid = document.createElement("div");
      grid.className = "skills";
      g.items.forEach(function (s) { grid.appendChild(tile(s.label, s.icon)); });
      wrap.appendChild(h);
      wrap.appendChild(grid);
      root.appendChild(wrap);
    });
    return groups.map(function (g) { return g.name; });
  }

  window.renderSkills = renderSkills;
  window.defaultSkillGroups = base;
  renderSkills([]);
  document.getElementById("year").textContent = new Date().getFullYear();
})();
