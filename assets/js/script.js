'use strict';



// element toggle function
const elementToggleFunc = function (elem) { elem.classList.toggle("active"); }



// sidebar contacts: open on the About page, collapsed elsewhere, toggle button always works
const sidebar = document.querySelector("[data-sidebar]");
const sidebarBtn = document.querySelector("[data-sidebar-btn]");
const sidebarBtnText = document.querySelector("[data-sidebar-btn-text]");

const setSidebarOpen = function (open) {
  if (!sidebar) return;
  sidebar.classList.toggle("active", open);
  if (sidebarBtn) sidebarBtn.setAttribute("aria-expanded", open);
  if (sidebarBtnText) {
    const label = open ? "Hide contacts" : "Show contacts";
    if (sidebarBtnText.textContent !== label) {
      sidebarBtnText.classList.add("is-swapping");
      setTimeout(function () {
        sidebarBtnText.textContent = label;
        sidebarBtnText.classList.remove("is-swapping");
      }, 200);
    }
  }
}

if (sidebar && sidebarBtn) {
  sidebarBtn.addEventListener("click", function () {
    setSidebarOpen(!sidebar.classList.contains("active"));
  });
}



// page navigation
const navigationLinks = document.querySelectorAll("[data-nav-link]");
const pages = document.querySelectorAll("[data-page]");

const showPage = function (name) {
  let found = false;
  for (let i = 0; i < pages.length; i++) {
    const isActive = pages[i].dataset.page === name;
    pages[i].classList.toggle("active", isActive);
    if (isActive) found = true;
  }
  for (let i = 0; i < navigationLinks.length; i++) {
    navigationLinks[i].classList.toggle("active", navigationLinks[i].innerText.trim().toLowerCase() === name);
  }
  if (found) setSidebarOpen(name === "about");
  return found;
}

for (let i = 0; i < navigationLinks.length; i++) {
  navigationLinks[i].addEventListener("click", function () {
    const name = this.innerText.trim().toLowerCase();
    if (showPage(name)) {
      history.replaceState(null, "", "#" + name);
      window.scrollTo(0, 0);
    }
  });
}

// old #tools links now go to the standalone tools page; other hashes open the tab of that name
if (location.hash.toLowerCase() === "#tools") location.replace("./tools/");
else if (location.hash) showPage(location.hash.slice(1).toLowerCase());



// scroll reveal: sections rise and fade in once as they enter the view
(function () {
  const targets = document.querySelectorAll(
    ".about-text, .service-item, .timeline-item, .cert-item, .skills-item, .contact-action, .contact-note"
  );
  if (!("IntersectionObserver" in window) || !targets.length) return;

  const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });

  targets.forEach(function (el) {
    el.classList.add("reveal");
    observer.observe(el);
  });
})();
