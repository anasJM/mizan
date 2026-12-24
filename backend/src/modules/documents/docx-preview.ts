import mammoth from 'mammoth';

/** Pictures are written inside the HTML: past this many characters in all, they are left out. */
const MAX_IMAGE_CHARS = 6_000_000;

/**
 * A DOCX as HTML: headings, lists, tables and pictures, without the exact page layout. The result
 * comes from a file somebody uploaded, so it is NOT safe to put in a page: the frontend shows it in a
 * sandboxed frame, without scripts or network. Throws on a damaged file.
 */
export async function docxToHtml(buffer: Buffer): Promise<string> {
  let imageChars = 0;
  const { value } = await mammoth.convertToHtml(
    { buffer },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const data = await image.readAsBase64String();
        imageChars += data.length;
        return { src: imageChars > MAX_IMAGE_CHARS ? '' : `data:${image.contentType};base64,${data}` };
      }),
    },
  );
  return value;
}
