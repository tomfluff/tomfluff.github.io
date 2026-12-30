// Step-by-step figure of the post. Without this script the figure shows the
// chart, the text boxes and the final result. No library, no network.
(() => {
  const figure = document.getElementById("fig-steps");
  if (!figure) return;
  const steps = [
    ["The picture", "This is all the app gets: an image, without any data or description of what is where."],
    ["Find the text", "A small text detector marks 22 pieces of text. It does not know what any of them mean."],
    [
      "Measure each box",
      "The app turns every box into 72 numbers, such as its position, its size, what stands around it and whether a colour sample sits beside it. It finds two of the three samples in the legend. Olivia's is almost as light as the background, and the app misses it.",
    ],
    [
      "Give each box a role",
      "The small model gives every box a role: 10 vertical axis labels, 6 horizontal axis labels, 3 legend entries, 2 axis names and 1 chart title.",
    ],
    [
      "Draw the three boxes",
      "Labels with the same role are grouped into one box each. The legend box still includes Olivia's sample, because the app assumes it stands where the samples of the other entries do.",
    ],
  ];
  const ui = document.createElement("div");
  ui.className = "steps-ui";
  const row = document.createElement("div");
  row.className = "steps-row";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "Steps of the method");
  const say = document.createElement("p");
  say.className = "steps-say";
  say.setAttribute("aria-live", "polite");
  const buttons = steps.map(([name], i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = `${i + 1}. ${name}`;
    button.addEventListener("click", () => show(i));
    row.append(button);
    return button;
  });
  const show = (i) => {
    figure.dataset.step = String(i + 1);
    buttons.forEach((button, k) => button.setAttribute("aria-pressed", String(k === i)));
    say.textContent = steps[i][1];
  };
  ui.append(row, say);
  figure.insertBefore(ui, figure.querySelector("figcaption"));
  show(0);
})();
