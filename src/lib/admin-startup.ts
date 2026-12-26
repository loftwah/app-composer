// Keep recovery within EmDash's disposable loader. The application removes
// the whole element on mount. No timer can reload a working editor.
export async function withStartupRetry(response: Response) {
  if (
    !response.ok ||
    !response.headers.get("content-type")?.includes("text/html")
  )
    return response;
  const html = await response.text();
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  const loader =
    /(<div id="emdash-boot-loader"[^>]*>[\s\S]*?<div class="loader-inner"[^>]*>\s*<div class="spinner"[^>]*><\/div>\s*<p\b[^>]*>[^<]*<\/p>)(?=\s*<\/div>)/;
  return new Response(
    html.replace(
      loader,
      '$1<p>Still waiting? <a href="">Reload this page</a></p>',
    ),
    { headers, status: response.status, statusText: response.statusText },
  );
}
