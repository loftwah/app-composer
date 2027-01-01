// Encode full RGB frames with a fixed clock. No real-time capture or microphone.
/**
 * @param {HTMLCanvasElement} canvas
 * @param {(offset:number, frame:number, count:number) => void | Promise<void>} render
 */
export async function renderLoop(canvas, render) {
  const sheet = document.createElement('canvas');
  const width = sheet.width = 480, height = sheet.height = 252;
  const ctx = sheet.getContext('2d', {willReadFrequently: true});
  if (!ctx) throw Error('context');
  const fps = 12, count = fps * 6;
  const parts = [new Uint8Array([137,80,78,71,13,10,26,10])];
  /** @param {number} n */
  const word = n => new Uint8Array([n >>> 24,n >>> 16,n >>> 8,n]);
  const table = Uint32Array.from({length:256}, (_, i) => {
    for (let j=0; j<8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
    return i;
  });
  /** @param {string} type @param {Uint8Array<ArrayBuffer>} bytes */
  function chunk(type, bytes) {
    const name = new TextEncoder().encode(type);
    let crc = 0xffffffff;
    for (const data of [name,bytes]) {
      for (let j=0; j<data.length; j++) crc = table[(crc ^ data[j]) & 255] ^ (crc >>> 8);
    }
    parts.push(word(bytes.length), name, bytes, word(~crc));
  }
  const size = [...word(width),...word(height)];
  chunk('IHDR',new Uint8Array([...size,8,2,0,0,0]));
  chunk('acTL',new Uint8Array([...word(count),0,0,0,0]));
  let sequence = 0;
  for (let i=0; i<count; i++) {
    await render(i/fps, i+1, count);
    ctx.drawImage(canvas,0,0,width,height);
    const rgba = ctx.getImageData(0,0,width,height).data;
    const rows = new Uint8Array((1+width*3)*height);
    // Sub filter. Each channel stores its difference from the pixel to the left.
    let out = 0, src = 0;
    for (let y=0; y<height; y++) {
      rows[out++] = 1;
      for (let x=0; x<width; x++,src+=4) {
        for(let c=0; c<3; c++) rows[out++] = rgba[src+c] - (x ? rgba[src+c-4] : 0);
      }
    }
    const stream = new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'));
    const data = new Uint8Array(await new Response(stream).arrayBuffer());
    chunk('fcTL',new Uint8Array([...word(sequence++),...size,...word(0),...word(0),0,1,0,fps,0,0]));
    if (!i) chunk('IDAT',data);
    else {
      const frame = new Uint8Array(data.length+4);
      frame.set(word(sequence++));
      frame.set(data,4);
      chunk('fdAT',frame);
    }
  }
  chunk('IEND',new Uint8Array());
  return new Blob(parts,{type:'image/png'});
}
