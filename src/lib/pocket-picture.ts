// Decode into a fresh canvas. No filename, EXIF or appended bytes go into the page.
export async function drawPicture(blob: Blob, canvas: HTMLCanvasElement) {
 const head = new Uint8Array(await blob.slice(0,12).arrayBuffer());
 if(blob.size > 8*1024*1024 || !(head[0]===255 && head[1]===216 && head[2]===255 ||
    head[0]===137 && head[1]===80 && head[2]===78 && head[3]===71 ||
    /^RIFF....WEBP/s.test(String.fromCharCode(...head))))
   throw Error('Choose a PNG, JPEG or WebP up to 8 MB.');
 const image = await createImageBitmap(blob);
 try {
  const scale = Math.min(1,900/Math.max(image.width,image.height));
  canvas.width = Math.max(1,Math.round(image.width*scale));
  canvas.height = Math.max(1,Math.round(image.height*scale));
  const ctx = canvas.getContext('2d');
  if(!ctx) throw Error('Picture preview unavailable.');
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/png');
 } finally { image.close(); }
}
