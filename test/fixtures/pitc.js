// Made-up pages with the same labels and layout as the portal's. No real customer appears here.

const pair = (en, ur, value) => `<div class="label-row"><span>${en}</span><span>${ur}</span></div><div>${value}</div>`;

export function billPage({
  amount = '4,520', after = '4,917', name = 'Test Customer, 1 Example Street', arrears = '0',
  mf = '1', units = '231', category = '', due = '12 JAN 27',
} = {}) {
  return `<!DOCTYPE html><html><head><title>IESCO ONLINE BILL</title><script>var x = "PAYABLE WITHIN 999";</script></head><body>
  <main>
    ${pair('REFERENCE NO', 'حوالہ نمبر', '01 23456 7890123')}
    ${pair('CONSUMER ID', 'کنزیومر نمبر', '1234567890')}
    ${pair('NAME & ADDRESS', 'نام و پتہ', `<span>${name}</span>`)}
    ${pair('CATEGORY', 'قسم', category)}
    ${pair('TARIFF CATEGORY', 'ٹیرف قسم', 'Domestic')}
    ${pair('SAN LOAD', 'لوڈ', '5')}
    ${pair('TARIFF', 'ٹیرف', 'A-1A(01)')}
    ${pair('METER NO', 'میٹر نمبر', 'S-P 1111')}
    ${pair('MF', 'جزو ضرب', mf)}
    ${pair('PREVIOUS READING', 'سابقہ ریڈنگ', '1000')}
    ${pair('PRESENT READING', 'موجودہ ریڈنگ', '1231')}
    ${pair('UNITS', 'یونٹ', units)}
    <div><div><span>Current Bill</span><span>موجودہ بل</span></div><span>4520</span></div>
    <div><div><span>Arrears</span><span>بقایاجات</span></div><span>${arrears}</span></div>
    <div>MONTH</div><div>STATUS</div><div>UNITS</div><div>BILL (RS.)</div><div>PAYMENT (RS.)</div>
    <div>Nov26</div><div></div><div>198</div><div>3900</div><div>3900</div>
    ${pair('BILL MONTH', 'مہینہ بل', 'DEC 26')}
    <div><span>READING DATE</span><span>تاریخ ریڈنگ</span><span>28 DEC 26</span></div>
    <div><span>ISSUE DATE</span><span>تاریخ اجراء</span><span>30 DEC 26</span></div>
    ${pair('&#9888; DUE DATE', 'مقررہ تاریخ', due)}
    <div><span>PAYABLE WITHIN</span><span>DUE DATE</span><span>مقررہ تاریخ تک واجب الادا</span></div><div>${amount}</div>
    <div>L.P</div><div>SURCHARGE</div><div>PAYABLE</div><div>AFTER DUE</div><div>DATE</div><div>397</div><div>${after}</div>
  </main>
  <footer>
    <div>BILL MONTH <span>مہینہ بل</span></div><div>DUE DATE <span>مقررہ تاریخ</span></div>
    <div>PAYABLE WITHIN DUE DATE <span>مقررہ تاریخ تک واجب الادا</span></div><div>${amount}</div>
    <div>DEC 26</div><div>${due}</div>
    <div>PAYABLE AFTER DUE DATE <span>مقررہ تاریخ کے بعد واجب الادا</span></div><div>${after}</div>
  </footer>
  <form method="post" id="formTaxCertificate"><table><tr><td>Tariff</td><td>Z-9</td></tr></table></form></body></html>`;
}

export const formPage = ({ message = '', length = 4, state = 'first' } = {}) => `<!DOCTYPE html><html><head><title>IESCO Web Bill</title></head><body>
  <form method="post" action="./iescobill" id="SubmitForm">
    <input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="${state}+/&amp;=" />
    <input type="radio" name="rbSearchByList" value="refno" checked="checked" />
    <input type="radio" name="rbSearchByList" value="appno" onclick="setTimeout(&#39;__doPostBack(\\&#39;x\\&#39;)&#39;, 0)" />
    <input name="searchTextBox" type="text" maxlength="14" id="searchTextBox" />
    <input name="__RequestVerificationToken" type="hidden" value="token" />
    <span id="RegularExpressionValidator2" style="color:Red;display:none;">Given Ref/App No is invalid</span>
    <div id="ua" class="mb-3 color-red">${message}</div>
    <img id="captchaImage" src="/CaptchaImageHandler.ashx?t=${state}" alt="CAPTCHA Image" />
    <input name="captchaInput" type="text" maxlength="${length}" id="captchaInput" />
    <span id="captchaValidator" style="display:none;">CAPTCHA is required</span>
    <input type="submit" name="btnSearch" value="Search" id="btnSearch" />
  </form></body></html>`;

export const notFoundPage = `<!DOCTYPE html><html><head><title>IESCO ONLINE BILL</title></head><body>
  <div class="bill-not-found bill-not-found--ref-change"><h2 class="bill-not-found__title">Dear Customer!</h2></div></body></html>`;
