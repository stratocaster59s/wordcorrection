# 改錯字練習（康軒國語二上第 7–12 課）

給二年級學生的改錯字網頁：每一句藏著 1–3 個錯字，點到錯字會換成正確的字，點錯只顯示「錯誤」，全部找到就自動進下一題。

線上版：https://stratocaster59s.github.io/wordcorrection/

## 出題規定

- 錯字和對字都必須是第七課以前學過的習寫字（一上、一下、二上 1–6 課）。
- 每題 1–3 個錯字。
- 錯字和對字必須同音（注音與聲調都相同）或形近，也就是列在 `js/confusables.js` 的同一組裡。
- 句子其他的字不超出該課為止學過的字（生字與認讀字）。

這些規定由測試自動檢查，題目不合規定時測試會失敗並指出是哪一題、哪個字。

## 檔案

| 檔案 | 內容 |
|---|---|
| `js/charset.js` | 各課生字、認讀字、語詞（來源：教育部教育雲「教育百科」生字詞彙表，康軒版） |
| `js/confusables.js` | 易混字表：可以互換的同音字組與形近字組 |
| `js/questions.js` | 題庫，錯字寫成 `{錯|對}`，例如 `我{再|在}家。` |
| `js/game.js` | 題目解析、作答判定、題目檢核 |
| `js/app.js`、`index.html`、`css/style.css` | 畫面 |
| `tests/run.js` | 測試 |

## 新增或修改題目

編輯 `js/questions.js`，在對應課次的陣列裡加一句，再跑測試確認合乎規定。如果想用的錯字／對字組合不在易混字表裡，先把它加進 `js/confusables.js`。

題目句子為自行撰寫，用詞取自各課語詞表，並非課本課文原文。

## 執行

純靜態網頁，沒有建置步驟。本機預覽：

```sh
python3 -m http.server 8000
```

測試（擇一，都不需安裝套件）：

```sh
node tests/run.js
# macOS 沒有 Node.js 時，可用系統內建的 JavaScriptCore：
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/run.js
```

## 上線

`main` 分支的內容由 GitHub Pages 直接發布。
