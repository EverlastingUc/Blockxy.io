import { TerrainGenerator } from "./generation";
self.onmessage = ({ data: { seed, version, p } }) => {
  const blocks = new TerrainGenerator(seed, version).generate(p).blocks;
  self.postMessage({ p, blocks }, { transfer: [blocks.buffer] });
};
