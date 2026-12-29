import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {defined} from "./helpers/typed.ts";
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
test("absolute social URL and image metadata target the approved Vercel domain",()=>{
 for(const name of ["og:url","og:image","twitter:image"]) assert.match(html,new RegExp(name));
 assert.match(html,/https:\/\/diagnostic-odyssey-psi\.vercel\.app\/og-image\.png/);
 assert.match(html,/og:image:width" content="1200"/);
 assert.match(html,/og:image:height" content="630"/);
});
test("social image metadata never advertises causal or unreviewed U09 claims",()=>{
 assert.doesNotMatch(html,/4\.8%|U09|attributable savings|causal ROI/i);
 assert.match(html,/all-cause burden is not attributable cost/i);
});

test("share artwork carries no figure, uses only local files and is committed at the declared size",()=>{
 const source=readFileSync(new URL("../../../scripts/brand/share-image.html",import.meta.url),"utf8");
 const body=defined(source.split("<body>")[1],"share image body");
 const words=body.replace(/<[^>]+>/g," ");
 assert.doesNotMatch(words,/\d/,"no number, so a data release cannot make the image stale");
 assert.doesNotMatch(source,/https?:\/\/|<script/);
 for(const label of [/Reviewed national burden/,/Local implementation/,/Transparent pilot plans/,/All-cause burden is not attributable cost/,/No causal savings or ROI/]) assert.match(words,label);
 const png=readFileSync(new URL("../public/og-image.png",import.meta.url));
 assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,630]);
});

test("social artwork alt is literal, matching across OpenGraph and Twitter",()=>{
 const get=(attribute:string,name:string)=>{
   const tag=html.match(new RegExp(`<meta ${attribute}="${name}" content="([^"]+)"\\s*\\/>`));
   assert.ok(tag,`Missing metadata ${name}`);
   return defined(tag[1], `metadata ${name} content`);
 };
 const og=get("property","og:image:alt"),twitter=get("name","twitter:image:alt");
 assert.equal(og,twitter);
 assert.match(og,/Long COVID goes beyond the bill/);
 for (const label of ["reviewed national burden","local implementation","transparent pilot plans"]) assert.match(og,new RegExp(label,"i"));
 assert.match(og,/all-cause burden is not attributable cost/i);
 assert.doesNotMatch(og,/\b(?:confidence intervals?|\d+%|CI)\b/i);
});
