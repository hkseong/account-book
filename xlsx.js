/** 엑셀(.xlsx) 읽기. 파일은 이 기기 안에서만 풀고, 외부 라이브러리를 쓰지 않음. 결과: { 시트이름: [[칸, …], …] } */
window.readXlsx = async function (buf) {
  'use strict';
  const u = new Uint8Array(buf), v = new DataView(buf), dec = new TextDecoder();
  if (u[0] === 0xd0 && u[1] === 0xcf) throw new Error('암호가 걸린 파일이에요. 엑셀에서 암호를 풀고 저장한 뒤 다시 골라주세요.');
  if (u.length < 22 || u[0] !== 0x50 || u[1] !== 0x4b) throw new Error('엑셀(.xlsx) 파일이 아니에요.');
  let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('파일이 손상됐어요. 다시 받아주세요.');
  const files = {};
  for (let i = 0, p = v.getUint32(e + 16, true); i < v.getUint16(e + 10, true); i++) {
    const n = v.getUint16(p + 28, true);
    files[dec.decode(u.subarray(p + 46, p + 46 + n))] = { how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) };
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const xml = async name => {
    const f = files[name]; if (!f) return null;
    const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = u.slice(s, s + f.size);
    const txt = f.how ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : dec.decode(raw);
    return new DOMParser().parseFromString(txt, 'application/xml');
  };
  const all = (n, t) => [...n.getElementsByTagNameNS('*', t)], text = n => all(n, 't').map(t => t.textContent).join('');
  const book = await xml('xl/workbook.xml'), rels = await xml('xl/_rels/workbook.xml.rels'), ss = await xml('xl/sharedStrings.xml');
  if (!book || !rels) throw new Error('엑셀(.xlsx) 파일이 아니에요.');
  const strings = ss ? all(ss, 'si').map(text) : [], target = {}, out = {};
  all(rels, 'Relationship').forEach(r => { target[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/'); });
  for (const sh of all(book, 'sheet')) {
    const doc = await xml(target[sh.getAttribute('r:id')]); if (!doc) continue;
    out[sh.getAttribute('name')] = all(doc, 'row').map(r => {
      const row = [];
      all(r, 'c').forEach(c => {
        const col = [...c.getAttribute('r').replace(/\d/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1, t = c.getAttribute('t'), val = all(c, 'v')[0];
        row[col] = t === 'inlineStr' ? text(c) : !val ? null : t === 's' ? strings[+val.textContent] : t === 'str' ? val.textContent : +val.textContent;
      });
      return row;
    });
  }
  return out;
};
