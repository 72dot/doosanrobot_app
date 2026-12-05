export class TextScramble {
  el: HTMLElement;
  chars: string;
  queue: any[];
  resolve!: () => void;
  frameRequest!: number;
  startTime!: number;

  constructor(el: HTMLElement) {
    this.el = el;
    this.chars = '!-_\\/[]{}—=+*^?#________';
    this.queue = [];
    this.update = this.update.bind(this);
  }

  setText(newText: string) {
    const oldText = this.el.innerText || '';
    const length = Math.max(oldText.length, String(newText).length);
    const promise = new Promise<void>((resolve) => this.resolve = resolve);
    this.queue = [];
    for (let i = 0; i < length; i++) {
      const from = oldText[i] || '';
      const to = String(newText)[i] || '';
      const start = Math.random() * 40;
      const end = start + 100 + Math.random() * 400;
      this.queue.push({ from, to, start, end });
    }
    cancelAnimationFrame(this.frameRequest);
    this.startTime = performance.now();
    this.update();
    return promise;
  }

  update() {
    let output = '';
    let complete = 0;
    const now = performance.now();
    const elapsed = now - this.startTime;
    for (let i = 0, n = this.queue.length; i < n; i++) {
        let { from, to, start, end, char } = this.queue[i];
        if (elapsed >= end) {
            complete++;
            output += to;
        } else if (elapsed >= start) {
            if (!char || Math.random() < 0.28) {
                char = this.randomChar();
                this.queue[i].char = char;
            }
            output += `<span style="color: color-mix(in srgb, var(--color-doosan-secondary) 40%, transparent);">${char}</span>`;
        } else {
            output += from;
        }
    }
    this.el.innerHTML = output;
    if (complete === this.queue.length) {
        this.resolve();
    } else {
        this.frameRequest = requestAnimationFrame(this.update);
    }
  }

  randomChar() {
    return this.chars[Math.floor(Math.random() * this.chars.length)];
  }
}

export class TitleTextScramble extends TextScramble {
  setText(newText: string) {
    const oldText = this.el.innerText || '';
    const length = Math.max(oldText.length, String(newText).length);
    const promise = new Promise<void>((resolve) => this.resolve = resolve);
    this.queue = [];
    for (let i = 0; i < length; i++) {
      const from = oldText[i] || '';
      const to = String(newText)[i] || '';
      const start = Math.random() * 100;
      const end = start + 800 + Math.random() * 200;
      this.queue.push({ from, to, start, end });
    }
    cancelAnimationFrame(this.frameRequest);
    this.startTime = performance.now();
    this.update();
    return promise;
  }
}

export class CanvasTextScramble {
  redraw: (data: any[]) => void;
  chars: string;
  queue: any[];
  currentData: any[];
  resolve!: () => void;
  frameRequest!: number;
  startTime!: number;

  constructor(redrawCallback: (data: any[]) => void, initialText: string) {
    this.redraw = redrawCallback;
    this.chars = '!<>\\/[]{}*^?#=+~0123456789';
    this.queue = [];
    this.update = this.update.bind(this);
    this.currentData = (initialText || '').split('').map((char) => ({ char, isScrambled: false }));
  }

  setText(newText: string) {
    const oldText = this.currentData.map((d) => d.char).join('');
    const length = Math.max(oldText.length, String(newText).length);
    const promise = new Promise<void>((resolve) => { this.resolve = resolve; });
    this.queue = [];
    for (let i = 0; i < length; i++) {
      const from = oldText[i] || '';
      const to = String(newText)[i] || '';
      const start = Math.random() * 40;
      const end = start + 100 + Math.random() * 200;
      this.queue.push({ from, to, start, end });
    }
    cancelAnimationFrame(this.frameRequest);
    this.startTime = performance.now();
    this.update();
    return promise;
  }

  update() {
    let outputData = [];
    let complete = 0;
    const now = performance.now();
    const elapsed = now - this.startTime;
    for (let i = 0, n = this.queue.length; i < n; i++) {
      let { from, to, start, end, char } = this.queue[i];
      if (elapsed >= end) {
        complete++;
        outputData.push({ char: to, isScrambled: false });
      } else if (elapsed >= start) {
        if (!char || Math.random() < 0.28) {
          char = this.chars[Math.floor(Math.random() * this.chars.length)];
          this.queue[i].char = char;
        }
        outputData.push({ char: char, isScrambled: true });
      } else {
        outputData.push({ char: from, isScrambled: false });
      }
    }
    this.currentData = outputData;
    this.redraw(outputData);
    if (complete === this.queue.length) {
      this.resolve();
    } else {
      this.frameRequest = requestAnimationFrame(this.update);
    }
  }
}
