/**
 * 증권 시트(Portfolio DB) 읽기. 가계부에서 그 시트를 아는 곳은 이 파일뿐이다.
 * - 권한이 '읽기 전용'(appsscript.json의 spreadsheets.readonly)이라 그 시트를 고칠 수 없다.
 * - 어느 시트인지는 스크립트 속성 ASSET_SHEET(시트 id)로 정한다. 지우면 연결이 끊기고 가계부는 그대로 돈다.
 * - 여기서는 계산하지 않고 줄만 넘긴다. 해석은 assets.js의 fromSheet가 한다.
 */
function readAssets_() {
  const id = PropertiesService.getScriptProperties().getProperty('ASSET_SHEET');
  if (!id) return null;
  const res = Sheets.Spreadsheets.Values.batchGet(id, { ranges: ['거래!A2:M', '종목!A2:D', '시세!A2:F'], valueRenderOption: 'UNFORMATTED_VALUE' });
  const [trades, tickers, prices] = res.valueRanges.map(v => v.values || []);
  return {
    trades: trades.map(r => [day_(r[0])].concat(r.slice(1))),
    tickers,
    prices: prices.filter(r => !/^IDX_/.test(r[1])).map(r => [day_(r[0]), String(r[1]), +r[5]]), // 종가만
  };
}
/** 날짜 칸이 진짜 날짜 형식이면 숫자로 오므로 yyyy-MM-dd로 맞춤 */
function day_(v) { return typeof v === 'number' ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : String(v || '').slice(0, 10); }
