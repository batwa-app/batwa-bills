// The list of billers. To add one, see "Adding a biller" in README.md.
//
// url      The biller's OWN page, where the customer looks up the bill. Never a third-party site.
// formats  Number formats the official page itself states or enforces. A number must match one.
//          Leave it out when the page does not state a format; then any plausible number is accepted.
// keep     true when dashes in the number matter. Otherwise they are removed, like spaces.
// extra    A second value the official page asks for.
// steps    What to do on the official page, in its own words.
// auto     Set when the Chrome extension can check the bill itself. Names the provider in extension/checker.js.
//          Remove it to go back to opening the official page.

const discoSteps = [
  'Leave “Reference No” selected, or choose “Customer ID” first if you saved a Customer ID.',
  'Paste the number. For a reference number, pick U or R as printed on your bill.',
  'Type the code from the image and tap Search.',
];

const disco = (id, name, fullName, area, places, refDigits = 14) => ({
  id, name, fullName, area, places,
  type: 'electricity',
  url: `https://bill.pitc.com.pk/${id}bill`,
  numberLabel: 'Reference number or Customer ID',
  hint: `${refDigits}-digit reference number or 10-digit Customer ID, printed on your bill.`,
  formats: [
    { label: 'Reference no.', pattern: new RegExp(`^\\d{${refDigits}}[UR]?$`) },
    { label: 'Customer ID', pattern: /^\d{10}$/ },
  ],
  steps: discoSteps,
  auto: 'pitc',
});

export const TYPES = {
  electricity: 'Electricity',
  gas: 'Gas',
  water: 'Water',
  phone: 'Phone and internet',
};

export const BILLERS = [
  disco('iesco', 'IESCO', 'Islamabad Electric Supply Company', 'Islamabad, Rawalpindi', 'attock jhelum chakwal'),
  disco('lesco', 'LESCO', 'Lahore Electric Supply Company', 'Lahore', 'kasur okara sheikhupura nankana'),
  {
    id: 'ke', name: 'K-Electric', fullName: 'K-Electric', area: 'Karachi', places: 'kesc ke',
    type: 'electricity',
    url: 'https://keservices.ke.com.pk:24555/ReBrand/DuplicateBill.aspx',
    numberLabel: 'Account number',
    hint: '13-digit account number, at the top right of your bill.',
    formats: [{ label: 'Account no.', pattern: /^\d{13}$/ }],
    steps: [
      'Paste into “Account Number”.',
      'Type the code shown (capital and small letters matter) and tap View Bill.',
    ],
  },
  disco('fesco', 'FESCO', 'Faisalabad Electric Supply Company', 'Faisalabad', 'sargodha jhang toba tek singh mianwali'),
  disco('gepco', 'GEPCO', 'Gujranwala Electric Power Company', 'Gujranwala', 'sialkot gujrat narowal hafizabad'),
  disco('mepco', 'MEPCO', 'Multan Electric Power Company', 'Multan', 'bahawalpur sahiwal rahim yar khan dera ghazi khan vehari'),
  disco('pesco', 'PESCO', 'Peshawar Electric Supply Company', 'Peshawar', 'mardan swat kohat bannu khyber pakhtunkhwa kpk'),
  disco('hazeco', 'HAZECO', 'Hazara Electric Supply Company', 'Hazara', 'abbottabad mansehra haripur'),
  disco('hesco', 'HESCO', 'Hyderabad Electric Supply Company', 'Hyderabad', 'mirpurkhas thatta badin sindh'),
  disco('sepco', 'SEPCO', 'Sukkur Electric Power Company', 'Sukkur', 'larkana khairpur jacobabad sindh'),
  disco('qesco', 'QESCO', 'Quetta Electric Supply Company', 'Quetta', 'balochistan'),
  disco('tesco', 'TESCO', 'Tribal Areas Electric Supply Company', 'Tribal districts, KP', 'khyber bajaur mohmand kurram waziristan fata'),
  disco('ajk', 'AJK Electricity', 'Azad Jammu and Kashmir electricity', 'Azad Kashmir', 'muzaffarabad mirpur kotli', 18),
  disco('sundar', 'Sundar', 'Sundar Industrial Estate electricity', 'Sundar Industrial Estate, Lahore', ''),
  {
    id: 'sngpl', name: 'SNGPL', fullName: 'Sui Northern Gas Pipelines', area: 'Punjab, KP, Islamabad',
    places: 'sui gas lahore rawalpindi peshawar faisalabad multan',
    type: 'gas',
    url: 'https://www.sngpl.com.pk/login.jsp?mdids=85',
    numberLabel: 'Consumer number',
    hint: '11-digit consumer number, printed on your bill.',
    formats: [{ label: 'Consumer no.', pattern: /^\d{11}$/ }],
    steps: ['Paste into “Consumer Number”.', 'Type the characters from the image and submit.'],
  },
  {
    id: 'ssgc', name: 'SSGC', fullName: 'Sui Southern Gas Company', area: 'Sindh, Balochistan',
    places: 'sui gas karachi hyderabad quetta',
    type: 'gas',
    url: 'https://viewbill.ssgc.com.pk/web/',
    numberLabel: 'Customer number',
    hint: '10-digit customer number, printed on your bill.',
    formats: [{ label: 'Customer no.', pattern: /^\d{10}$/ }],
    steps: ['Paste into the customer number box.', 'Tap “Pay/Download Your Bill” and finish the check it shows.'],
  },
  {
    id: 'kwsc', name: 'KWSC', fullName: 'Karachi Water and Sewerage Corporation', area: 'Karachi',
    places: 'kwsb water board',
    type: 'water',
    url: 'https://www.kwsc.gos.pk/',
    numberLabel: 'Consumer number',
    hint: 'Printed on your bill.',
    steps: ['Tap “Get Your Bill” near the top of the page.', 'Paste into “Consumer Number/ID” and tap Get Bill.'],
  },
  {
    id: 'wasa-lahore', name: 'WASA Lahore', fullName: 'Water and Sanitation Agency Lahore', area: 'Lahore', places: '',
    type: 'water',
    url: 'https://cms.wasalhr.pk/DuplicateBill/searchBill',
    numberLabel: 'Account number',
    hint: 'Digits only, printed on your bill.',
    formats: [{ label: 'Account no.', pattern: /^\d{1,20}$/ }],
    steps: ['Paste into “Enter Account Number” and tap Search.'],
  },
  {
    id: 'wasa-rawalpindi', name: 'WASA Rawalpindi', fullName: 'Water and Sanitation Agency Rawalpindi', area: 'Rawalpindi', places: '',
    type: 'water',
    url: 'https://wasarwp.gop.pk/printbill',
    numberLabel: 'Consumer number',
    hint: 'Up to 10 letters and digits, like A123456789.',
    formats: [{ label: 'Consumer no.', pattern: /^[A-Z0-9]{1,10}$/ }],
    steps: ['Scroll to “Online Bill Search”.', 'Paste into “Consumer Number” and tap Search Bill.'],
  },
  {
    id: 'wasa-faisalabad', name: 'WASA Faisalabad', fullName: 'Water and Sanitation Agency Faisalabad', area: 'Faisalabad', places: '',
    type: 'water', keep: true,
    url: 'https://wasafaisalabad.gop.pk/duplicate-bill/',
    numberLabel: 'Account number',
    hint: 'WASA account number, printed on your bill.',
    steps: ['Paste into “WASA Account Number” and tap Duplicate Bill.'],
  },
  {
    id: 'wasa-multan', name: 'WASA Multan', fullName: 'Water and Sanitation Agency Multan', area: 'Multan', places: '',
    type: 'water', keep: true,
    url: 'https://cms.wasamultan.gop.pk/public/online_bill',
    numberLabel: 'Account number',
    hint: 'Include the slash, like 123/123456.',
    steps: ['Paste into “Enter Account No” and tap Search.'],
  },
  {
    id: 'wasa-gujranwala', name: 'WASA Gujranwala', fullName: 'Water and Sanitation Agency Gujranwala', area: 'Gujranwala', places: '',
    type: 'water', keep: true,
    url: 'https://onlinebill.wasagujranwala.gop.pk/',
    numberLabel: 'Account or registration number',
    hint: 'Account number like 123456, or registration number like 12/34-123456.',
    steps: [
      'Choose “Account No” or “Registration No” to match what you saved.',
      'Paste the number, answer the sum and tap Search.',
    ],
  },
  {
    id: 'ptcl', name: 'PTCL', fullName: 'Pakistan Telecommunication Company', area: 'Landline and broadband, nationwide',
    places: 'flash fiber internet telephone',
    type: 'phone',
    url: 'https://dbill.ptcl.net.pk/PTCLSearchInvoice.aspx',
    numberLabel: 'Phone number',
    hint: 'Landline number with its area code, digits only.',
    formats: [{ label: 'Phone no.', pattern: /^\d{7,12}$/ }],
    extra: { label: 'Account ID', hint: 'PTCL’s page asks for this too. It is on your bill.' },
    steps: [
      'Paste into “Enter Phone No”.',
      'Come back here to copy the Account ID, then paste that too.',
      'Type the code from the image and tap Search.',
    ],
  },
];

export const billerById = (id) => BILLERS.find((b) => b.id === id);

export function searchBillers(query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return BILLERS.filter((b) => {
    const text = `${b.name} ${b.fullName} ${b.area} ${b.places} ${TYPES[b.type]}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
