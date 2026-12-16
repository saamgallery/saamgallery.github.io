// work-image — set or remove the photograph of one work.
//
// multipart/form-data: work_id, env, (staging only) artist_id, and
// either `file` (a JPEG or PNG) or `remove=1`. The caller must own the
// work (see _shared/artist.ts). The image must be more than WIDTH px
// wide (422 otherwise). To discourage copying it is resized to WIDTH
// px wide, re-encoded as JPEG, and stored in the
// public `artworks` bucket at <env>/<work id>/<uuid>.jpg — a fresh
// name each time, so no cache ever serves the old picture. The image
// it replaces is deleted. Answers with the work row as stored.

import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";
import { admin, cors, json } from "../_shared/common.ts";
import { acceptedTerms, ARTIST_TERMS_VERSION, BUCKET, ownWork, resolveArtist, WORK_COLS } from "../_shared/artist.ts";

const WIDTH = 400;              // px: every stored image is this wide (see the terms)
const QUALITY = 90;             // JPEG: high, for fine pen and pencil lines
const MAX_UPLOAD = 12 * 1024 * 1024;

// For each output pixel along one axis, the source pixels it covers
// and how much of each (weights sum to 1).
function spans(from: number, to: number): { start: number; weights: Float32Array }[] {
  const scale = from / to;
  const out = [];
  for (let i = 0; i < to; i++) {
    const a = i * scale, b = a + scale;
    const start = Math.floor(a), end = Math.min(from, Math.ceil(b));
    const weights = new Float32Array(end - start);
    for (let s = start; s < end; s++) weights[s - start] = (Math.min(b, s + 1) - Math.max(a, s)) / scale;
    out.push({ start, weights });
  }
  return out;
}

// Shrink by averaging every source pixel under each new one (an area,
// or box, filter), on a white ground. ImageScript's own resize only
// samples the nearest pixel, which breaks up fine lines when shrinking.
function shrink(src: Image, width: number, height: number): Image {
  const sw = src.width, sh = src.height, px = src.bitmap;
  const xs = spans(sw, width), ys = spans(sh, height);

  // flatten onto white, as floats
  const flat = new Float32Array(sw * sh * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) {
    const a = px[i + 3] / 255, w = 255 * (1 - a);
    flat[j] = px[i] * a + w; flat[j + 1] = px[i + 1] * a + w; flat[j + 2] = px[i + 2] * a + w;
  }
  // across, then down
  const across = new Float32Array(width * sh * 3);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < width; x++) {
      const { start, weights } = xs[x];
      let r = 0, g = 0, b = 0;
      for (let k = 0; k < weights.length; k++) {
        const s = (y * sw + start + k) * 3, w = weights[k];
        r += flat[s] * w; g += flat[s + 1] * w; b += flat[s + 2] * w;
      }
      const d = (y * width + x) * 3;
      across[d] = r; across[d + 1] = g; across[d + 2] = b;
    }
  }
  const out = new Image(width, height);
  const dst = out.bitmap;
  for (let y = 0; y < height; y++) {
    const { start, weights } = ys[y];
    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0;
      for (let k = 0; k < weights.length; k++) {
        const s = ((start + k) * width + x) * 3, w = weights[k];
        r += across[s] * w; g += across[s + 1] * w; b += across[s + 2] * w;
      }
      const d = (y * width + x) * 4;
      dst[d] = r; dst[d + 1] = g; dst[d + 2] = b; dst[d + 3] = 255;
    }
  }
  return out;
}

function int(v: FormDataEntryValue | null): number | null {
  const n = Number(v);
  return v !== null && Number.isInteger(n) ? n : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "method" });

  let form: FormData;
  try { form = await req.formData(); } catch { return json(req, 400, { error: "form" }); }

  const db = admin();
  const who = await resolveArtist(req, db, int(form.get("env")), int(form.get("artist_id")));
  if (who instanceof Response) return who;
  const { me, env } = who;
  if (await acceptedTerms(db, me) !== ARTIST_TERMS_VERSION) return json(req, 403, { error: "terms" });

  const work = await ownWork(db, me, int(form.get("work_id")));
  if (!work) return json(req, 404, { error: "work" });

  let path: string | null = null;
  if (form.get("remove") !== "1") {
    const file = form.get("file");
    if (!(file instanceof File)) return json(req, 400, { error: "file" });
    if (file.size > MAX_UPLOAD) return json(req, 413, { error: "too_large" });

    let image: Image;
    try {
      const decoded = await Image.decode(new Uint8Array(await file.arrayBuffer()));
      if (!(decoded instanceof Image)) throw new Error("not a still image");
      image = decoded;
    } catch {
      return json(req, 415, { error: "format" });
    }
    if (image.width <= WIDTH) return json(req, 422, { error: "small" });

    image = shrink(image, WIDTH, Math.max(1, Math.round(image.height * WIDTH / image.width)));
    const jpeg = await image.encodeJPEG(QUALITY);

    path = `${env}/${work.id}/${crypto.randomUUID()}.jpg`;
    const { error } = await db.storage.from(BUCKET).upload(path, jpeg, {
      contentType: "image/jpeg", cacheControl: "31536000", upsert: false,
    });
    if (error) return json(req, 500, { error: "store" });
  }

  const { data, error } = await db.from("works")
    // a new photograph of a work marked as nudity goes back to the panel
    .update({
      image: path, updated_at: new Date().toISOString(),
      ...(path && work.nudity ? { review: "pending" } : {}),
    })
    .eq("id", work.id).select(WORK_COLS).single();
  if (error) {
    if (path) await db.storage.from(BUCKET).remove([path]);
    return json(req, 500, { error: "store" });
  }
  if (work.image && work.image !== path) await db.storage.from(BUCKET).remove([work.image]);
  return json(req, 200, { work: data });
});
