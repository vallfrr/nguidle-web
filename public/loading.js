// The loading screen, drawn like the engine's setup screens: the project's interface files on the same
// 960 x 600 layout, crisp pixels (see the engine's crates/ngu-app/src/setup.rs).
const WIDTH = 960;
const HEIGHT = 600;
const INK = "rgb(10, 10, 20)";
const SHADOW = "rgb(13, 26, 46)";
const TITLE = "NGU Setup Title";
// The title font's ascent (hhea, 750 of 1000 units), which the engine places text with; browsers use another one.
const ASCENT = 0.75;

function picture(name) {
  const image = new Image();
  image.src = `/ui/${name}.png`;
  return image.decode().then(() => image);
}

// A picture of `size` pixels cut 3 x 3 at `slice`, with corners `border` pixels wide on screen.
function nine(c, image, size, slice, border, [x0, y0, x1, y1]) {
  const edge = Math.min(border, (x1 - x0) / 2, (y1 - y0) / 2);
  const xs = [x0, x0 + edge, x1 - edge, x1];
  const ys = [y0, y0 + edge, y1 - edge, y1];
  const us = [0, slice, size - slice, size];
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      c.drawImage(image, us[i], us[j], us[i + 1] - us[i], us[j + 1] - us[j],
        xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j]);
    }
  }
}

// Text whose line box starts at `y` (the baseline is `y` + ascent), centred on `x`.
function centred(c, size, text, x, y, colour) {
  c.font = `${size}px "${TITLE}"`;
  c.fillStyle = colour;
  c.fillText(text, Math.round(x - c.measureText(text).width / 2), Math.round(y + size * ASCENT));
}

// Text whose capitals are centred on (`x`, `y`).
function middle(c, size, text, x, y, colour) {
  c.font = `${size}px "${TITLE}"`;
  const caps = c.measureText("H").actualBoundingBoxAscent;
  c.fillStyle = colour;
  c.fillText(text, Math.round(x - c.measureText(text).width / 2), Math.round(y + caps / 2));
}

// `text` goes in the panel's box, `notes` (optional lines) under it.
export function showLoading(canvas, text = "Loading...", ...notes) {
  let stopped = false;
  canvas.hidden = false;
  const ready = Promise.all([
    Promise.all(["backdrop", "panel", "frame", "cat", "good"].map(picture)),
    new FontFace(TITLE, "url(/ui/title.ttf)").load().then(font => document.fonts.add(font)),
  ]);
  function draw([backdrop, panel, frame, cat, good]) {
    if (stopped) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvas.clientWidth * scale);
    canvas.height = Math.round(canvas.clientHeight * scale);
    const c = canvas.getContext("2d");
    c.imageSmoothingEnabled = false;
    // The backdrop covers the page; the 960 x 600 screen sits in the middle, as large as it fits.
    const cover = Math.max(canvas.width / WIDTH, canvas.height / HEIGHT);
    c.drawImage(backdrop, (canvas.width - WIDTH * cover) / 2, (canvas.height - HEIGHT * cover) / 2, WIDTH * cover, HEIGHT * cover);
    c.fillStyle = "rgba(0, 0, 0, 0.45)";
    c.fillRect(0, 0, canvas.width, canvas.height);
    const fit = Math.min(canvas.width / WIDTH, canvas.height / HEIGHT);
    c.setTransform(fit, 0, 0, fit, (canvas.width - WIDTH * fit) / 2, (canvas.height - HEIGHT * fit) / 2);
    nine(c, panel, 50, 4, 8, [134, 44, 826, 556]);
    nine(c, frame, 200, 20, 20, [130, 40, 830, 560]);
    centred(c, 44, "NGU Idle", WIDTH / 2 + 2, 66, SHADOW);
    centred(c, 44, "NGU Idle", WIDTH / 2, 64, "#fff");
    c.drawImage(cat, 330, 110, 300, 200);
    nine(c, good, 50, 4, 8, [190, 330, 770, 376]);
    middle(c, 26, text, WIDTH / 2, 353, INK);
    notes.forEach((note, line) => middle(c, 22, note, WIDTH / 2, 420 + 34 * line, "#fff"));
  }
  let art;
  const redraw = () => art && draw(art);
  ready.then(([pictures]) => { art = pictures; redraw(); }).catch(() => {});
  window.addEventListener("resize", redraw);
  return () => {
    stopped = true;
    window.removeEventListener("resize", redraw);
    canvas.hidden = true;
  };
}
