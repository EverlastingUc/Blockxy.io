export class Quality {
  samples: number[] = [];
  p95 = 0;
  scale = 1;
  limit = 12;
  record(seconds: number, bytes: number) {
    this.samples.push(1000 * seconds);
    if (this.samples.length < 120) return false;
    this.p95 = this.samples.sort((a, b) => a - b)[113];
    this.samples = [];
    const old = this.scale;
    if (this.p95 > 40 || bytes > 96 * 1024 ** 2)
      this.scale = Math.max(0.6, this.scale - 0.1);
    else if (this.p95 < 20 && bytes < 64 * 1024 ** 2)
      this.scale = Math.min(1, this.scale + 0.05);
    this.limit =
      bytes > 96 * 1024 ** 2
        ? Math.max(2, this.limit - 1)
        : Math.round(3 + (9 * (this.scale - 0.6)) / 0.4);
    return old !== this.scale;
  }
}
