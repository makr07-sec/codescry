// Chrome shared by every static marketing page (landing.html, terms.html):
// solid-on-scroll nav and the full-screen mobile menu. Page-specific behavior
// (OS detection, gallery tabs) stays in that page's own entry module.

export function wireNav(): void {
  const nav = document.getElementById("topnav");
  if (!nav) return;
  const onScroll = () => nav.classList.toggle("solid", window.scrollY > 14);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

export function wireMenu(): void {
  const menu = document.querySelector<HTMLElement>("[data-mobmenu]");
  if (!menu) return;
  const toggle = () => {
    menu.hidden = !menu.hidden;
  };
  document.querySelectorAll("[data-menu-toggle]").forEach((b) => b.addEventListener("click", toggle));
  menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => (menu.hidden = true)));
}
