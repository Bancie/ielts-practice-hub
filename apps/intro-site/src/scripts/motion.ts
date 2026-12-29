const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function showAll() {
  document.querySelectorAll(".hero-in, .reveal, .shot, .float").forEach((node) => {
    node.classList.add("in");
  });
}

if (reduceMotion) {
  showAll();
} else {
  const heroItems = [
    ...document.querySelectorAll<HTMLElement>(".hero-in"),
    ...document.querySelectorAll<HTMLElement>(".shot, .float"),
  ];
  heroItems.forEach((node, index) => {
    window.setTimeout(() => node.classList.add("in"), 80 + index * 110);
  });

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.16, rootMargin: "0px 0px -8% 0px" },
  );

  document.querySelectorAll(".reveal").forEach((node) => observer.observe(node));
}
