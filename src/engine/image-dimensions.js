function jpegSize(bytes, view) {
  if (view.getUint16(0) !== 0xffd8) return;
  let offset = 2;
  while (offset + 3 < bytes.length && bytes[offset++] === 0xff) {
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9 || offset + 2 > bytes.length) return;
    const length = view.getUint16(offset);
    if (length < 2 || offset + length > bytes.length) return;
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marker)
    ) {
      if (length < 8) return;
      return [view.getUint16(offset + 5), view.getUint16(offset + 3)];
    }
    offset += length;
  }
}

function webpSize(view) {
  if (view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57454250)
    return;
  const chunk = view.getUint32(12);
  if (chunk === 0x56503858) {
    const dimension = (offset) =>
      1 + view.getUint16(offset, true) + view.getUint8(offset + 2) * 65536;
    return [dimension(24), dimension(27)];
  }
  if (chunk === 0x5650384c && view.getUint8(20) === 0x2f) {
    const bits = view.getUint32(21, true);
    return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
  }
  if (
    chunk === 0x56503820 &&
    view.getUint16(23) === 0x9d01 &&
    view.getUint8(25) === 0x2a
  )
    return [
      view.getUint16(26, true) & 0x3fff,
      view.getUint16(28, true) & 0x3fff,
    ];
}

export async function imageDimensions(file) {
  // JPEG metadata can precede the size marker. Read at most the upload limit.
  const buffer = await (
    file.type === "image/jpeg" ? file : file.slice(0, 30)
  ).arrayBuffer();
  const view = new DataView(buffer);
  let dimensions;
  if (
    view.byteLength >= 24 &&
    file.type === "image/png" &&
    view.getUint32(0) === 0x89504e47 &&
    view.getUint32(4) === 0x0d0a1a0a &&
    view.getUint32(8) === 13 &&
    view.getUint32(12) === 0x49484452
  )
    dimensions = [view.getUint32(16), view.getUint32(20)];
  else if (view.byteLength >= 4 && file.type === "image/jpeg")
    dimensions = jpegSize(new Uint8Array(buffer), view);
  else if (
    view.byteLength >= 25 &&
    file.type === "image/webp" &&
    (view.byteLength >= 30 || view.getUint32(12) === 0x5650384c)
  )
    dimensions = webpSize(view);
  if (!dimensions?.every((dimension) => dimension > 0))
    throw new Error("The image header is invalid or unsupported.");
  return dimensions;
}
