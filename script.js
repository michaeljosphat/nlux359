const menuToggle = document.getElementById("menuToggle");
const navLinks = document.querySelector(".nav-links");
const themeToggle = document.getElementById("themeToggle");
const promptInput = document.getElementById("heroPrompt");
const sendPrompt = document.getElementById("sendPrompt");

menuToggle.addEventListener("click", () => {
  const isOpen = navLinks.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(isOpen));
});

document.querySelectorAll(".nav-links a").forEach((link) => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  });
});

themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("light");
  const light = document.body.classList.contains("light");
  themeToggle.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
});

document.querySelectorAll(".activity-strip button").forEach((button) => {
  button.addEventListener("click", () => {
    promptInput.value = button.dataset.prompt;
    promptInput.focus();
    document.getElementById("search").scrollIntoView({ behavior: "smooth" });
  });
});

sendPrompt.addEventListener("click", () => {
  if (!promptInput.value.trim()) {
    promptInput.focus();
    return;
  }

  sendPrompt.classList.add("sent");
  sendPrompt.setAttribute("aria-label", "Prompt ready");
  window.setTimeout(() => {
    sendPrompt.classList.remove("sent");
    sendPrompt.setAttribute("aria-label", "Send prompt");
  }, 900);
});

document.querySelectorAll(".billing-toggle button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".billing-toggle button").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");

    const premiumPrice = document.querySelector(".price-card.premium .price b");
    premiumPrice.textContent = premiumPrice.dataset[button.dataset.period];
  });
});
