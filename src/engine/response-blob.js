export async function readResponseBlob(
  response,
  limit,
  type = response.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase(),
) {
  if (!response.body) throw new Error("The response has no readable body.");
  if (Number(response.headers.get("content-length")) > limit) {
    await response.body.cancel();
    throw new Error("The download exceeds its size limit.");
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new Error("The download exceeds its size limit.");
      }
      chunks.push(value);
    }
    return new Blob(chunks, { type });
  } finally {
    reader.releaseLock();
  }
}

export async function readResponseJSON(response) {
  const blob = await readResponseBlob(response, 1024 * 1024, "application/json");
  return JSON.parse(await blob.text());
}
