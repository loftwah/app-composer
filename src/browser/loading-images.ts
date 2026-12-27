export function markPendingImages(root: ParentNode) {
  for (const image of root.querySelectorAll<HTMLImageElement>(
    "img[width][height], .gallery-thumbnail img, .gallery-stage img",
  )) {
    if (image.complete || image.hasAttribute("data-image-pending")) continue;
    const width = Number(image.getAttribute("width"));
    if (width && width < 160) continue;
    image.setAttribute("data-image-pending", "");
    const clear = () => {
      image.removeAttribute("data-image-pending");
      image.removeEventListener("load", clear);
      image.removeEventListener("error", clear);
    };
    image.addEventListener("load", clear);
    image.addEventListener("error", clear);
  }
}
