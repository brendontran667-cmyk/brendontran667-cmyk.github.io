// Lấy tin mới cho các tài khoản AI tin tức (VTV, VnExpress, Tuổi Trẻ, Thanh Niên, Dân trí, BBC, chuyên mục thể thao / công nghệ / kinh doanh / giải trí / sức khoẻ / du lịch) từ RSS công khai của báo nguồn.
// Mỗi bài chỉ giữ: tiêu đề, đoạn mô tả ngắn của chính báo nguồn (cắt ≤ 240 ký tự), ảnh nhỏ và link gốc.
// Chạy bởi GitHub Actions mỗi giờ (.github/workflows/news.yml), ghi ra news.json trên nhánh news-data.
import { writeFileSync, readFileSync, existsSync } from "node:fs";

// Google News thay thế khi báo chặn máy chủ GitHub (ngoài Việt Nam): chỉ lấy danh sách bài của đúng báo đó
const gn = (q, vi = true) => "https://news.google.com/rss/search?q=" + encodeURIComponent(q + " when:2d") + (vi ? "&hl=vi&gl=VN&ceid=VN:vi" : "&hl=en-GB&gl=GB&ceid=GB:en");
const SRC = [
  // Thời sự trong nước
  { k: "vtv", urls: ["https://vtv.vn/rss/chinh-tri.rss", "https://vtv.vn/rss/xa-hoi.rss", "https://vtv.vn/rss/the-gioi/tin-tuc.rss", "https://vtv.vn/rss/home.rss"], fallback: [gn("site:vtv.vn")] },
  { k: "vnx", urls: ["https://vnexpress.net/rss/tin-moi-nhat.rss", "https://vnexpress.net/rss/thoi-su.rss"], fallback: [gn("site:vnexpress.net")] },
  { k: "tt", urls: ["https://tuoitre.vn/rss/tin-moi-nhat.rss", "https://tuoitre.vn/rss/thoi-su.rss"], fallback: [gn("site:tuoitre.vn")] },
  { k: "tn", urls: ["https://thanhnien.vn/rss/home.rss", "https://thanhnien.vn/rss/thoi-su.rss"], fallback: [gn("site:thanhnien.vn")] },
  { k: "dt", urls: ["https://dantri.com.vn/rss/home.rss", "https://dantri.com.vn/rss/xa-hoi.rss"], fallback: [gn("site:dantri.com.vn")] },
  // Quốc tế
  { k: "bbcvi", urls: ["https://feeds.bbci.co.uk/vietnamese/rss.xml"], fallback: [gn("site:bbc.com/vietnamese")] },
  { k: "bbc", urls: ["https://feeds.bbci.co.uk/news/rss.xml", "https://feeds.bbci.co.uk/news/world/rss.xml"] },
  { k: "tg", urls: ["https://vnexpress.net/rss/the-gioi.rss"], fallback: [gn("site:vnexpress.net thế giới")] },
  // Chuyên mục
  { k: "epl", urls: ["https://feeds.bbci.co.uk/sport/football/premier-league/rss.xml"] },
  { k: "ttao", urls: ["https://vnexpress.net/rss/the-thao.rss", "https://thanhnien.vn/rss/the-thao.rss"], fallback: [gn("site:vnexpress.net thể thao")] },
  { k: "cn", urls: ["https://vnexpress.net/rss/so-hoa.rss", "https://thanhnien.vn/rss/cong-nghe.rss"], fallback: [gn("site:vnexpress.net công nghệ")] },
  { k: "kd", urls: ["https://vnexpress.net/rss/kinh-doanh.rss", "https://thanhnien.vn/rss/kinh-te.rss"], fallback: [gn("site:vnexpress.net kinh doanh")] },
  { k: "gt", urls: ["https://vnexpress.net/rss/giai-tri.rss", "https://thanhnien.vn/rss/giai-tri.rss"], fallback: [gn("site:vnexpress.net giải trí")] },
  { k: "sk", urls: ["https://vnexpress.net/rss/suc-khoe.rss", "https://thanhnien.vn/rss/suc-khoe.rss"], fallback: [gn("site:vnexpress.net sức khỏe")] },
  { k: "dl", urls: ["https://vnexpress.net/rss/du-lich.rss", "https://thanhnien.vn/rss/du-lich.rss"], fallback: [gn("site:vnexpress.net du lịch")] }
];
if (process.env.NEWS_TEST) for (const S of SRC) S.urls = [process.env.NEWS_TEST + "?" + S.k];
const PER = 12, MAX_AGE = 3 * 864e5, OUT = process.argv[2] || "news.json";

const ent = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, "i")); return m ? ent(m[1]).trim() : ""; };
const strip = s => ent(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
function cut(s, n = 240) {
  if (s.length <= n) return s;
  const a = s.slice(0, n), d = Math.max(a.lastIndexOf(". "), a.lastIndexOf("! "), a.lastIndexOf("? "));
  return d > n * 0.5 ? a.slice(0, d + 1) : a.slice(0, a.lastIndexOf(" ")) + "…";
}
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const okUrl = u => /^https:\/\/[^\s"'<>]+$/.test(u || "");

async function feed(url) {
  const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; SmartCamNews/1.0)" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(url + " HTTP " + r.status);
  const x = await r.text(), out = [];
  for (const m of x.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const it = m[0], t = strip(tag(it, "title")), u = tag(it, "link") || (it.match(/<guid[^>]*>(https?:[^<]+)<\/guid>/i) || [])[1] || "";
    const raw = tag(it, "description"), at = Date.parse(tag(it, "pubDate")) || Date.now();
    let img = (it.match(/<media:thumbnail[^>]*url="([^"]+)"/i) || it.match(/<enclosure[^>]*url="([^"]+)"[^>]*type="image/i) || raw.match(/<img[^>]*src="([^"]+)"/i) || [])[1] || "";
    img = ent(img).replace(/^http:/, "https:");
    if (!t || !okUrl(u)) continue;
    const t2 = t.replace(/\s+-\s+(VTV\.vn|Báo VTV|VTV|VnExpress|Báo Tuổi Trẻ|Tuổi Trẻ Online|Tuổi Trẻ|Báo Thanh Niên|Thanh Niên|Báo Dân trí|Dân trí|BBC News Tiếng Việt|BBC)$/i, ""), s0 = strip(raw);
    if (s0.startsWith(t2) || s0.startsWith(t)) { out.push({ id: hash(u), t: cut(t2, 160), s: "", u, img: "", at }); continue; }
    out.push({ id: hash(u), t: cut(t2, 160), s: cut(strip(raw).replace(/^VTV\.vn\s*-\s*/i, "")), u, img: okUrl(img) ? img : "", at });
  }
  return out;
}

const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { items: [] };
const items = [];
for (const S of SRC) {
  const got = [];
  for (const u of S.urls) { try { got.push(...await feed(u)); console.log("ok", u, got.length); } catch (e) { console.log("skip", e.message); } }
  if (!got.length) for (const u of S.fallback || []) { try { got.push(...await feed(u)); console.log("ok fallback", u, got.length); } catch (e) { console.log("skip", e.message); } }
  const seen = new Set(), list = (got.length ? got : old.items.filter(i => i.src === S.k))
    .filter(i => !seen.has(i.id) && seen.add(i.id) && Date.now() - i.at < MAX_AGE)
    .sort((a, b) => b.at - a.at).slice(0, PER).map(i => ({ ...i, src: S.k }));
  items.push(...list);
}
const next = { v: 1, items: items.sort((a, b) => b.at - a.at) };
const sig = o => JSON.stringify(o.items);
if (sig(next) !== sig(old)) { writeFileSync(OUT, JSON.stringify({ ...next, at: Date.now() })); console.log("wrote", items.length); }
else console.log("unchanged");
