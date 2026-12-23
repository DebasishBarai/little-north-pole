// Countries Polar can take a billing address from, and the states of the four countries where it asks for one.
const CODES = (
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR " +
  "CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID " +
  "IE IL IM IN IO IQ IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT " +
  "MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RW SA SB SC SD SE SG SH SI SJ SK SL SM " +
  "SN SO SR SS ST SV SX SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW"
).split(" ");

// Most buyers are here, so they come first in the list instead of below Afghanistan.
const FIRST = ["US", "CA", "GB", "AU"];

export const isCountry = (code: unknown): code is string => typeof code === "string" && CODES.includes(code);

export function countryOptions(): { first: [string, string][]; rest: [string, string][] } {
  let name = (code: string) => code;
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    name = (code) => names.of(code) ?? code;
  } catch {}
  const rest = CODES.filter((c) => !FIRST.includes(c)).map((c): [string, string] => [c, name(c)]);
  return { first: FIRST.map((c) => [c, name(c)]), rest: rest.sort((a, b) => a[1].localeCompare(b[1], "en")) };
}

// Values are the codes Polar uses, e.g. US-NY.
export const STATES: Record<string, [string, string][]> = {
  // United States
  US: [
    ["US-AL", "Alabama"], ["US-AK", "Alaska"], ["US-AZ", "Arizona"], ["US-AR", "Arkansas"], ["US-CA", "California"], ["US-CO", "Colorado"],
    ["US-CT", "Connecticut"], ["US-DE", "Delaware"], ["US-DC", "District of Columbia"], ["US-FL", "Florida"], ["US-GA", "Georgia"], ["US-HI", "Hawaii"],
    ["US-ID", "Idaho"], ["US-IL", "Illinois"], ["US-IN", "Indiana"], ["US-IA", "Iowa"], ["US-KS", "Kansas"], ["US-KY", "Kentucky"], ["US-LA", "Louisiana"],
    ["US-ME", "Maine"], ["US-MD", "Maryland"], ["US-MA", "Massachusetts"], ["US-MI", "Michigan"], ["US-MN", "Minnesota"], ["US-MS", "Mississippi"],
    ["US-MO", "Missouri"], ["US-MT", "Montana"], ["US-NE", "Nebraska"], ["US-NV", "Nevada"], ["US-NH", "New Hampshire"], ["US-NJ", "New Jersey"],
    ["US-NM", "New Mexico"], ["US-NY", "New York"], ["US-NC", "North Carolina"], ["US-ND", "North Dakota"], ["US-OH", "Ohio"], ["US-OK", "Oklahoma"],
    ["US-OR", "Oregon"], ["US-PA", "Pennsylvania"], ["US-RI", "Rhode Island"], ["US-SC", "South Carolina"], ["US-SD", "South Dakota"],
    ["US-TN", "Tennessee"], ["US-TX", "Texas"], ["US-UT", "Utah"], ["US-VT", "Vermont"], ["US-VA", "Virginia"], ["US-WA", "Washington"],
    ["US-WV", "West Virginia"], ["US-WI", "Wisconsin"], ["US-WY", "Wyoming"],
  ],
  // Canada
  CA: [
    ["CA-AB", "Alberta"], ["CA-BC", "British Columbia"], ["CA-MB", "Manitoba"], ["CA-NB", "New Brunswick"], ["CA-NL", "Newfoundland and Labrador"],
    ["CA-NT", "Northwest Territories"], ["CA-NS", "Nova Scotia"], ["CA-NU", "Nunavut"], ["CA-ON", "Ontario"], ["CA-PE", "Prince Edward Island"],
    ["CA-QC", "Quebec"], ["CA-SK", "Saskatchewan"], ["CA-YT", "Yukon"],
  ],
  // India
  IN: [
    ["IN-AN", "Andaman and Nicobar Islands"], ["IN-AP", "Andhra Pradesh"], ["IN-AR", "Arunachal Pradesh"], ["IN-AS", "Assam"], ["IN-BR", "Bihar"],
    ["IN-CH", "Chandigarh"], ["IN-CG", "Chhattisgarh"], ["IN-DH", "Dadra and Nagar Haveli and Daman and Diu"], ["IN-DL", "Delhi"], ["IN-GA", "Goa"],
    ["IN-GJ", "Gujarat"], ["IN-HR", "Haryana"], ["IN-HP", "Himachal Pradesh"], ["IN-JK", "Jammu and Kashmir"], ["IN-JH", "Jharkhand"],
    ["IN-KA", "Karnataka"], ["IN-KL", "Kerala"], ["IN-LA", "Ladakh"], ["IN-LD", "Lakshadweep"], ["IN-MP", "Madhya Pradesh"], ["IN-MH", "Maharashtra"],
    ["IN-MN", "Manipur"], ["IN-ML", "Meghalaya"], ["IN-MZ", "Mizoram"], ["IN-NL", "Nagaland"], ["IN-OD", "Odisha"], ["IN-PY", "Puducherry"],
    ["IN-PB", "Punjab"], ["IN-RJ", "Rajasthan"], ["IN-SK", "Sikkim"], ["IN-TN", "Tamil Nadu"], ["IN-TS", "Telangana"], ["IN-TR", "Tripura"],
    ["IN-UP", "Uttar Pradesh"], ["IN-UK", "Uttarakhand"], ["IN-WB", "West Bengal"],
  ],
  // Brazil
  BR: [
    ["BR-AC", "Acre"], ["BR-AL", "Alagoas"], ["BR-AP", "Amapá"], ["BR-AM", "Amazonas"], ["BR-BA", "Bahia"], ["BR-CE", "Ceará"],
    ["BR-DF", "Distrito Federal"], ["BR-ES", "Espírito Santo"], ["BR-GO", "Goiás"], ["BR-MA", "Maranhão"], ["BR-MT", "Mato Grosso"],
    ["BR-MS", "Mato Grosso do Sul"], ["BR-MG", "Minas Gerais"], ["BR-PA", "Pará"], ["BR-PB", "Paraíba"], ["BR-PR", "Paraná"], ["BR-PE", "Pernambuco"],
    ["BR-PI", "Piauí"], ["BR-RJ", "Rio de Janeiro"], ["BR-RN", "Rio Grande do Norte"], ["BR-RS", "Rio Grande do Sul"], ["BR-RO", "Rondônia"],
    ["BR-RR", "Roraima"], ["BR-SC", "Santa Catarina"], ["BR-SP", "São Paulo"], ["BR-SE", "Sergipe"], ["BR-TO", "Tocantins"],
  ],
};
