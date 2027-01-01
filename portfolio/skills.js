(function () {
  // [label, icon file name in /icons]
  var groups = [
    ["Programming", [["Java", "java"], ["Python", "python"], ["JavaScript", "javascript"], ["TypeScript", "typescript"]]],
    ["Frontend", [["HTML5", "html5"], ["CSS3", "css3"], ["React", "react"]]],
    ["Backend", [["Spring Boot", "spring"], ["Node.js", "nodejs"], ["RESTful APIs", "postman"]]],
    ["Databases", [["MySQL", "mysql"], ["PostgreSQL", "postgresql"], ["Firebase", "firebase"], ["SQL", "sql"], ["Database Design", "dbdesign"]]],
    ["AI & Data", [["Artificial Intelligence", "tensorflow"], ["Machine Learning", "scikitlearn"], ["Data Analysis", "pandas"], ["Data Visualization", "matplotlib"]]],
    ["Infrastructure & Security", [["Cloud Computing", "googlecloud"], ["Cybersecurity", "cybersecurity"], ["Computer Networking", "networking"], ["Operating Systems", "linux"]]],
    ["Engineering", [["Software Development", "softwaredev"], ["Software Testing", "jest"], ["Git", "git"], ["Systems Analysis", "sysanalysis"], ["API Development", "apidev"]]],
    ["Design", [["UI/UX Design", "figma"]]]
  ];

  var root = document.getElementById("skills-grid");

  function tile(label, icon) {
    var t = document.createElement("div");
    t.className = "skill";
    t.innerHTML =
      '<div class="skill-inner"><img src="icons/' + icon + '.svg" alt="" loading="lazy" /><span>' +
      label + "</span></div>";
    var inner = t.firstChild;
    t.addEventListener("mousemove", function (e) {
      var r = t.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      inner.style.transform = "rotateY(" + x * 35 + "deg) rotateX(" + -y * 35 + "deg) translateZ(12px)";
    });
    t.addEventListener("mouseleave", function () { inner.style.transform = ""; });
    return t;
  }

  groups.forEach(function (g) {
    var wrap = document.createElement("div");
    wrap.className = "skill-group";
    var h = document.createElement("h3");
    h.textContent = g[0];
    var grid = document.createElement("div");
    grid.className = "skills";
    g[1].forEach(function (s) { grid.appendChild(tile(s[0], s[1])); });
    wrap.appendChild(h);
    wrap.appendChild(grid);
    root.appendChild(wrap);
  });

  document.getElementById("year").textContent = new Date().getFullYear();
})();
