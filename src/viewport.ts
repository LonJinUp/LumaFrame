export type View = { scale: number; left: number; top: number; fit: boolean };
export type Size = { width: number; height: number };

export function fitScale(image: Size, viewport: Size) {
  return Math.max(0.001, Math.min(Math.max(1, viewport.width - 48) / image.width, Math.max(1, viewport.height - 48) / image.height));
}

export function zoomAt(view: View, scale: number, left: number, top: number): View {
  const ratio = scale / view.scale;
  return { scale, left: left - (left - view.left) * ratio, top: top - (top - view.top) * ratio, fit: false };
}

export function constrainView(view: View, image: Size, viewport: Size): View {
  const horizontal = Math.max(0, (image.width * view.scale + viewport.width) / 2 - 48);
  const vertical = Math.max(0, (image.height * view.scale + viewport.height) / 2 - 48);
  return { ...view, left: Math.max(-horizontal, Math.min(horizontal, view.left)), top: Math.max(-vertical, Math.min(vertical, view.top)) };
}
