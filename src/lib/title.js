export function shortTitle(meta, prd = "") {
  const heading = String(prd || "").match(/^#\s+(.+?)\s*$/m)?.[1] || "";
  const cleaned = heading.replace(/^PRD\s*[·:：-]\s*/i, "").trim();
  if (cleaned && !/^prd$/i.test(cleaned)) return cleaned;
  return String(meta?.title || "").trim();
}

const MAX_TITLE = 24;

function clipTitle(value) {
  const text = String(value || "").trim();
  if (text.length <= MAX_TITLE) return text;
  const head = text.slice(0, MAX_TITLE);
  const boundary = Math.max(
    head.lastIndexOf("，"),
    head.lastIndexOf("、"),
    head.lastIndexOf("；"),
    head.lastIndexOf(" ")
  );
  const clipped = boundary >= 12 ? head.slice(0, boundary) : head;
  return clipped.replace(/[，、；：:\s]+$/g, "").trim();
}

export function deriveTitle(request, explicit = "") {
  const raw = String(explicit || "").trim();
  if (raw) return raw.slice(0, 80);
  const text = String(request || "").replace(/\s+/g, " ").trim();
  if (!text) return "未命名任务";
  const sentence = text.split(/[。；;\n]/)[0].trim();
  const clause = sentence.split(/[，,]/)[0].trim();
  let title = clause
    .replace(/^在(.+?)中/, (_, where) => `${where}：`)
    .replace(/^在(.+?)里/, (_, where) => `${where}：`)
    .replace(/：为/g, "：")
    .replace(/^为/, "")
    .replace(/^给/, "")
    .replace(/^对/, "")
    .replace(/^[“”"'《》]+|[“”"'《》]+$/g, "")
    .replace(/[：:\s]+$/g, "")
    .trim();
  if (!title) title = clause;
  return clipTitle(title) || text.slice(0, MAX_TITLE);
}
