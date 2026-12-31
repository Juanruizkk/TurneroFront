/** Pide a Cloudinary una versión cuadrada y liviana de la imagen. Otras URLs se devuelven sin cambios. */
export function miniatura(url: string, lado: number): string {
  return url.includes('res.cloudinary.com')
    ? url.replace('/upload/', `/upload/c_fill,w_${lado},h_${lado},q_auto,f_auto/`)
    : url;
}
