// 화면의 글. 빌드가 만든 assets/strings.js(지금 언어의 {키: 글})를 먼저 불러온다. {이름} 자리에는 values의 값을 넣는다.
window.rsT = function (key, values) {
  var found = window.rsStrings && window.rsStrings[key] || key;
  return values ? found.replace(/\{(\w+)\}/g, function (whole, name) { return name in values ? values[name] : whole; }) : found;
};
