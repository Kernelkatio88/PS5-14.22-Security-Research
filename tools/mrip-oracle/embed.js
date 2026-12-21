// Copyright KernelKatio
// Bettet mrip-oracle.js zwischen die MRIP_INLINE-Marker in mrip-walk0.html ein.
// Eine Quelle bleibt mrip-oracle.js; nach jeder Aenderung: node embed.js
const fs = require("fs");
const path = require("path");
const dir = __dirname;
const mod = fs.readFileSync(path.join(dir, "mrip-oracle.js"), "utf8").trimEnd();
const htmlPath = path.join(dir, "mrip-walk0.html");
const html = fs.readFileSync(htmlPath, "utf8");
const S = "/* MRIP_INLINE_START";
const E = "/* MRIP_INLINE_END */";
const s = html.indexOf(S), e = html.indexOf(E);
if (s < 0 || e < s) { console.error("Marker fehlen in mrip-walk0.html"); process.exit(1); }
const head = html.slice(0, s) + S + " - generiert aus mrip-oracle.js via embed.js, nicht von Hand editieren */\n";
fs.writeFileSync(htmlPath, head + mod + "\n" + html.slice(e));
console.log("embedded " + mod.split("\n").length + " lines into mrip-walk0.html");
