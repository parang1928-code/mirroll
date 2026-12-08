// Precompute normalized text embeddings for every prompt, so the browser only needs the vision model.
import { AutoTokenizer, CLIPTextModelWithProjection } from '@huggingface/transformers';
import { writeFileSync } from 'node:fs';
import { VALUES, FLAGS } from './values.mjs';

const MODEL = 'Xenova/mobileclip_s0';
const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
const textModel = await CLIPTextModelWithProjection.from_pretrained(MODEL, { dtype: 'fp32' });

const prompts = [];
const owners = [];
VALUES.forEach((v, i) => v.prompts.forEach((p) => { prompts.push(p); owners.push(i); }));
FLAGS.forEach((p) => { prompts.push(p); owners.push(-1); });  // -1 = private, not a value

const inputs = tokenizer(prompts, { padding: 'max_length', truncation: true });
const { text_embeds } = await textModel(inputs);
const emb = text_embeds.normalize().tolist().map((row) => row.map((x) => Math.round(x * 1e4) / 1e4));

const out = {
  model: MODEL,
  values: VALUES.map(({ prompts, ...v }) => v),
  prompts: prompts.map((p, i) => ({ text: p, value: owners[i], emb: emb[i] })),
};
writeFileSync(new URL('../site/values.json', import.meta.url), JSON.stringify(out));
console.log('prompts', prompts.length, 'dims', emb[0].length);
