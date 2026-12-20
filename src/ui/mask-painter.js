import { setMask } from "../engine/mask.js";
export class MaskPainter {
  constructor(overlay, image, onChange) {
    this.overlay = overlay;
    this.onChange = onChange;
    this.canvas = document.createElement("canvas");
    this.canvas.width = image.width;
    this.canvas.height = image.height;
    this.ctx = this.canvas.getContext("2d");
    this.tool = "brush";
    this.size = 90;
    this.feather = 0;
    this.active = false;
    this.cursor = { x: image.width / 2, y: image.height / 2 };
    this.hasMask = false;
    overlay.onpointerdown = (e) => {
      if (e.button !== 0) return;
      overlay.setPointerCapture(e.pointerId);
      this.start = this.point(e);
      this.previous = this.start;
      this.before = this.ctx.getImageData(
        0,
        0,
        this.canvas.width,
        this.canvas.height,
      );
      this.drawing = true;
      if (this.tool === "brush") this.paint(this.start, this.start);
    };
    overlay.onpointermove = (e) => {
      this.cursor = this.point(e);
      if (this.drawing) {
        if (this.tool === "brush") this.paint(this.previous, this.cursor);
        else {
          this.ctx.putImageData(this.before, 0, 0);
          this.shape(this.start, this.cursor);
        }
        this.previous = this.cursor;
        this.hasMask = true;
        this.publish();
      }
      this.draw();
    };
    const end = (e) => {
      if (!this.drawing) return;
      this.drawing = false;
      if (this.tool !== "brush") this.shape(this.start, this.point(e));
      this.hasMask = true;
      this.publish();
      this.onChange();
    };
    overlay.onpointerup = end;
    overlay.onpointercancel = end;
    overlay.onkeydown = (e) => {
      if (
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter"].includes(
          e.key,
        )
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 30 : 10;
        if (e.key === "ArrowUp") this.cursor.y -= step;
        if (e.key === "ArrowDown") this.cursor.y += step;
        if (e.key === "ArrowLeft") this.cursor.x -= step;
        if (e.key === "ArrowRight") this.cursor.x += step;
        this.cursor.x = Math.max(0, Math.min(this.canvas.width, this.cursor.x));
        this.cursor.y = Math.max(
          0,
          Math.min(this.canvas.height, this.cursor.y),
        );
        if (e.key === "Enter") {
          if (this.tool === "brush") this.paint(this.cursor, this.cursor);
          else
            this.shape(
              { x: this.cursor.x - this.size, y: this.cursor.y - this.size },
              { x: this.cursor.x + this.size, y: this.cursor.y + this.size },
            );
          this.hasMask = true;
          this.publish();
          this.onChange();
        }
        this.draw();
      }
    };
  }
  crop() {
    const a = this.overlay.width / this.overlay.height,
      b = this.canvas.width / this.canvas.height;
    const w = this.canvas.width * Math.min(1, a / b),
      h = this.canvas.height * Math.min(1, b / a);
    return {
      x: (this.canvas.width - w) / 2,
      y: (this.canvas.height - h) / 2,
      w,
      h,
    };
  }
  point(e) {
    const r = this.overlay.getBoundingClientRect(),
      c = this.crop();
    return {
      x: c.x + ((e.clientX - r.left) / r.width) * c.w,
      y: c.y + ((e.clientY - r.top) / r.height) * c.h,
    };
  }
  paint(a, b) {
    const x = this.ctx;
    x.strokeStyle = "white";
    x.fillStyle = "white";
    x.lineWidth = this.size;
    x.lineCap = "round";
    x.beginPath();
    x.moveTo(a.x, a.y);
    x.lineTo(b.x, b.y);
    x.stroke();
    x.beginPath();
    x.arc(b.x, b.y, this.size / 2, 0, Math.PI * 2);
    x.fill();
  }
  shape(a, b) {
    const x = this.ctx;
    x.fillStyle = "white";
    x.beginPath();
    if (this.tool === "rectangle")
      x.rect(
        Math.min(a.x, b.x),
        Math.min(a.y, b.y),
        Math.max(1, Math.abs(b.x - a.x)),
        Math.max(1, Math.abs(b.y - a.y)),
      );
    else
      x.ellipse(
        (a.x + b.x) / 2,
        (a.y + b.y) / 2,
        Math.max(1, Math.abs(b.x - a.x) / 2),
        Math.max(1, Math.abs(b.y - a.y) / 2),
        0,
        0,
        Math.PI * 2,
      );
    x.fill();
  }
  publish() {
    if (!this.hasMask) {
      setMask(null);
      this.draw();
      return;
    }
    const c = document.createElement("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const x = c.getContext("2d");
    x.fillStyle = "black";
    x.fillRect(0, 0, c.width, c.height);
    x.filter = `blur(${this.feather}px)`;
    x.drawImage(this.canvas, 0, 0);
    setMask(c);
    this.draw();
  }
  draw() {
    const x = this.overlay.getContext("2d"),
      c = this.crop();
    x.clearRect(0, 0, this.overlay.width, this.overlay.height);
    if (!this.active) return;
    const tint = document.createElement("canvas");
    tint.width = this.canvas.width;
    tint.height = this.canvas.height;
    const t = tint.getContext("2d");
    t.drawImage(this.canvas, 0, 0);
    t.globalCompositeOperation = "source-in";
    t.fillStyle = getComputedStyle(document.documentElement)
      .getPropertyValue("--accent")
      .trim();
    t.fillRect(0, 0, tint.width, tint.height);
    x.globalAlpha = 0.25;
    x.drawImage(
      tint,
      c.x,
      c.y,
      c.w,
      c.h,
      0,
      0,
      this.overlay.width,
      this.overlay.height,
    );
    x.globalAlpha = 1;
    x.strokeStyle = t.fillStyle;
    x.lineWidth = 2;
    x.setLineDash([5, 5]);
    x.beginPath();
    x.arc(
      ((this.cursor.x - c.x) / c.w) * this.overlay.width,
      ((this.cursor.y - c.y) / c.h) * this.overlay.height,
      (this.size / 2 / c.w) * this.overlay.width,
      0,
      Math.PI * 2,
    );
    x.stroke();
    x.setLineDash([]);
  }
  clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.hasMask = false;
    this.publish();
    this.onChange();
  }
  snapshot() {
    return this.hasMask ? this.canvas.toDataURL() : null;
  }
  async restore(data) {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.hasMask = !!data;
    if (data) {
      let img = data;
      if (typeof data === "string") {
        img = new Image();
        img.src = data;
        await img.decode();
      }
      this.ctx.drawImage(img, 0, 0);
    }
    this.publish();
  }
}
