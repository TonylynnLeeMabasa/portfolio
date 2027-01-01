(function () {
  var skills = [
    ["Java", "java"], ["Spring Boot", "spring"], ["JavaScript", "javascript"],
    ["TypeScript", "typescript"], ["React", "react"], ["Node.js", "nodejs"],
    ["HTML5", "html5"], ["CSS3", "css3"], ["PostgreSQL", "postgresql"],
    ["MySQL", "mysql"], ["Git", "git"], ["Firebase", "firebase"]
  ];

  var grid = document.getElementById("skills-grid");
  skills.forEach(function (s) {
    var tile = document.createElement("div");
    tile.className = "skill";
    tile.innerHTML =
      '<div class="skill-inner"><img src="icons/' + s[1] + '.svg" alt="' + s[0] +
      '" /><span>' + s[0] + "</span></div>";
    var inner = tile.firstChild;
    tile.addEventListener("mousemove", function (e) {
      var r = tile.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      inner.style.transform =
        "rotateY(" + x * 35 + "deg) rotateX(" + -y * 35 + "deg) translateZ(12px)";
    });
    tile.addEventListener("mouseleave", function () { inner.style.transform = ""; });
    grid.appendChild(tile);
  });

  document.getElementById("year").textContent = new Date().getFullYear();
})();
